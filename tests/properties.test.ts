import { describe, expect, it } from "vitest";
import fc from "fast-check";
import Decimal from "decimal.js";
import { detectRecurring, fingerprint } from "@/lib/detection/detect";
import { normalizeMerchant } from "@/lib/detection/normalize";
import { parseAmount } from "@/lib/csv/parse";
import type { NormalizedTransaction } from "@/lib/types";

/**
 * Property-based tests: instead of hand-picked examples, fast-check generates many inputs and
 * shrinks failures to a minimal counter-example. Each property mirrors a requirement in
 * .kiro/specs/recurring-detection/requirements.md.
 */

const iso = (d: Date) => d.toISOString().slice(0, 10);
const money = (cents: number) => (cents / 100).toFixed(2);
const tx = (date: string, desc: string, amount: string, currency = "USD"): NormalizedTransaction => ({ date, rawDescription: desc, amount, currency, row: 0 });

const merchant = fc.constantFrom("ACME TV", "PULSEFIT GYM #4001", "SQ *BREWHOUSE COFFEE", "CLOUDNOTES", "CITY POWER & LIGHT");
const currency = fc.constantFrom("USD", "EUR", "GBP");
const anyTxn = fc.record({
  day: fc.integer({ min: 0, max: 700 }),
  desc: merchant,
  cents: fc.integer({ min: -5000, max: 20000 }),
  cur: currency,
}).map((r) => tx(iso(new Date(Date.UTC(2025, 0, 1 + r.day))), r.desc, money(r.cents), r.cur));

describe("detectRecurring properties", () => {
  it("is deterministic and independent of input order", () => {
    fc.assert(
      fc.property(fc.array(anyTxn, { maxLength: 60 }), fc.integer(), (txns, seed) => {
        const shuffled = [...txns].sort((a, b) => ((seed ^ a.date.length * 31) % 7) - 3 || a.date.localeCompare(b.date) * (seed % 2 ? -1 : 1));
        const key = (r: ReturnType<typeof detectRecurring>) =>
          r.subscriptions.map((s) => `${s.merchantKey}|${s.currency}|${s.cadence}|${s.estimatedAmount}|${s.confidence}`).sort();
        expect(key(detectRecurring(shuffled))).toEqual(key(detectRecurring(txns)));
      }),
      { numRuns: 200 },
    );
  });

  it("never mixes currencies: every matched charge has the subscription's currency", () => {
    fc.assert(
      fc.property(fc.array(anyTxn, { maxLength: 80 }), (txns) => {
        const byFp = new Map(txns.map((t) => [fingerprint(t), t.currency]));
        for (const s of detectRecurring(txns).subscriptions) {
          for (const fp of s.transactionFingerprints) expect(byFp.get(fp)).toBe(s.currency);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("annualized cost is 12x the monthly equivalent and never negative", () => {
    fc.assert(
      fc.property(fc.array(anyTxn, { maxLength: 80 }), (txns) => {
        for (const s of detectRecurring(txns).subscriptions) {
          expect(new Decimal(s.annualizedCost).gte(0)).toBe(true);
          const diff = new Decimal(s.monthlyEquivalent).mul(12).minus(s.annualizedCost).abs();
          expect(diff.lte(0.01)).toBe(true);
        }
      }),
      { numRuns: 200 },
    );
  });

  it("refunds and credits alone never produce a subscription", () => {
    const refund = fc.record({ day: fc.integer({ min: 0, max: 400 }), cents: fc.integer({ min: 1, max: 20000 }) })
      .map((r) => tx(iso(new Date(Date.UTC(2025, 0, 1 + r.day))), "ACME TV", money(-r.cents)));
    fc.assert(fc.property(fc.array(refund, { maxLength: 40 }), (txns) => { expect(detectRecurring(txns).subscriptions).toHaveLength(0); }), { numRuns: 100 });
  });

  it("a fixed monthly charge on the same day of month is found as one monthly subscription", () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 12 }), fc.integer({ min: 1, max: 28 }), fc.integer({ min: 100, max: 99999 }), (months, dom, cents) => {
        const txns = Array.from({ length: months }, (_, i) => tx(iso(new Date(Date.UTC(2025, i, dom))), "ACME TV", money(cents)));
        const r = detectRecurring(txns);
        expect(r.subscriptions).toHaveLength(1);
        expect(r.subscriptions[0].cadence).toBe("monthly");
        expect(r.subscriptions[0].annualizedCost).toBe(new Decimal(money(cents)).mul(12).toFixed(2));
        expect(r.alerts).toHaveLength(0);
      }),
      { numRuns: 200 },
    );
  });

  it("a stable price followed by a clear increase raises exactly one alert", () => {
    fc.assert(
      fc.property(fc.integer({ min: 4, max: 10 }), fc.integer({ min: 1000, max: 5000 }), fc.integer({ min: 10, max: 45 }), (months, cents, bumpPct) => {
        const up = Math.round(cents * (1 + bumpPct / 100));
        fc.pre(up - cents >= 100); // at least 1.00 higher
        const txns = Array.from({ length: months }, (_, i) => tx(iso(new Date(Date.UTC(2025, i, 5))), "ACME TV", money(i === months - 1 ? up : cents)));
        const r = detectRecurring(txns);
        expect(r.alerts).toHaveLength(1);
        expect(r.alerts[0].previousAmount).toBe(money(cents));
        expect(r.alerts[0].latestAmount).toBe(money(up));
      }),
      { numRuns: 200 },
    );
  });
});

describe("normalizeMerchant properties", () => {
  it("is deterministic and never returns an empty key for non-blank input", () => {
    fc.assert(
      fc.property(fc.string({ minLength: 1, maxLength: 60 }).filter((s) => s.trim().length > 0), (s) => {
        const k = normalizeMerchant(s);
        expect(k.length).toBeGreaterThan(0);
        expect(normalizeMerchant(s)).toBe(k);
      }),
      { numRuns: 300 },
    );
  });

  it("ignores trailing reference numbers", () => {
    fc.assert(
      fc.property(fc.constantFrom("STREAMFLIX.COM", "PULSEFIT GYM", "CLOUDNOTES"), fc.integer({ min: 1000, max: 999999 }), (name, ref) => {
        expect(normalizeMerchant(`${name} ${ref}`)).toBe(normalizeMerchant(name));
      }),
      { numRuns: 100 },
    );
  });
});

describe("parseAmount properties", () => {
  it("round-trips any two-decimal amount with a dot or a decimal comma", () => {
    fc.assert(
      fc.property(fc.integer({ min: 0, max: 99_999_999 }), (cents) => {
        const dot = money(cents);
        expect(parseAmount(dot, ".")?.toFixed(2)).toBe(dot);
        expect(parseAmount(dot.replace(".", ","), ",")?.toFixed(2)).toBe(dot);
      }),
      { numRuns: 300 },
    );
  });
});
