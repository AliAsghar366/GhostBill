export type Cadence = "weekly" | "monthly" | "quarterly" | "annual";
export type Confidence = "high" | "medium" | "low";
export type SubscriptionStatus = "active" | "needs_review" | "dismissed";
export type CancellationStatus =
  | "not_started"
  | "draft_ready"
  | "sent_by_user"
  | "cancellation_confirmed";
export type DraftType = "cancellation_email" | "refund_request" | "cancellation_steps";
export type AlertStatus = "new" | "reviewed" | "dismissed";

/** A normalized transaction. `amount` is a decimal string; positive = money out (a charge), negative = refund/credit. */
export interface NormalizedTransaction {
  date: string; // ISO yyyy-mm-dd
  rawDescription: string;
  amount: string;
  currency: string;
  row: number; // 1-based data row number in source file
}

export interface DetectedSubscription {
  merchantKey: string;
  displayName: string;
  currency: string;
  cadence: Cadence;
  estimatedAmount: string; // latest charge
  monthlyEquivalent: string;
  annualizedCost: string;
  confidence: Confidence;
  status: SubscriptionStatus;
  evidence: {
    observationCount: number;
    dates: string[];
    amounts: string[];
    medianIntervalDays: number;
    intervalConsistency: number; // 0..1 share of intervals inside the cadence window
    amountSpreadPct: number;
    reasons: string[];
  };
  transactionFingerprints: string[]; // fingerprint list (resolved to ids on persist)
}

export interface DetectedAlert {
  merchantKey: string;
  currency: string;
  previousAmount: string;
  latestAmount: string;
  difference: string;
  percentage: string;
  previousDate: string;
  observedAt: string;
}
