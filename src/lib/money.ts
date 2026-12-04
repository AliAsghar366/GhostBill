import Decimal from "decimal.js";

export const D = (v: Decimal.Value) => new Decimal(v);

/** Money is always a decimal string in storage and logic; only rounded for display. */
export function fmtMoney(amount: string | number, currency: string, locale = "en-US"): string {
  const n = Number(amount);
  try {
    return new Intl.NumberFormat(locale, { style: "currency", currency }).format(n);
  } catch {
    return `${n.toFixed(2)} ${currency}`;
  }
}

export function fmtPct(p: string | number): string {
  return `${Number(p).toFixed(1)}%`;
}

export function fmtDate(iso: string): string {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(Date.UTC(y, m - 1, d)).toLocaleDateString("en-US", {
    year: "numeric",
    month: "short",
    day: "numeric",
    timeZone: "UTC",
  });
}
