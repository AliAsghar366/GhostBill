/**
 * Conservative merchant normalization. The goal is a stable grouping key for the *same* merchant,
 * never to merge different merchants. Raw descriptions are always retained alongside the key.
 */
const PREFIXES = [
  /^(sq|tst|sp|pp|paypal|pos|ach|dd|chk|debit card purchase|card purchase|purchase|recurring payment|recurring|payment to|payment|checkcard|visa)\s*[*\-:]\s*/i,
  /^(debit card purchase|card purchase|recurring payment|payment to|pos debit|pos purchase)\s+/i,
];

export function normalizeMerchant(raw: string): string {
  let s = raw.normalize("NFKD").replace(/[̀-ͯ]/g, "").trim();
  for (let i = 0; i < 2; i++) for (const p of PREFIXES) s = s.replace(p, "");
  // "AMAZON PRIME*2K4X9" -> "AMAZON PRIME"
  const star = s.split("*");
  s = (star[0].trim() ? star[0] : star.slice(1).join(" ")).trim();
  const tokens = s
    .toUpperCase()
    .replace(/https?:\/\//g, "")
    .split(/[\s,]+/)
    .filter(Boolean);
  const kept: string[] = [];
  let words = 0;
  for (const t of tokens) {
    // Stop at reference numbers, phone numbers, dates and masked card numbers.
    if (/\d/.test(t) && kept.length > 0) break;
    if (/^#|^X{2,}/.test(t)) break;
    kept.push(t.replace(/[^A-Z0-9.&'/-]/g, ""));
    // "&" / "AND" join words and don't count toward the 3-word cap ("CITY POWER & LIGHT").
    if (t !== "&" && t !== "AND") words++;
    if (words >= 3) break;
  }
  while (kept.length && (kept[kept.length - 1] === "&" || kept[kept.length - 1] === "AND")) kept.pop();
  const key = kept.filter(Boolean).join(" ").replace(/\.$/, "").trim();
  return key || raw.trim().toUpperCase().slice(0, 40);
}

export function displayName(key: string): string {
  return key
    .toLowerCase()
    .split(" ")
    .map((w) => (w.includes(".") || w.length <= 2 ? w : w[0].toUpperCase() + w.slice(1)))
    .join(" ")
    .replace(/\b(\w)(\w*)\.com\b/g, (_, a, b) => `${a.toUpperCase()}${b}.com`);
}
