import { parseSubject, promptFactsMessages, factsMessages, textMessages, ownType, languageHint, pictureMessages } from "@embergsoft/redaktionshelfer/prompts.js";
import { TEMPLATES, FORMATS, itemsMessages, parseItems, render, toPng } from "@embergsoft/redaktionshelfer/infographic.js";
import { toHtml } from "@embergsoft/redaktionshelfer/markdown.js";
import { compareNumbers } from "@embergsoft/redaktionshelfer/numbers.js";

const $ = (id) => document.getElementById(`rh-${id}`), cfg = JSON.parse(document.getElementById("rh").dataset.config), L = cfg.labels;
const label = (key, values = {}) => Object.entries(values).reduce((s, [k, v]) => s.replace(`{${k}}`, v), L[key] || key);
const state = (text, error) => { $("state").textContent = text; $("state").className = `callout callout-${error ? "danger" : "notice"}`; };
const gb = (n) => (n / 1e9).toFixed(1).replace(".", document.documentElement.lang.startsWith("de") ? "," : ".");
const version = new URL(import.meta.url).search || "?v=0";
const channel = new BroadcastChannel(`redaktionshelfer-${new URLSearchParams(location.search).get("channel")}`);
const on = (id, event, fn) => $(id)?.addEventListener(event, fn);

// ---------------------------------------------------------------- text model
let worker, device, ready = false, busy = false, job = null, picture = null;
const WRITE = ["facts-prompt", "facts-run", "write", "items-run", "ai-prompt-run"];
const buttons = () => { for (const id of WRITE) if ($(id)) $(id).disabled = !ready || busy; $("stop").disabled = !busy; for (const id of ["insert", "insert-all"]) $(id).disabled = busy || !($("text").value.trim() || (picture && $("with").checked)); $("insert").textContent = picture && $("with").checked ? L.insertAll : L.insertText; };
// what the editor can do to get the graphics card (pages must not link to chrome:// addresses -> text to copy)
function gpuHint(reason) {
  const box = document.createElement("div");
  box.className = "rh-hint";
  if (reason === "gpuError") { box.textContent = L["hint.gpuBusy"]; return box; }
  const ua = navigator.userAgent;
  const linuxChrome = /Linux/.test(ua) && !/Android/.test(ua) && /Chrome\//.test(ua);
  box.textContent = !window.isSecureContext ? L["hint.https"] : linuxChrome ? L["hint.linuxFlags"] : L["hint.browser"];
  if (window.isSecureContext && linuxChrome) for (const flag of ["enable-unsafe-webgpu", "enable-vulkan"]) {
    const code = document.createElement("code");
    code.textContent = `chrome://flags/#${flag}`;
    box.append(code);
  }
  return box;
}

function start(dev = "auto", reason = "") {
  worker?.terminate(); ready = false; buttons();
  worker = new Worker(new URL("./text-worker.js" + version, import.meta.url), { type: "module" });
  worker.onerror = (e) => state(label("error", { message: e.message || "worker" }), true);
  worker.onmessage = ({ data: m }) => {
    if (m.type === "hello") worker.postMessage({ type: "load", device: dev, reason, manifest: cfg.textModel, url: cfg.urls.model });
    if (m.type === "device") { device = m.device; $("device").hidden = false; $("device").className = `callout callout-${m.device === "gpu" ? "success" : "warning"}`;
      $("device").textContent = m.device === "gpu" ? label("gpu", { name: m.name }) : label("cpu", { reason: L[`reason.${m.reason}`] || m.reason });
      if (m.device === "cpu") $("device").append(gpuHint(m.reason)); }
    if (m.type === "progress" && m.network) state(label("loading", { loaded: gb(m.loaded), total: gb(m.total) }));
    if (m.type === "starting") state(L.starting);
    if (m.type === "gpufailed") { console.warn("Redaktionshelfer GPU:", m.message); start("cpu", "gpuError"); } // new worker = memory is free again
    if (m.type === "ready") { ready = true; state(L.ready); localStorage.setItem("redaktionshelfer-model", cfg.textModel.id); if (job) send(); else buttons(); }
    if (m.type === "text" && job) { job.target.value += m.text; job.target.scrollTop = job.target.scrollHeight; }
    if (m.type === "done" && job) { const j = job; job = null; busy = false; state(label("done", { seconds: Math.round((performance.now() - j.time) / 1000) })); buttons(); j.resolve(true); }
    if (m.type === "error") { const j = job; job = null; busy = false; state(m.message === "busy" ? L.otherWindow : label("error", { message: m.message }), true); buttons(); j?.resolve(false); $("load-row").hidden = ready; }
  };
}
function send() { busy = true; buttons(); job.target.value = ""; state(L.writing); worker.postMessage({ type: "generate", messages: job.messages, temperature: job.temperature, device }); }
const run = (target, messages, temperature) => new Promise((resolve) => { job = { target: $(target), messages, temperature, resolve, time: performance.now() }; send(); });

if (!cfg.textModel) state(L.noModel, true);
else if (!window.isSecureContext || !navigator.storage?.getDirectory) state(L.noHttps, true);
else if (localStorage.getItem("redaktionshelfer-model") === cfg.textModel.id) { state(L.starting); start(); }
else { state(label("firstLoad", { total: gb(Object.values(cfg.textModel.files).reduce((a, b) => a + b, 0)) })); $("load-row").hidden = false; }
on("load", "click", () => { $("load-row").hidden = true; state(L.starting); navigator.storage.persist?.(); start(); });
on("stop", "click", () => worker?.postMessage({ type: "stop" }));

// ---------------------------------------------------------------- prompt / e-mail -> text
let mailsLoaded = false, mail = null, uid = 0, source = "prompt";
document.querySelectorAll("[data-tab]").forEach((b) => b.addEventListener("click", () => {
  document.querySelectorAll("[data-tab]").forEach((x) => { const a = x === b; x.classList.toggle("active", a); x.setAttribute("aria-selected", a); $(`${x.dataset.tab}-tab`).hidden = !a; });
  source = b.dataset.tab; $("type").options[0].textContent = source === "prompt" ? L.typePrompt : L.unknownType;
  if (source === "mail" && $("mail") && !mailsLoaded) loadMails();
}));
const get = async (url) => { const r = await fetch(url, { credentials: "same-origin" }), j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || `HTTP ${r.status}`); return j; };
const option = (value, text) => Object.assign(document.createElement("option"), { value, textContent: text });
async function loadMails() {
  mailsLoaded = true; $("mail").replaceChildren(option("", L.mailsLoading));
  try {
    const { mails, noSenders } = await get(cfg.urls.mails);
    $("mail").replaceChildren(option("", noSenders ? L.noSenders : mails.length ? L.pickMail : L.noMails), ...mails.map((m) => option(m.uid, `${m.subject || "–"} · ${m.from}${m.date ? " · " + new Date(m.date).toLocaleDateString() : ""}`)));
  } catch (e) { mailsLoaded = false; $("mail").replaceChildren(option("", L.mailError)); state(label("error", { message: e.message }), true); }
}
$("type").replaceChildren(option("", L.typePrompt), ...cfg.types.map((t) => option(t.key, t.label)));
on("mail", "change", async () => {
  uid = +$("mail").value; mail = null; for (const id of ["body", "facts", "text", "items"]) $(id).value = ""; checkNumbers(); paint(); if (!uid) return;
  try { mail = await get(`${cfg.urls.mail}&uid=${uid}`); } catch (e) { return state(label("error", { message: e.message }), true); }
  const s = parseSubject(mail.subject, cfg.types); $("title").value = s.title; autoTitle = ""; $("type").value = s.type; $("body").value = mail.text; showKind();
});
// facts first, from both sources: the editor checks them, then the text is written from the list
on("facts-prompt", "click", async () => { if ($("prompt").value.trim() && await run("facts", promptFactsMessages($("prompt").value.trim()), 0)) checkNumbers(); });
on("facts-run", "click", async () => { if ($("body").value.trim() && await run("facts", factsMessages($("title").value, $("body").value), 0)) checkNumbers(); });
on("write", "click", async () => {
  const type = cfg.types.find((t) => t.key === $("type").value), wish = source === "prompt" && $("prompt").value.trim();
  if (!$("facts").value.trim()) return state(L.factsFirst, true); if (!type && !wish) return state(L.pickType, true);
  $("numbers").hidden = true;
  if (await run("text", textMessages(type ? type.prompt : ownType(wish), ownTitle(), $("facts").value + (type ? "" : languageHint(wish))), 0.3)) fillTitle();
  checkNumbers();
});
// topic = heading of the text, as long as the editor (or the subject of the mail) has not set it
let autoTitle = "";
const ownTitle = () => { const t = $("title").value.trim(); return t === autoTitle ? "" : t; };
function fillTitle() {
  if (ownTitle()) return;
  const text = $("text").value.trim(), line = (text.match(/^#+\s+(.+)$/m)?.[1] || text.split("\n")[0]).replace(/[*_`]/g, "").trim();
  autoTitle = line.length > 90 ? line.slice(0, 90).replace(/\s+\S*$/, "") + " …" : line; $("title").value = autoTitle; paint();
}
// only a hint: words can be wrong, too
function checkNumbers() {
  const text = $("text").value.trim(), list = $("facts").value.trim(), box = $("numbers"); box.hidden = !text || !list; if (box.hidden) return;
  const { unknown, missing, count } = compareNumbers(text, list), lines = [];
  if (unknown.length) lines.push(label("numbers.unknown", { list: unknown.join(", ") }));
  if (missing.length) lines.push(label("numbers.missing", { list: missing.join(", ") }));
  box.hidden = !lines.length && !count; box.className = `rh-numbers ${lines.length ? "rh-numbers-warn" : ""}`; box.textContent = lines.join(" ") || L["numbers.ok"];
}
on("text", "input", () => { buttons(); checkNumbers(); });
on("facts", "input", checkNumbers);
// text and the chosen picture; a picture that is not in the file list yet is saved first
async function insert() {
  let file = null;
  if (picture && $("with").checked) { file = picture.saved || await savePicture(); if (!file) return; }
  channel.postMessage({ html: $("text").value.trim() ? toHtml($("text").value) : "", picture: file && { uid: file.uid, name: file.name } });
}
on("insert", "click", insert); on("insert-all", "click", insert); on("with", "change", buttons);

// ---------------------------------------------------------------- pictures
// the checked facts; without facts the finished text (which the editor has read)
const facts = () => $("facts").value.trim() || $("text").value.trim();
const kind = () => document.querySelector("[name=rh-kind]:checked").value;
const dataUrl = (blob) => new Promise((r) => { const f = new FileReader(); f.onload = () => r(f.result); f.readAsDataURL(blob); });
async function choices(list) { // [{blob, caption, alt, name, kind}]
  picture = null; $("save").hidden = true; $("saved").textContent = ""; buttons();
  const nodes = await Promise.all(list.map(async (p) => {
    const b = Object.assign(document.createElement("button"), { type: "button" }), img = Object.assign(new Image(), { src: await dataUrl(p.blob), alt: p.alt }), text = document.createElement("span"); text.textContent = p.caption; b.append(img, text); b.setAttribute("aria-pressed", "false");
    b.onclick = () => { picture = p; for (const x of $("pictures").children) x.setAttribute("aria-pressed", x === b); $("alt").value = p.alt; $("save").hidden = false; $("saved").textContent = p.saved ? label("saved", { file: p.saved.file }) : ""; buttons(); };
    return b;
  }));
  $("pictures").replaceChildren(...nodes);
}
let painting = 0;
async function paint() {
  if (kind() !== "infographic") return; const turn = ++painting;
  const { items, refused } = parseItems($("items").value, facts()), title = $("title").value.trim();
  $("refused").textContent = refused.length ? label("refused", { lines: refused.join(" · ") }) : "";
  const list = !items.length ? [] : await Promise.all(TEMPLATES.map(async (t) => { const r = render(t, $("format").value, title, items, { color: cfg.color }); return { blob: await toPng(r.svg), alt: r.alt, caption: L[`template.${t}`], name: title || t, kind: "infographic" }; }));
  if (turn === painting) await choices(list);
}
$("format").replaceChildren(...Object.keys(FORMATS).map((k) => option(k, L[`format.${k}`])));
for (const [id, event] of [["items", "input"], ["format", "change"], ["title", "input"]]) on(id, event, paint);
on("items-run", "click", async () => { if (!facts()) return state(L.pickFacts, true); if (await run("items", itemsMessages($("title").value, facts()), 0)) paint(); });
async function showPhotos() {
  if (!mail?.photos.length) { await choices([]); $("pictures").textContent = mail ? L.noPhotos : L.pickMail; return; }
  $("pictures").textContent = L.photosLoading;
  try {
    await choices(await Promise.all(mail.photos.map(async (p, i) => {
      const r = await fetch(`${cfg.urls.photo}&uid=${uid}&index=${i}`, { credentials: "same-origin" }); if (!r.ok) throw new Error(`HTTP ${r.status}`);
      // drawn again: turns the photo the right way, limits the size and removes GPS and camera data
      const img = new Image(); img.src = await dataUrl(await r.blob()); await img.decode(); const k = Math.min(1, 2400 / Math.max(img.width, img.height)), c = document.createElement("canvas");
      c.width = img.width * k; c.height = img.height * k; c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
      return { blob: await new Promise((s) => c.toBlob(s, "image/jpeg", 0.9)), caption: p.name, alt: "", name: p.name.replace(/\.\w+$/, ""), kind: "photo" };
    })));
  } catch (e) { state(label("error", { message: e.message }), true); }
}
function showKind() { document.querySelectorAll("[data-kind]").forEach((d) => { d.hidden = d.dataset.kind !== kind(); }); painting++; if (kind() === "infographic") paint(); else if (kind() === "photo") showPhotos(); else choices([]); }
$("kinds").addEventListener("change", showKind);
on("ai-prompt-run", "click", () => facts() && run("ai-prompt", pictureMessages($("title").value, facts()), 0));
on("ai-run", "click", () => {
  if (!cfg.pictureModel) return state(L.noPictureModel, true); if (!$("ai-prompt").value.trim()) return state(L.pickAiPrompt, true);
  $("ai-run").disabled = true; const w = new Worker(new URL("./picture-worker.js" + version, import.meta.url), { type: "module" }), end = () => { w.terminate(); $("ai-run").disabled = false; };
  w.onerror = (e) => { end(); state(label("error", { message: e.message || "worker" }), true); };
  w.onmessage = async ({ data: m }) => {
    if (m.type === "hello") w.postMessage({ prompt: $("ai-prompt").value, manifest: cfg.pictureModel, url: cfg.urls.model });
    if (m.type === "progress" && m.network) state(label("loading", { loaded: gb(m.loaded), total: gb(m.total) }));
    if (m.type === "drawing") state(L.drawing);
    if (m.type === "error") { end(); state(L[m.message] || label("error", { message: m.message }), true); }
    if (m.type === "image") { end(); state(L.aiDone); await choices([{ blob: m.blob, caption: L.aiCaption, alt: "", name: $("title").value || "bild", kind: "ai" }]); }
  };
});
async function savePicture() {
  if (!picture) return null; const p = picture, alt = $("alt").value.trim();
  if (!alt) { $("alt").focus(); state(L.pickAlt, true); return null; }
  const body = new FormData(); body.set("picture", p.blob, "picture"); body.set("alt", alt); body.set("name", p.name); body.set("kind", p.kind);
  for (const id of ["save-run", "insert", "insert-all"]) $(id).disabled = true;
  try { const r = await fetch(cfg.urls.save, { method: "POST", body, credentials: "same-origin" }), j = await r.json(); if (!r.ok) throw new Error(j.error); p.saved = j; p.alt = alt; $("saved").textContent = label("saved", { file: j.file }); return j; }
  catch (e) { state(label("error", { message: e.message }), true); return null; }
  finally { $("save-run").disabled = false; buttons(); }
}
on("save-run", "click", savePicture);
on("alt", "input", () => { if (picture?.saved) { picture.saved = null; $("saved").textContent = ""; } }); // new alternative text = saved again
buttons();
