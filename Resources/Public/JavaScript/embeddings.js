// Word table of Gemma 4 read from the browser disk (OPFS), only the rows that are needed: no GPU memory, hardly any RAM.
const ROW = 6724, BLOCK = 32;                       // see Classes/Service/ModelStorage.php
const TABLES = [ { dim: 1536, q: 0, s: 768, z: 960, mul: 39.25 }, { dim: 8960, q: 984, s: 5464, z: 6584, mul: 16 } ];
const NO_LAYER_INPUT = new Set([258880, 258881]);   // image / audio placeholder -> row 0
export function openEmbeddings(file) {
  const rows = new Map();
  const row = async (id) => {
    let r = rows.get(id);
    if (!r) { r = decode(await file.slice(id * ROW, (id + 1) * ROW).arrayBuffer()); if (rows.size > 2000) rows.clear(); rows.set(id, r); }
    return r;
  };
  return async (ids) => {
    const main = new Float32Array(ids.length * 1536), layer = new Float32Array(ids.length * 8960);
    const list = await Promise.all(Array.from(ids, (id) => row(Number(id))));
    const zero = Array.from(ids).some((id) => NO_LAYER_INPUT.has(Number(id))) ? await row(0) : null;
    list.forEach((r, i) => { main.set(r[0], i * 1536); layer.set((NO_LAYER_INPUT.has(Number(ids[i])) ? zero : r)[1], i * 8960); });
    return { main, layer };
  };
}
function decode(buffer) {
  const b = new Uint8Array(buffer), v = new DataView(buffer), nib = (o, i) => (b[o + (i >> 1)] >> ((i & 1) * 4)) & 15;
  return TABLES.map((t) => {
    const out = new Float32Array(t.dim);
    for (let k = 0; k < t.dim / BLOCK; k++) {
      const scale = v.getFloat32(t.s + k * 4, true) * t.mul, zero = nib(t.z, k);
      for (let i = k * BLOCK; i < (k + 1) * BLOCK; i++) out[i] = (nib(t.q, i) - zero) * scale;
    }
    return out;
  });
}
