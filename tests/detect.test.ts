import { describe, expect, it } from "vitest";
import fs from "node:fs";
import { applyMapping, parseCsvText, suggestMapping, type ColumnMapping } from "@/lib/csv/parse";
import { detectRecurring } from "@/lib/detection/detect";
import { normalizeMerchant } from "@/lib/detection/normalize";
import type { NormalizedTransaction } from "@/lib/types";

const t = (date: string, desc: string, amount: string, currency = "USD"): NormalizedTransaction => ({ date, rawDescription: desc, amount, currency, row: 0 });

describe("normalizeMerchant", () => {
  it("strips refs and prefixes but keeps distinct merchants distinct", () => {
    expect(normalizeMerchant("STREAMFLIX.COM 800-555-0101 CA")).toBe("STREAMFLIX.COM");
    expect(normalizeMerchant("SQ *BREWHOUSE COFFEE CLUB")).toBe("BREWHOUSE COFFEE CLUB");
    expect(normalizeMerchant("PULSEFIT GYM #4001")).toBe("PULSEFIT GYM");
    expect(normalizeMerchant("AMAZON PRIME*2K4X9")).toBe("AMAZON PRIME");
    expect(normalizeMerchant("PAYPAL *SPOTIFY")).toBe("SPOTIFY");
    expect(normalizeMerchant("CITY POWER & LIGHT")).toBe("CITY POWER & LIGHT");
    expect(normalizeMerchant("ACME DEPOSIT &")).toBe("ACME DEPOSIT");
    expect(normalizeMerchant("NETFLIX")).not.toBe(normalizeMerchant("NETFLOW"));
  });
});

describe("detectRecurring", () => {
  it("monthly fixed with 4 observations is high confidence with correct math", () => {
    const r = detectRecurring([t("2026-01-05", "ACME TV", "10.00"), t("2026-02-05", "ACME TV", "10.00"), t("2026-03-05", "ACME TV", "10.00"), t("2026-04-05", "ACME TV", "10.00")]);
    expect(r.subscriptions).toHaveLength(1);
    const s = r.subscriptions[0];
    expect(s.cadence).toBe("monthly");
    expect(s.confidence).toBe("high");
    expect(s.annualizedCost).toBe("120.00");
    expect(r.alerts).toHaveLength(0);
  });
  it("a single or two same-merchant charges are not a monthly subscription", () => {
    expect(detectRecurring([t("2026-01-05", "SHOP", "10.00")]).subscriptions).toHaveLength(0);
    expect(detectRecurring([t("2026-01-05", "SHOP", "10.00"), t("2026-02-05", "SHOP", "10.00")]).subscriptions).toHaveLength(0);
  });
  it("weekly, quarterly, annual math", () => {
    const wk = detectRecurring([0, 7, 14, 21, 28].map((d) => t(new Date(Date.UTC(2026, 0, 1 + d)).toISOString().slice(0, 10), "WEEKLY CO", "6.00")));
    expect(wk.subscriptions[0].cadence).toBe("weekly");
    expect(wk.subscriptions[0].annualizedCost).toBe("312.00");
    const q = detectRecurring([t("2026-01-15", "BOX", "30.00"), t("2026-04-15", "BOX", "30.00"), t("2026-07-15", "BOX", "30.00")]);
    expect(q.subscriptions[0].cadence).toBe("quarterly");
    expect(q.subscriptions[0].annualizedCost).toBe("120.00");
    const a = detectRecurring([t("2025-03-12", "ANNUAL", "60.00"), t("2026-03-12", "ANNUAL", "60.00")]);
    expect(a.subscriptions[0].cadence).toBe("annual");
    expect(a.subscriptions[0].annualizedCost).toBe("60.00");
    expect(a.subscriptions[0].confidence).toBe("low");
    expect(a.subscriptions[0].status).toBe("needs_review");
  });
  it("does not mix currencies", () => {
    const r = detectRecurring([t("2026-01-02", "TRAVEL", "9.99"), t("2026-02-02", "TRAVEL", "9.99"), t("2026-03-02", "TRAVEL", "9.99"), t("2026-02-20", "TRAVEL", "12.00", "EUR")]);
    expect(r.subscriptions).toHaveLength(1);
    expect(r.subscriptions[0].currency).toBe("USD");
  });
  it("irregular same-merchant spending (groceries) is not detected", () => {
    const r = detectRecurring([t("2026-01-03", "FRESHMART", "54.32"), t("2026-01-19", "FRESHMART", "121.07"), t("2026-02-11", "FRESHMART", "33.80"), t("2026-02-20", "FRESHMART", "70.00")]);
    expect(r.subscriptions).toHaveLength(0);
  });
  it("raises a price alert only for a comparable like-for-like increase", () => {
    const r = detectRecurring([t("2026-01-05", "STREAM", "15.49"), t("2026-02-05", "STREAM", "15.49"), t("2026-03-05", "STREAM", "15.49"), t("2026-04-05", "STREAM", "17.99")]);
    expect(r.alerts).toHaveLength(1);
    expect(r.alerts[0]).toMatchObject({ previousAmount: "15.49", latestAmount: "17.99", difference: "2.50", percentage: "16.14" });
    expect(r.subscriptions[0].annualizedCost).toBe("215.88");
    // decrease -> no alert; tiny change -> no alert
    expect(detectRecurring([t("2026-01-05", "S", "15.49"), t("2026-02-05", "S", "15.49"), t("2026-03-05", "S", "15.49"), t("2026-04-05", "S", "14.00")]).alerts).toHaveLength(0);
    expect(detectRecurring([t("2026-01-05", "S", "15.49"), t("2026-02-05", "S", "15.49"), t("2026-03-05", "S", "15.49"), t("2026-04-05", "S", "15.60")]).alerts).toHaveLength(0);
  });
  it("ignores credits/refunds and is deterministic", () => {
    const input = [t("2026-01-05", "X", "-10.00"), t("2026-02-05", "X", "-10.00"), t("2026-03-05", "X", "-10.00")];
    expect(detectRecurring(input).subscriptions).toHaveLength(0);
    const a = detectRecurring([t("2026-01-05", "Y", "5.00"), t("2026-02-05", "Y", "5.00"), t("2026-03-05", "Y", "5.00")]);
    const b = detectRecurring([t("2026-03-05", "Y", "5.00"), t("2026-01-05", "Y", "5.00"), t("2026-02-05", "Y", "5.00")]);
    expect(a).toEqual(b);
  });
});

describe("sample statement fixture", () => {
  const text = fs.readFileSync("public/sample-statement.csv", "utf8");
  const parsed = parseCsvText(text);
  const sug = suggestMapping(parsed);
  const mapping = { ...sug.mapping, amountSign: sug.mapping.amountSign!, } as ColumnMapping;
  const mapped = applyMapping(parsed, mapping);
  const res = detectRecurring(mapped.transactions);
  const byKey = Object.fromEntries(res.subscriptions.map((s) => [`${s.merchantKey}/${s.currency}`, s]));
  it("maps confidently and removes the duplicate row", () => {
    expect(sug.confident).toBe(true);
    expect(mapped.duplicatesRemoved).toBe(1);
  });
  it("finds expected subscriptions", () => {
    expect(byKey["STREAMFLIX.COM/USD"]).toMatchObject({ cadence: "monthly", estimatedAmount: "17.99", confidence: "high" });
    expect(byKey["PULSEFIT GYM/USD"]).toMatchObject({ cadence: "monthly", estimatedAmount: "29.99", annualizedCost: "359.88" });
    expect(byKey["CLOUDNOTES ANNUAL PLAN/USD"]).toMatchObject({ cadence: "annual", status: "needs_review" });
    expect(byKey["BREWHOUSE COFFEE CLUB/USD"]).toMatchObject({ cadence: "weekly" });
    expect(byKey["SNACKCRATE QUARTERLY BOX/USD"]).toMatchObject({ cadence: "quarterly" });
    expect(byKey["TRAVELPASS PREMIUM/USD"]).toBeDefined();
    expect(byKey["TRAVELPASS PREMIUM/EUR"]).toBeUndefined();
  });
  it("does not flag one-offs, groceries, payroll", () => {
    const keys = res.subscriptions.map((s) => s.merchantKey);
    for (const k of ["BIG SHOP ELECTRONICS", "FRESHMART GROCERY", "ACME PAYROLL DEPOSIT"]) expect(keys).not.toContain(k);
  });
  it("raises exactly the Streamflix price alert", () => {
    expect(res.alerts.map((a) => a.merchantKey)).toEqual(["STREAMFLIX.COM"]);
    expect(res.alerts[0]).toMatchObject({ previousAmount: "15.49", latestAmount: "17.99" });
  });
});
