// The little Markdown the model writes -> HTML. Everything is escaped first.
const esc = (s) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
const inline = (s) => esc(s).replace(/\*\*(.+?)\*\*/g, "<strong>$1</strong>").replace(/(^|\s)\*([^*\s][^*]*)\*/g, "$1<em>$2</em>");
export function toHtml(markdown) {
  const out = []; let list = null, text = [];
  const flush = () => { if (text.length) out.push(`<p>${text.join(" ")}</p>`); text = []; if (list) out.push(`<${list.tag}>${list.items.map((i) => `<li>${i}</li>`).join("")}</${list.tag}>`); list = null; };
  for (const raw of markdown.split("\n")) {
    const line = raw.trim(), h = line.match(/^(#{1,4})\s+(.*)$/), item = line.match(/^(?:([-*•])|\d+[.)])\s+(.*)$/);
    if (!line) flush();
    else if (h) { flush(); const n = Math.min(h[1].length + 1, 4); out.push(`<h${n}>${inline(h[2].replace(/\*\*/g, ""))}</h${n}>`); }
    else if (item) { const tag = item[1] ? "ul" : "ol"; if (text.length || (list && list.tag !== tag)) flush(); (list ||= { tag, items: [] }).items.push(inline(item[2])); }
    else { if (list) flush(); text.push(inline(line)); }
  }
  flush(); return out.join("");
}
