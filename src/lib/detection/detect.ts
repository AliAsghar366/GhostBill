import Decimal from "decimal.js";
import type {
  Cadence,
  Confidence,
  DetectedAlert,
  DetectedSubscription,
  NormalizedTransaction,
} from "@/lib/types";
import { displayName, normalizeMerchant } from "./normalize";

export interface DetectionConfig {
  /** Share of consecutive intervals that must fall in the cadence window. */
  minIntervalConsistency: number;
  /** Charges within this fractional spread of the median count as "same amount". */
  fixedAmountTolerance: number;
  /** Above this max/min-1 spread the merchant is treated as variable spend, not a subscription. */
  maxAmountSpread: number;
  /** Minimum relative increase to raise a possible price increase alert. */
  priceChangeThreshold: number;
  /** Minimum absolute increase (in currency units). */
  priceChangeMinAbs: number;
}

export const DEFAULT_CONFIG: DetectionConfig = {
  minIntervalConsistency: 0.75,
  fixedAmountTolerance: 0.02,
  maxAmountSpread: 0.5,
  priceChangeThreshold: 0.03,
  priceChangeMinAbs: 0.5,
};

interface CadenceDef {
  cadence: Cadence;
  min: number;
  max: number;
  /** Observations needed for high confidence / for any detection. */
  highObs: number;
  minObs: number;
  toMonthly: (amt: Decimal) => Decimal;
}

const CADENCES: CadenceDef[] = [
  { cadence: "weekly", min: 6, max: 8, highObs: 6, minObs: 4, toMonthly: (a) => a.mul(52).div(12) },
  { cadence: "monthly", min: 27, max: 34, highObs: 4, minObs: 3, toMonthly: (a) => a },
  { cadence: "quarterly", min: 84, max: 98, highObs: 3, minObs: 2, toMonthly: (a) => a.div(3) },
  { cadence: "annual", min: 350, max: 380, highObs: 3, minObs: 2, toMonthly: (a) => a.div(12) },
];

const dayNumber = (iso: string) => {
  const [y, m, d] = iso.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86_400_000);
};

function median(nums: number[]): number {
  const s = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export function fingerprint(t: NormalizedTransaction): string {
  return `${t.date}|${t.amount}|${t.currency}|${t.rawDescription.toLowerCase().replace(/\s+/g, " ")}`;
}

export interface DetectionResult {
  subscriptions: DetectedSubscription[];
  alerts: DetectedAlert[];
}

/**
 * Deterministic recurring-charge detection. Pure function: same input -> same output.
 * Only charges (amount > 0) are considered. Currencies are never mixed.
 */
export function detectRecurring(
  transactions: NormalizedTransaction[],
  config: DetectionConfig = DEFAULT_CONFIG,
): DetectionResult {
  const groups = new Map<string, { key: string; currency: string; txns: NormalizedTransaction[] }>();
  for (const t of transactions) {
    if (new Decimal(t.amount).lte(0)) continue;
    const key = normalizeMerchant(t.rawDescription);
    const gk = `${key}::${t.currency}`;
    const g = groups.get(gk) ?? { key, currency: t.currency, txns: [] };
    g.txns.push(t);
    groups.set(gk, g);
  }

  const subscriptions: DetectedSubscription[] = [];
  const alerts: DetectedAlert[] = [];

  for (const g of groups.values()) {
    const txns = [...g.txns].sort((a, b) => a.date.localeCompare(b.date) || a.amount.localeCompare(b.amount));
    // One observation per calendar day: same-day repeats are not separate billing periods.
    const byDay: NormalizedTransaction[] = [];
    for (const t of txns) {
      if (byDay.length && byDay[byDay.length - 1].date === t.date) continue;
      byDay.push(t);
    }
    if (byDay.length < 2) continue;

    const days = byDay.map((t) => dayNumber(t.date));
    const intervals = days.slice(1).map((d, i) => d - days[i]);
    const med = median(intervals);

    const def = CADENCES.find((c) => med >= c.min && med <= c.max);
    if (!def) continue;
    const inWindow = intervals.filter((i) => i >= def.min && i <= def.max).length;
    const consistency = inWindow / intervals.length;
    if (consistency < config.minIntervalConsistency) continue;
    if (byDay.length < def.minObs) continue;

    const amounts = byDay.map((t) => new Decimal(t.amount));
    const medAmt = Decimal.max(...amounts).eq(Decimal.min(...amounts))
      ? amounts[0]
      : new Decimal(median(amounts.map((a) => a.toNumber())));
    const min = Decimal.min(...amounts);
    const max = Decimal.max(...amounts);
    const spread = max.div(min).minus(1).toNumber();
    if (spread > config.maxAmountSpread) continue; // variable spend, e.g. groceries

    const withinTol = amounts.filter(
      (a) => a.minus(medAmt).abs().div(medAmt).lte(config.fixedAmountTolerance),
    ).length;
    const fixedShare = withinTol / amounts.length;

    const latest = amounts[amounts.length - 1];
    const reasons: string[] = [
      `${byDay.length} charges roughly every ${Math.round(med)} days (${def.cadence}).`,
      `${Math.round(consistency * 100)}% of gaps between charges match a ${def.cadence} schedule.`,
    ];

    // Possible price increase: stable previous level followed by a higher latest charge.
    let alert: DetectedAlert | null = null;
    if (byDay.length >= 3 && def.minObs <= byDay.length) {
      const prev = amounts[amounts.length - 2];
      const before = amounts.slice(0, -1);
      const prevStable = before.every(
        (a) => a.minus(prev).abs().div(prev).lte(config.fixedAmountTolerance) || a.eq(prev),
      );
      const diff = latest.minus(prev);
      if (
        prevStable &&
        diff.gt(0) &&
        diff.div(prev).gte(config.priceChangeThreshold) &&
        diff.gte(config.priceChangeMinAbs)
      ) {
        alert = {
          merchantKey: g.key,
          currency: g.currency,
          previousAmount: prev.toFixed(2),
          latestAmount: latest.toFixed(2),
          difference: diff.toFixed(2),
          percentage: diff.div(prev).mul(100).toFixed(2),
          previousDate: byDay[byDay.length - 2].date,
          observedAt: byDay[byDay.length - 1].date,
        };
        reasons.push("The latest charge is higher than the previous consistent amount.");
      }
    }

    // Confidence is derived from evidence, with the rules spelled out.
    let confidence: Confidence;
    if (byDay.length >= def.highObs && consistency >= 0.9 && (fixedShare >= 0.9 || alert)) confidence = "high";
    else if (byDay.length >= 3 && consistency >= 0.75 && spread <= 0.2) confidence = "medium";
    else confidence = "low";
    if (confidence === "low") reasons.push("Limited or irregular evidence — please review before relying on it.");
    if (spread > config.fixedAmountTolerance && !alert) reasons.push("Amounts vary between charges.");

    const monthly = def.toMonthly(latest);
    subscriptions.push({
      merchantKey: g.key,
      displayName: displayName(g.key),
      currency: g.currency,
      cadence: def.cadence,
      estimatedAmount: latest.toFixed(2),
      monthlyEquivalent: monthly.toFixed(4),
      annualizedCost: monthly.mul(12).toFixed(2),
      confidence,
      status: confidence === "low" ? "needs_review" : "active",
      evidence: {
        observationCount: byDay.length,
        dates: byDay.map((t) => t.date),
        amounts: amounts.map((a) => a.toFixed(2)),
        medianIntervalDays: med,
        intervalConsistency: Number(consistency.toFixed(3)),
        amountSpreadPct: Number((spread * 100).toFixed(2)),
        reasons,
      },
      transactionFingerprints: byDay.map(fingerprint),
    });
    if (alert) alerts.push(alert);
  }

  subscriptions.sort((a, b) => new Decimal(b.annualizedCost).comparedTo(a.annualizedCost));
  return { subscriptions, alerts };
}
