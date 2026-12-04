import Decimal from "decimal.js";

export interface SubRow {
  id: string;
  display_name: string;
  currency: string;
  cadence: string;
  estimated_amount: number | string;
  monthly_equivalent: number | string;
  annualized_cost: number | string;
  confidence: "high" | "medium" | "low";
  status: "active" | "needs_review" | "dismissed";
  cancellation_status: "not_started" | "draft_ready" | "sent_by_user" | "cancellation_confirmed";
  observation_count: number;
  first_seen: string;
  last_seen: string;
}

export interface CurrencyTotals {
  currency: string;
  /** Annualized cost of active (non-dismissed, non-review) subscriptions not yet confirmed cancelled. */
  annual: string;
  monthly: string;
  /** Potential savings = annualized cost of the above (nothing is "saved" until cancellation is confirmed). */
  potential: string;
  /** Confirmed savings only count subscriptions the user marked Cancellation Confirmed. */
  confirmed: string;
  activeCount: number;
  reviewCount: number;
}

/** Totals are always per currency — unlike currencies are never added together. */
export function totalsByCurrency(subs: SubRow[], preferred = "USD"): CurrencyTotals[] {
  const m = new Map<string, { annual: Decimal; monthly: Decimal; confirmed: Decimal; active: number; review: number }>();
  for (const s of subs) {
    if (s.status === "dismissed") continue;
    const e = m.get(s.currency) ?? { annual: new Decimal(0), monthly: new Decimal(0), confirmed: new Decimal(0), active: 0, review: 0 };
    if (s.cancellation_status === "cancellation_confirmed") e.confirmed = e.confirmed.plus(s.annualized_cost);
    else if (s.status === "needs_review") e.review++;
    else { e.annual = e.annual.plus(s.annualized_cost); e.monthly = e.monthly.plus(s.monthly_equivalent); e.active++; }
    m.set(s.currency, e);
  }
  return [...m.entries()]
    .map(([currency, e]) => ({ currency, annual: e.annual.toFixed(2), monthly: e.monthly.toFixed(2), potential: e.annual.toFixed(2), confirmed: e.confirmed.toFixed(2), activeCount: e.active, reviewCount: e.review }))
    .sort((a, b) => (a.currency === preferred ? -1 : b.currency === preferred ? 1 : a.currency.localeCompare(b.currency)));
}
