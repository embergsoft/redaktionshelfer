// Infographic from CHECKED facts, drawn by code (SVG): works without GPU, invents nothing.
import { ICONS } from "@embergsoft/redaktionshelfer/icons.js";
export const TEMPLATES = ["karten", "seite", "zahl"]; // texts: js.template.*
export const FORMATS = { social: { label: "Social Media 1200 × 630", w: 1200, h: 630 }, banner: { label: "Banner 1600 × 600", w: 1600, h: 600 }, quadrat: { label: "Quadrat 1080 × 1080", w: 1080, h: 1080 } };
export const THEME = { color: "#1a568f", text: "#222222", muted: "#666666", background: "#ffffff", font: "Arial, Helvetica, sans-serif", logo: "" };

export const itemsMessages = (title, facts) => [
  { role: "system", content: `Du wählst aus einer Faktenliste die 3 bis 4 wichtigsten Angaben für eine Infografik. Antworte nur mit Zeilen in dieser Form:\nsymbol | wert | beschreibung (3 bis 4 Zeilen, ohne Kopfzeile)\nsymbol: genau eines dieser Wörter: ${Object.keys(ICONS).join(", ")}.\nwert: höchstens 18 Zeichen, genau wie in der Liste, am besten eine Zahl mit Einheit oder ein Datum.\nbeschreibung: 1 bis 4 Wörter, die sagen, worum es geht.\nBeispiel:\npreis | ab 30 € | pro Person und Nacht\nWörter wie „bis zu“, „ca.“, „ab“ gehören zum Wert. Datum so schreiben wie in der Liste. Nichts erfinden, nichts umrechnen.` },
  { role: "user", content: `Thema: ${title}\n\nFakten:\n${facts}` },
];
const MONTHS = "januar februar märz april mai juni juli august september oktober november dezember".split(" ");
const LIMITS = "bis zu|ca\\.|circa|etwa|rund|ungefähr|mindestens|höchstens|maximal|über|unter|nur|ab|bis";
// "icon | value | label" lines -> items. A number that is not in the facts is refused.
export function parseItems(text, facts) {
  const numbers = (s) => s.match(/\d+(?:[.,:]\d+)*/g) || [], known = new Set(numbers(facts)), items = [], refused = [];
  // "11. Januar 2027" may also be written 11.01.2027 / 11.1.2027
  for (const [, d, month, y] of facts.matchAll(/(\d{1,2})\.\s*([A-Za-zä]+)(?:\s+(\d{4}))?/g)) {
    const i = MONTHS.indexOf(month.toLowerCase()) + 1; if (!i) continue;
    for (const dd of [d, d.padStart(2, "0")]) for (const mm of [`${i}`, `${i}`.padStart(2, "0")]) { known.add(`${dd}.${mm}`); if (y) known.add(`${dd}.${mm}.${y}`); }
  }
  for (const line of text.split("\n")) {
    const p = line.replace(/^[-*\s]+/, "").replace(/^symbol\s*:\s*/i, "").split("|").map((x) => x.trim());
    if (p.length < 3 || !p[1] || /^(wert|-+)$/i.test(p[1])) continue;
    const nums = numbers(p[1] + " " + p[2]);
    if (nums.some((n) => !known.has(n))) { refused.push(line.trim()); continue; }
    // "bis zu 250 Arbeiter" must not become "250 Arbeiter": put a lost limiting word back,
    // only when the same number is followed by the same word in the facts ("ab 3 Nächten" is not "3 Zimmer")
    const whole = `${p[1]} ${p[2]}`, n = numbers(p[1])[0];
    if (n && !new RegExp(`(^|\\s)(${LIMITS})(\\s|$)`, "i").test(whole)) {
      const m = facts.match(new RegExp(`(?:^|\\s)(${LIMITS})\\s+${n.replace(/\./g, "\\.")}\\s+([\\p{L}€%²]+)`, "imu"));
      if (m && whole.toLowerCase().split(/[^\p{L}€%²]+/u).includes(m[2].toLowerCase())) p[1] = `${m[1].toLowerCase()} ${p[1]}`;
    }
    if (items.length < 4) items.push({ icon: ICONS[p[0].toLowerCase()] ? p[0].toLowerCase() : "info", value: p[1], label: p[2] });
  }
  return { items, refused };
}

const esc = (s) => String(s).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const ctx = document.createElement("canvas").getContext("2d");
const width = (s, size, bold, font) => { ctx.font = `${bold ? "bold " : ""}${size}px ${font}`; return ctx.measureText(s).width; };
// largest size at which the text fits into w x maxLines
function fit(text, { w, max, min, lines: maxLines, bold, font, maxH = Infinity }) {
  for (let size = max; ; size -= 2) {
    const lines = [""];
    for (const word of text.split(/\s+/)) {
      const t = lines.at(-1) ? lines.at(-1) + " " + word : word;
      if (width(t, size, bold, font) <= w || !lines.at(-1)) lines[lines.length - 1] = t; else lines.push(word);
    }
    if ((lines.length <= maxLines && lines.length * size * 1.2 <= maxH && lines.every((l) => width(l, size, bold, font) <= w)) || size <= min) return { size, lines: lines.slice(0, maxLines), height: Math.min(lines.length, maxLines) * size * 1.2 };
  }
}
const draw = (f, x, y, fill, { bold, anchor = "start", font }) => f.lines.map((l, i) => `<text x="${x}" y="${(y + f.size * 0.95 + i * f.size * 1.2).toFixed(1)}" font-family="${esc(font)}" font-size="${f.size}" font-weight="${bold ? 700 : 400}" text-anchor="${anchor}" fill="${fill}">${esc(l)}</text>`).join("");
const icon = (name, x, y, size, color) => `<g transform="translate(${x} ${y}) scale(${size / 24})" fill="none" stroke="${color}" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round">${ICONS[name]}</g>`;

export function render(template, format, title, items, theme = {}) {
  const t = { ...THEME, ...theme }, { w, h } = FORMATS[format], font = t.font, pad = Math.round(Math.min(w, h) * 0.08), tall = h >= w;
  const text = (s, o) => fit(s, { font, ...o }), put = (f, x, y, c, o = {}) => draw(f, x, y, c, { font, ...o });
  let o = `<rect width="${w}" height="${h}" fill="${t.background}"/>`;
  const logo = (x, y, s) => t.logo ? `<image href="${esc(t.logo)}" x="${x}" y="${y}" width="${s * 2}" height="${s}" preserveAspectRatio="xMaxYMid meet"/>` : "";
  if (template === "karten") {
    o = `<rect width="${w}" height="${h}" fill="#f5f5f5"/><rect width="${w}" height="14" fill="${t.color}"/>`;
    const head = text(title, { w: w - 2 * pad, max: h * 0.11, min: 26, lines: 2, bold: true });
    o += put(head, pad, pad, t.text, { bold: true });
    const cols = tall ? Math.min(2, items.length) : items.length, rows = Math.ceil(items.length / (cols || 1)), gap = 24, top = pad + head.height + 34;
    const cw = (w - 2 * pad - gap * (cols - 1)) / cols, ch = (h - top - pad - gap * (rows - 1)) / rows;
    const s = Math.min(76, ch * 0.24), cards = items.map((it) => ({ v: text(it.value, { w: cw - 36, max: 56, min: 20, lines: 2, bold: true }), l: text(it.label, { w: cw - 36, max: 27, min: 16, lines: 3 }) }));
    const vh = Math.max(...cards.map((k) => k.v.height)), lh = Math.max(...cards.map((k) => k.l.height)); // same rows in all cards
    items.forEach((it, i) => {
      const x = pad + (i % cols) * (cw + gap), y = top + Math.floor(i / cols) * (ch + gap), c = x + cw / 2, { v, l } = cards[i], yy = y + (ch - (s + 26 + vh + lh)) / 2;
      o += `<rect x="${x}" y="${y}" width="${cw}" height="${ch}" rx="18" fill="${t.background}"/>` + icon(it.icon, c - s / 2, yy, s, t.color);
      o += put(v, c, yy + s + 18 + (vh - v.height) / 2, t.text, { bold: true, anchor: "middle" }) + put(l, c, yy + s + 26 + vh, t.muted, { anchor: "middle" });
    });
    o += logo(w - pad - 120, 26, 60);
  } else if (template === "seite") {
    const aw = tall ? w : w * 0.42, ah = tall ? h * 0.36 : h;
    const head = text(title, { w: aw - 2 * pad, max: h * 0.13, min: 26, lines: 5, bold: true, maxH: ah - 2 * pad - 30 });
    o += `<rect width="${aw}" height="${ah}" fill="${t.color}"/><rect x="${pad}" y="${(ah - head.height) / 2 - 34}" width="72" height="8" rx="4" fill="#fff"/>` + put(head, pad, (ah - head.height) / 2, "#ffffff", { bold: true });
    const x = (tall ? 0 : aw) + pad, top = tall ? ah : 0, rh = (h - top - 2 * pad * 0.8) / items.length, s = Math.min(68, rh * 0.6);
    items.forEach((it, i) => {
      const y = top + pad * 0.8 + i * rh, tw = w - x - s - 30 - pad, v = text(it.value, { w: tw, max: 46, min: 20, lines: 1, bold: true }), l = text(it.label, { w: tw, max: 27, min: 16, lines: 2 });
      const yy = y + (rh - v.height - l.height) / 2;
      o += (i ? `<line x1="${x}" x2="${w - pad}" y1="${y}" y2="${y}" stroke="#e3e3e3" stroke-width="2"/>` : "") + icon(it.icon, x, y + (rh - s) / 2, s, t.color) + put(v, x + s + 30, yy, t.text, { bold: true }) + put(l, x + s + 30, yy + v.height, t.muted);
    });
    o += logo(pad, h - 80, 50);
  } else {
    const [first, ...rest] = items, c = w / 2;
    o = `<rect width="${w}" height="${h}" fill="${t.color}"/>`;
    const head = text(title, { w: w - 2 * pad, max: h * 0.075, min: 24, lines: 2, bold: true }); o += put(head, c, pad * 0.9, "#ffffff", { bold: true, anchor: "middle" });
    const foot = rest.length ? h * (tall ? 0.22 : 0.27) : 0, top = pad * 0.9 + head.height;
    if (first) {
      const v = text(first.value, { w: w - 2 * pad, max: h * (tall ? 0.2 : 0.3), min: 40, lines: 1, bold: true }), l = text(first.label, { w: w - 2 * pad, max: h * 0.065, min: 22, lines: 2 });
      const y = top + (h - top - foot - v.height - l.height) / 2;
      o += put(v, c, y, "#ffffff", { bold: true, anchor: "middle" }) + put(l, c, y + v.height, "#ffffff", { anchor: "middle" });
    }
    if (foot) {
      o += `<rect y="${h - foot}" width="${w}" height="${foot}" fill="${t.background}"/>`;
      const cw = (w - 2 * pad) / rest.length;
      rest.forEach((it, i) => {
        const s = Math.min(54, foot * 0.36), x = pad + i * cw, tw = cw - s - 34, v = text(it.value, { w: tw, max: 34, min: 16, lines: 2, bold: true }), l = text(it.label, { w: tw, max: 22, min: 14, lines: 2 });
        const y = h - foot + (foot - v.height - l.height) / 2;
        o += icon(it.icon, x, h - foot + (foot - s) / 2, s, t.color) + put(v, x + s + 16, y, t.text, { bold: true }) + put(l, x + s + 16, y + v.height, t.muted);
      });
    }
    o += logo(w - pad - 100, 20, 50);
  }
  const alt = `${title}: ${items.map((i) => `${i.value} ${i.label}`).join(", ")}`;
  return { alt, svg: `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}" viewBox="0 0 ${w} ${h}" role="img"><title>${esc(alt)}</title>${o}</svg>` };
}
export async function toPng(svg) {
  const img = new Image(); img.src = "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg); await img.decode();
  const c = document.createElement("canvas"); c.width = img.width; c.height = img.height; c.getContext("2d").drawImage(img, 0, 0);
  return new Promise((r) => c.toBlob(r, "image/png"));
}
