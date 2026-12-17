// Model files on the browser disk (OPFS). Loaded once in parts from the own TYPO3 server,
// an interrupted download goes on where it stopped. Other versions are deleted.
const ROOT = "redaktionshelfer", PART = 16777216;
const flat = (name) => name.replaceAll("/", "~");
export async function openModel(kind, manifest, url, onProgress) {
  const root = await (await navigator.storage.getDirectory()).getDirectoryHandle(ROOT, { create: true });
  const prefix = manifest.id.replace(/-\d+$/, "");
  for await (const name of root.keys()) if (name !== manifest.id && name.replace(/-\d+$/, "") === prefix) await root.removeEntry(name, { recursive: true }).catch(() => {});
  const dir = await root.getDirectoryHandle(manifest.id, { create: true });
  const names = Object.keys(manifest.files), total = names.reduce((a, n) => a + manifest.files[n], 0), files = new Map();
  let loaded = 0;
  for (const name of names) {
    const size = manifest.files[name], handle = await dir.getFileHandle(flat(name), { create: true });
    let file = await handle.getFile();
    if (file.size !== size) {
      let access;
      try { access = await handle.createSyncAccessHandle(); } catch { throw new Error("busy"); } // second window loads the same file
      try {
        let offset = access.getSize(); if (offset > size) { access.truncate(0); offset = 0; }
        while (offset < size) {
          const part = new Uint8Array(await request(`${url}&model=${kind}&file=${encodeURIComponent(name)}&offset=${offset}`));
          if (!part.length) throw new Error(`${name}: empty answer`);
          if (access.write(part, { at: offset }) !== part.length) throw new Error("disk full");
          offset += part.length; onProgress(loaded + offset, total, true);
        }
        access.flush();
      } finally { access.close(); }
      file = await handle.getFile();
    }
    files.set(name, file); loaded += size; onProgress(loaded, total, false);
  }
  return files;
}
async function request(url) {
  for (let i = 0; ; i++) {
    try { const r = await fetch(url, { credentials: "same-origin" }); if (!r.ok) throw new Error(`HTTP ${r.status}`); return await r.arrayBuffer(); }
    catch (e) { if (i >= 3) throw e; await new Promise((r) => setTimeout(r, 1500 * (i + 1))); }
  }
}
// replaces fetch of the library: files from disk, anything else does not exist -> no request leaves the browser
export const diskFetch = (files) => async (url, init) => {
  const path = decodeURIComponent(new URL(String(url?.url ?? url), "http://disk/").pathname), name = [...files.keys()].find((n) => path.endsWith("/" + n));
  if (!name) return new Response(null, { status: 404 });
  const file = files.get(name), range = new Headers(init?.headers).get("range")?.match(/bytes=(\d+)-(\d*)/);
  if (range) { const a = +range[1], b = range[2] ? Math.min(+range[2], file.size - 1) : file.size - 1; return new Response(file.slice(a, b + 1), { status: 206, headers: { "Content-Length": String(b - a + 1), "Content-Range": `bytes ${a}-${b}/${file.size}` } }); }
  return new Response(init?.method === "HEAD" ? null : file, { headers: { "Content-Length": String(file.size) } });
};
