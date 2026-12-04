import Papa from "papaparse";
import Decimal from "decimal.js";
import type { NormalizedTransaction } from "@/lib/types";

export const LIMITS = {
  maxBytes: 2 * 1024 * 1024,
  maxRows: 5000,
  previewRows: 10,
};

export type DateFormat = "auto" | "ymd" | "mdy" | "dmy";

export interface ColumnMapping {
  date: string;
  description: string;
  /** Single signed amount column. Either `amount` or `debit`/`credit` must be given. */
  amount?: string;
  debit?: string;
  credit?: string;
  currency?: string;
  /** Only used with a single `amount` column. */
  amountSign: "negative_is_charge" | "positive_is_charge";
  dateFormat: DateFormat;
  decimalSeparator: "." | ",";
  defaultCurrency: string;
}

export interface ParsedCsv {
  headers: string[];
  rows: Record<string, string>[];
  warnings: string[];
}

export class CsvError extends Error {
  constructor(
    public code: "INVALID_CSV" | "FILE_TOO_LARGE" | "TOO_MANY_ROWS" | "EMPTY_FILE",
    message: string,
    public details: Record<string, unknown> = {},
  ) {
    super(message);
  }
}

/** Strip a UTF-8 BOM (U+FEFF) if present. */
export function stripBom(text: string): string {
  return text.charCodeAt(0) === 0xfeff ? text.slice(1) : text;
}

export function parseCsvText(textIn: string): ParsedCsv {
  if (textIn.length > LIMITS.maxBytes) {
    throw new CsvError("FILE_TOO_LARGE", "The file is larger than the 2 MB limit.");
  }
  const text = stripBom(textIn);
  if (!text.trim()) throw new CsvError("EMPTY_FILE", "The file is empty.");
  // Cheap content sniff: binary / non-text content contains NUL bytes.
  if (text.includes("\u0000")) throw new CsvError("INVALID_CSV", "The file does not look like a text CSV.");

  const res = Papa.parse<string[]>(text, { skipEmptyLines: "greedy", delimiter: "" });
  const data = res.data;
  if (!data.length) throw new CsvError("EMPTY_FILE", "The file has no rows.");

  const headers = data[0].map((h) => String(h ?? "").trim());
  if (headers.length < 2 || headers.every((h) => !h)) {
    throw new CsvError("INVALID_CSV", "The first row must contain column headers.");
  }
  // Disambiguate blank / duplicate headers.
  const seen = new Map<string, number>();
  const uniqueHeaders = headers.map((h, i) => {
    const base = h || `Column ${i + 1}`;
    const n = (seen.get(base) ?? 0) + 1;
    seen.set(base, n);
    return n === 1 ? base : `${base} (${n})`;
  });

  const body = data.slice(1);
  if (body.length > LIMITS.maxRows) {
    throw new CsvError("TOO_MANY_ROWS", `The file has more than ${LIMITS.maxRows} rows.`, {
      rows: body.length,
    });
  }
  const warnings: string[] = [];
  const rows: Record<string, string>[] = [];
  let malformed = 0;
  body.forEach((cells) => {
    if (cells.length !== uniqueHeaders.length) malformed++;
    const rec: Record<string, string> = {};
    uniqueHeaders.forEach((h, i) => (rec[h] = (cells[i] ?? "").trim()));
    rows.push(rec);
  });
  if (malformed) warnings.push(`${malformed} row(s) had a different number of columns than the header.`);
  for (const e of res.errors) {
    if (e.type === "Delimiter") continue;
  }
  return { headers: uniqueHeaders, rows, warnings };
}

// ---------- column guessing ----------

const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]/g, "");
const find = (headers: string[], candidates: string[]) =>
  headers.find((h) => candidates.includes(norm(h)));

export interface MappingSuggestion {
  mapping: Partial<ColumnMapping>;
  dateFormatAmbiguous: boolean;
  confident: boolean;
}

export function suggestMapping(parsed: ParsedCsv): MappingSuggestion {
  const { headers, rows } = parsed;
  const date = find(headers, ["date", "transactiondate", "postdate", "posteddate", "postingdate", "bookingdate", "valuedate"]);
  const description = find(headers, ["description", "merchant", "payee", "name", "details", "memo", "narrative", "transactiondescription", "reference"]);
  const amount = find(headers, ["amount", "transactionamount", "value", "amt"]);
  const debit = find(headers, ["debit", "debitamount", "withdrawal", "withdrawals", "moneyout", "paidout"]);
  const credit = find(headers, ["credit", "creditamount", "deposit", "deposits", "moneyin", "paidin"]);
  const currency = find(headers, ["currency", "ccy", "currencycode"]);

  const mapping: Partial<ColumnMapping> = {
    date,
    description,
    amount: amount ?? undefined,
    debit: !amount ? debit : undefined,
    credit: !amount ? credit : undefined,
    currency,
    dateFormat: "auto",
    decimalSeparator: ".",
    defaultCurrency: "USD",
  };

  // Sign convention: if most non-zero amounts are negative, charges are negative.
  if (mapping.amount) {
    let neg = 0;
    let pos = 0;
    for (const r of rows.slice(0, 500)) {
      const v = r[mapping.amount];
      if (!v) continue;
      if (/^\s*[-(]|-\s*$/.test(v)) neg++;
      else pos++;
    }
    mapping.amountSign = neg > pos ? "negative_is_charge" : "positive_is_charge";
  } else {
    mapping.amountSign = "positive_is_charge";
  }

  // Decimal comma sniff: values like 12,99 with no dot-decimals.
  const sample = mapping.amount ?? mapping.debit;
  if (sample) {
    const vals = rows.slice(0, 200).map((r) => r[sample]).filter(Boolean);
    const comma = vals.filter((v) => /\d,\d{2}\s*$/.test(v) && !/\.\d{1,2}\s*$/.test(v)).length;
    const dot = vals.filter((v) => /\.\d{1,2}\s*$/.test(v)).length;
    if (comma > 0 && dot === 0) mapping.decimalSeparator = ",";
  }

  const dateFormatAmbiguous = mapping.date ? isDateFormatAmbiguous(rows.map((r) => r[mapping.date!])) : false;
  const confident = Boolean(date && description && (amount || debit || credit)) && !dateFormatAmbiguous;
  return { mapping, dateFormatAmbiguous, confident };
}

// ---------- dates ----------

export function detectDateFormat(values: string[]): { format: Exclude<DateFormat, "auto">; ambiguous: boolean } {
  let ymd = 0;
  let firstGt12 = 0;
  let secondGt12 = 0;
  let slashed = 0;
  for (const v of values) {
    const s = v.trim();
    if (/^\d{4}[-/.]\d{1,2}[-/.]\d{1,2}/.test(s)) {
      ymd++;
      continue;
    }
    const m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})/);
    if (m) {
      slashed++;
      if (Number(m[1]) > 12) firstGt12++;
      if (Number(m[2]) > 12) secondGt12++;
    }
  }
  if (ymd >= slashed) return { format: "ymd", ambiguous: false };
  if (firstGt12 && !secondGt12) return { format: "dmy", ambiguous: false };
  if (secondGt12 && !firstGt12) return { format: "mdy", ambiguous: false };
  if (firstGt12 && secondGt12) return { format: "mdy", ambiguous: true };
  return { format: "mdy", ambiguous: slashed > 0 };
}

export function isDateFormatAmbiguous(values: string[]): boolean {
  return detectDateFormat(values).ambiguous;
}

function validIso(y: number, m: number, d: number): string | null {
  if (m < 1 || m > 12 || d < 1 || d > 31) return null;
  const dt = new Date(Date.UTC(y, m - 1, d));
  if (dt.getUTCFullYear() !== y || dt.getUTCMonth() !== m - 1 || dt.getUTCDate() !== d) return null;
  return `${String(y).padStart(4, "0")}-${String(m).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function parseDate(raw: string, format: Exclude<DateFormat, "auto">): string | null {
  const s = raw.trim();
  if (!s) return null;
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T\s].*)?$/);
  if (m) return validIso(Number(m[1]), Number(m[2]), Number(m[3]));
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/);
  if (m) {
    let y = Number(m[3]);
    if (m[3].length === 2) y += y < 70 ? 2000 : 1900;
    const a = Number(m[1]);
    const b = Number(m[2]);
    return format === "dmy" ? validIso(y, b, a) : validIso(y, a, b);
  }
  // e.g. "12 Jan 2026" / "Jan 12, 2026"
  const t = Date.parse(`${s} UTC`);
  if (!Number.isNaN(t) && /[A-Za-z]{3}/.test(s)) {
    const dt = new Date(t);
    return validIso(dt.getUTCFullYear(), dt.getUTCMonth() + 1, dt.getUTCDate());
  }
  return null;
}

// ---------- amounts ----------

/** Parse a money string into a Decimal, or null when it is not a number. Sign is preserved as written. */
export function parseAmount(raw: string, decimalSeparator: "." | ","): Decimal | null {
  let s = raw.trim();
  if (!s) return null;
  let negative = false;
  if (/^\(.*\)$/.test(s)) {
    negative = true;
    s = s.slice(1, -1);
  }
  if (/-\s*$/.test(s)) {
    negative = true;
    s = s.replace(/-\s*$/, "");
  }
  s = s.replace(/^\s*([+-])\s*/, (_, sign) => {
    if (sign === "-") negative = !negative;
    return "";
  });
  // Remove currency symbols / codes / spaces.
  s = s.replace(/[^\d.,]/g, "");
  if (!s) return null;
  if (decimalSeparator === ",") s = s.replace(/\./g, "").replace(",", ".");
  else s = s.replace(/,/g, "");
  if (!/^\d*\.?\d+$|^\d+\.$/.test(s)) return null;
  const d = new Decimal(s);
  return negative ? d.neg() : d;
}

// ---------- apply mapping ----------

export interface MappingResult {
  transactions: NormalizedTransaction[];
  warnings: string[];
  skipped: { row: number; reason: string }[];
  duplicatesRemoved: number;
}

const CURRENCY_RE = /^[A-Z]{3}$/;

export function validateMapping(m: ColumnMapping, headers: string[]): string | null {
  const has = (h?: string) => !h || headers.includes(h);
  if (!m.date || !headers.includes(m.date)) return "Choose the date column.";
  if (!m.description || !headers.includes(m.description)) return "Choose the description column.";
  if (!m.amount && !m.debit && !m.credit) return "Choose an amount column (or debit/credit columns).";
  if (![m.amount, m.debit, m.credit, m.currency].every(has)) return "A mapped column does not exist in the file.";
  if (!CURRENCY_RE.test(m.defaultCurrency)) return "Default currency must be a 3-letter ISO code such as USD.";
  return null;
}

export function applyMapping(parsed: ParsedCsv, mapping: ColumnMapping): MappingResult {
  const { rows } = parsed;
  const warnings: string[] = [];
  const skipped: { row: number; reason: string }[] = [];
  const txns: NormalizedTransaction[] = [];

  let dateFormat: Exclude<DateFormat, "auto">;
  if (mapping.dateFormat === "auto") dateFormat = detectDateFormat(rows.map((r) => r[mapping.date])).format;
  else dateFormat = mapping.dateFormat;

  const seen = new Set<string>();
  let dupes = 0;
  rows.forEach((r, idx) => {
    const rowNo = idx + 2; // header is row 1
    const date = parseDate(r[mapping.date] ?? "", dateFormat);
    if (!date) {
      skipped.push({ row: rowNo, reason: "Unrecognised date" });
      return;
    }
    const description = (r[mapping.description] ?? "").trim();
    if (!description) {
      skipped.push({ row: rowNo, reason: "Missing description" });
      return;
    }

    let amount: Decimal | null = null;
    if (mapping.amount) {
      const v = parseAmount(r[mapping.amount] ?? "", mapping.decimalSeparator);
      if (v) amount = mapping.amountSign === "negative_is_charge" ? v.neg() : v;
    } else {
      const deb = r[mapping.debit ?? ""] ? parseAmount(r[mapping.debit!], mapping.decimalSeparator) : null;
      const cred = r[mapping.credit ?? ""] ? parseAmount(r[mapping.credit!], mapping.decimalSeparator) : null;
      if (deb && !deb.isZero()) amount = deb.abs();
      else if (cred && !cred.isZero()) amount = cred.abs().neg();
    }
    if (!amount) {
      skipped.push({ row: rowNo, reason: "Blank or invalid amount" });
      return;
    }
    if (amount.isZero()) {
      skipped.push({ row: rowNo, reason: "Zero amount" });
      return;
    }

    let currency = mapping.defaultCurrency;
    if (mapping.currency) {
      const c = (r[mapping.currency] ?? "").trim().toUpperCase();
      if (CURRENCY_RE.test(c)) currency = c;
      else if (c) {
        skipped.push({ row: rowNo, reason: `Unrecognised currency "${c.slice(0, 8)}"` });
        return;
      }
    }

    const amountStr = amount.toFixed(2);
    const key = `${date}|${amountStr}|${currency}|${description.toLowerCase()}`;
    if (seen.has(key)) {
      dupes++;
      return;
    }
    seen.add(key);
    txns.push({ date, rawDescription: description.slice(0, 300), amount: amountStr, currency, row: rowNo });
  });

  if (skipped.length) warnings.push(`${skipped.length} row(s) were skipped (see details).`);
  if (dupes) warnings.push(`${dupes} duplicate row(s) in the file were ignored.`);
  return { transactions: txns, warnings, skipped, duplicatesRemoved: dupes };
}
