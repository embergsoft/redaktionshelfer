// AI picture (option): SDXS-512, one diffusion step. The worker is ended after every picture,
// so the memory of the graphics card is free again for the text model.
const v = new URL(import.meta.url).search;
const [{ openModel, diskFetch }, ort, { AutoTokenizer, env }] = await Promise.all([import("./model-files.js" + v), import("./lib/ort-1.31.0.webgpu.min.js"), import("./lib/transformers-4.3.2.min.js")]);
env.allowRemoteModels = false; env.allowLocalModels = true; env.localModelPath = "/disk/"; env.useBrowserCache = false; env.useWasmCache = false;
const lib = (name) => new URL(`./lib/${name}`, import.meta.url).href;
ort.env.wasm.wasmPaths = { mjs: lib("ort-1.31.0.asyncify.js"), wasm: lib("ort-1.31.0.asyncify.wasm") }; ort.env.wasm.numThreads = 1; ort.env.logLevel = "error";
const post = (type, data) => self.postMessage({ type, ...data });
const handle = async ({ data: m }) => {
  try {
    let device;
    for (const p of ["high-performance", "low-power"]) {   // the model needs 16 bit floats
      const a = await navigator.gpu?.requestAdapter({ powerPreference: p });
      if (a && !a.info?.isFallbackAdapter && a.features.has("shader-f16")) {
        device = await a.requestDevice({ requiredFeatures: [...a.features].filter((f) => ["shader-f16", "subgroups"].includes(f)), requiredLimits: Object.fromEntries(["maxBufferSize", "maxStorageBufferBindingSize", "maxComputeWorkgroupStorageSize", "maxComputeInvocationsPerWorkgroup", "maxComputeWorkgroupSizeX", "maxComputeWorkgroupSizeY", "maxComputeWorkgroupSizeZ", "maxStorageBuffersPerShaderStage"].map((l) => [l, a.limits[l]])) });
        break; }
    }
    if (!device) throw new Error("noPictureGpu");
    const files = await openModel("picture", m.manifest, m.url, (loaded, total, network) => post("progress", { loaded, total, network })); env.fetch = diskFetch(files); post("drawing");
    const open = async (n) => ort.InferenceSession.create(new Uint8Array(await files.get(`${n}.onnx`).arrayBuffer()), { executionProviders: [{ name: "webgpu", device }] });
    const run = async (s, feeds) => { const r = await s.run(feeds); return r[s.outputNames[0]]; };
    const tok = await AutoTokenizer.from_pretrained("sdxs"), ids = [...tok(m.prompt, { truncation: true, max_length: 77 }).input_ids.data].map(Number);
    if (ids.length > 77) { ids.length = 76; ids.push(49407); } while (ids.length < 77) ids.push(49407);
    let s = await open("text_encoder"); const emb = await run(s, { [s.inputNames[0]]: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, 77]) }); const e = new ort.Tensor("float32", Float32Array.from(emb.data), emb.dims); await s.release();
    const sigma = 14.614646911621094, n = 4 * 64 * 64, x = new Float32Array(n), k = Math.sqrt(sigma * sigma + 1);
    for (let i = 0; i < n; i++) x[i] = sigma * Math.sqrt(-2 * Math.log(1 - Math.random())) * Math.cos(2 * Math.PI * Math.random());
    s = await open("unet");
    const eps = (await run(s, { sample: new ort.Tensor("float32", x.map((v) => v / k), [1, 4, 64, 64]), timestep: new ort.Tensor("float32", [999], [1]), encoder_hidden_states: e })).data;
    const lat = x.map((v, i) => v - sigma * eps[i]); await s.release();
    s = await open("vae_decoder"); const px = (await run(s, { [s.inputNames[0]]: new ort.Tensor("float32", lat, [1, 4, 64, 64]) })).data;
    const rgba = new Uint8ClampedArray(512 * 512 * 4), N = 512 * 512;
    for (let i = 0; i < N; i++) { for (let c = 0; c < 3; c++) rgba[i * 4 + c] = (px[c * N + i] / 2 + 0.5) * 255; rgba[i * 4 + 3] = 255; }
    const c = new OffscreenCanvas(512, 512); c.getContext("2d").putImageData(new ImageData(rgba, 512, 512), 0, 0);
    post("image", { blob: await c.convertToBlob({ type: "image/png" }) });
  } catch (e) { post("error", { message: String(e?.message || e) }); }
};
self.onmessage = handle; post("hello");
