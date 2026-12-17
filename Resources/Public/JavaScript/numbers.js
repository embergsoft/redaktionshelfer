// Compares the numbers of the text with the checked facts. Plain code, no AI.
const WORDS = "null eins zwei drei vier fünf sechs sieben acht neun zehn elf zwölf".split(" ");
const MONTHS = "januar februar märz april mai juni juli august september oktober november dezember".split(" ");
// "1.200" = "1200", "18,00" = "18", "07" = "7"; dates 11.01.2027 = 11. Januar 2027
function normal(n) {
  if (/^\d{1,3}(\.\d{3})+(,\d+)?$/.test(n)) n = n.replace(/\./g, "");
  return n.replace(",", ".").replace(/^(\d+\.\d*?)0+$/, "$1").replace(/\.$/, "").replace(/^0+(?=\d)/, "");
}
export function numbersOf(text) {
  const found = new Map(), add = (key, shown) => found.has(key) || found.set(key, shown);
  let s = text.replace(new RegExp(`^\\s*\\d+[.)]\\s+(?!${MONTHS.join("|")})`, "gim"), ""); // numbering of a list
  s = s.replace(/\b(\d{1,2})\.\s?(\d{1,2})\.(\d{4})?/g, (all, d, m, y) => { if (+m < 1 || +m > 12) return all; add(`${+d}.${+m}.`, `${d}.${m}.`); if (y) add(y, y); return " "; });
  s = s.replace(/\b(\d{1,2})\.\s*([A-Za-zä]+)/g, (all, d, month) => { const i = MONTHS.indexOf(month.toLowerCase()) + 1; if (!i) return all; add(`${+d}.${i}.`, `${d}. ${month}`); return " "; });
  for (const [n] of s.matchAll(/\d+(?:[.,:]\d+)*/g)) add(normal(n), n);
  for (const [w] of s.matchAll(/\p{L}+/gu)) { const i = WORDS.indexOf(w.toLowerCase()); if (i > 1) add(`${i}`, w); }
  return found;
}
export function compareNumbers(text, facts) {
  const a = numbersOf(text), b = numbersOf(facts);
  return { unknown: [...a].filter(([k]) => !b.has(k)).map(([, v]) => v), missing: [...b].filter(([k]) => !a.has(k)).map(([, v]) => v), count: a.size };
}
