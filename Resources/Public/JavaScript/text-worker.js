// Text model in an own thread. "?v=" of the worker is passed on, so an update of the extension
// never mixes old and new files from the browser cache.
const v = new URL(import.meta.url).search;
const [{ openEmbeddings }, { openModel, diskFetch }, { AutoTokenizer, Gemma4ForCausalLM, Tensor, TextStreamer, InterruptableStoppingCriteria, env }] =
  await Promise.all([import("./embeddings.js" + v), import("./model-files.js" + v), import("./lib/transformers-4.3.2.min.js")]);
env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = "/disk/"; env.useBrowserCache = false; env.useWasmCache = false;
const lib = (name) => new URL(`./lib/${name}`, import.meta.url).href;
env.backends.onnx.wasm.wasmPaths = { mjs: lib("ort-1.31.0.asyncify.js"), wasm: lib("ort-1.31.0.asyncify.wasm") };
let embed;
class Gemma extends Gemma4ForCausalLM {
  async forward(x) {
    if (!x.inputs_embeds) {
      const [b, n] = x.input_ids.dims, e = await embed(x.input_ids.data);
      x = { ...x, inputs_embeds: new Tensor("float32", e.main, [b, n, 1536]), per_layer_inputs: new Tensor("float32", e.layer, [b, n, 35, 256]) };
    }
    return super.forward(x);
  }
}
let tokenizer, model; const stop = new InterruptableStoppingCriteria();
const post = (type, data) => self.postMessage({ type, ...data });
const handle = async ({ data: m }) => {
  try {
    if (m.type === "stop") return stop.interrupt();
    if (m.type === "load") {
      const t = performance.now();
      let device = "cpu", reason = "";
      if (m.device === "cpu") reason = m.reason;
      else {
        // software renderers (isFallbackAdapter) are slower than the CPU path -> count as "no GPU"
        const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" }).catch(() => null);
        if (!navigator.gpu) reason = "noWebGpu";
        else if (!adapter || adapter.info?.isFallbackAdapter) reason = "noAdapter";
        else { device = "gpu"; env.backends.onnx.webgpu ??= {}; env.backends.onnx.webgpu.powerPreference = "high-performance";
          post("device", { device, name: [adapter.info.vendor, adapter.info.architecture].filter(Boolean).join(" ") }); }
      }
      const threads = self.crossOriginIsolated ? Math.max(1, Math.min(8, navigator.hardwareConcurrency >> 1)) : 1;
      if (device === "cpu") { env.backends.onnx.wasm.numThreads = threads; post("device", { device, reason, threads }); }
      const files = await openModel("text", m.manifest, m.url, (loaded, total, network) => post("progress", { loaded, total, network }));
      env.fetch = diskFetch(files); post("starting");
      tokenizer = await AutoTokenizer.from_pretrained("gemma"); // not a GPU problem when it fails
      embed = openEmbeddings(files.get("embeddings.bin"));
      try {
        const main = device === "gpu" ? "webgpu" : "wasm";
        model = await Gemma4ForCausalLM.from_pretrained("gemma", { dtype: { embed_tokens: "fp32", decoder_model_merged: "q4" },
          device: { embed_tokens: "wasm", decoder_model_merged: main } });
        Object.setPrototypeOf(model, Gemma.prototype); // the library maps its own class names to files
        // short trial run: some drivers fail only here
        await model.generate({ ...tokenizer("Hallo"), max_new_tokens: 2 });
      } catch (e) {
        if (device === "gpu") return post("gpufailed", { message: String(e?.message || e) });
        throw e;
      }
      post("ready", { device, seconds: (performance.now() - t) / 1000 });
    }
    if (m.type === "generate") {
      stop.reset();
      const inputs = tokenizer.apply_chat_template(m.messages, { add_generation_prompt: true, return_dict: true });
      const t = performance.now(); let first = 0, n = 0;
      const streamer = new TextStreamer(tokenizer, { skip_prompt: true, skip_special_tokens: true,
        callback_function: (text) => post("text", { text }),
        token_callback_function: () => { first ||= performance.now(); n++; } });
      await model.generate({ ...inputs, max_new_tokens: m.max || 700, do_sample: !!m.temperature,
        ...(m.temperature ? { temperature: m.temperature, top_k: 64, top_p: 0.95 } : {}), streamer, stopping_criteria: stop });
      post("done", { input: inputs.input_ids.dims[1], tokens: n, firstSeconds: (first - t) / 1000, perSecond: (n - 1) / ((performance.now() - first) / 1000) });
    }
  } catch (e) {
    if (m.type === "generate" && m.device === "gpu") return post("gpufailed", { message: String(e?.message || e) });
    post("error", { message: String(e?.message || e) }); }
};
self.onmessage = handle; post("hello"); // the window waits for this: messages before would get lost
