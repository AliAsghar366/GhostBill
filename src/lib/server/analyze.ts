import type { SupabaseClient } from "@supabase/supabase-js";
import { detectRecurring, fingerprint } from "@/lib/detection/detect";
import { normalizeMerchant } from "@/lib/detection/normalize";
import type { NormalizedTransaction } from "@/lib/types";
import { must } from "@/lib/api/http";

const BATCH = 500;
const chunk = <T,>(a: T[], n = BATCH) => Array.from({ length: Math.ceil(a.length / n) }, (_, i) => a.slice(i * n, i * n + n));

export interface AnalysisSummary {
  subscriptions: number;
  alerts: number;
  needsReview: number;
}

/** Inserts transactions idempotently (unique on user_id + fingerprint). Returns number newly inserted. */
export async function ingestTransactions(
  supabase: SupabaseClient,
  userId: string,
  statementId: string,
  txns: NormalizedTransaction[],
): Promise<number> {
  let inserted = 0;
  for (const part of chunk(txns)) {
    const rows = part.map((t) => ({
      statement_id: statementId,
      user_id: userId,
      raw_description: t.rawDescription,
      normalized_merchant: normalizeMerchant(t.rawDescription),
      amount: t.amount,
      currency: t.currency,
      transaction_date: t.date,
      fingerprint: fingerprint(t),
    }));
    const data = must(
      await supabase.from("transactions").upsert(rows, { onConflict: "user_id,fingerprint", ignoreDuplicates: true }).select("id"),
      "ingest",
    );
    inserted += data?.length ?? 0;
  }
  return inserted;
}

/**
 * Re-runs detection over ALL of the user's transactions and reconciles persisted results.
 * Idempotent: logical records are updated in place (keyed by merchant_key + currency), never duplicated.
 * User-owned fields (dismissed status, cancellation progress, alert review state) are preserved.
 */
export async function runAnalysis(supabase: SupabaseClient, userId: string): Promise<AnalysisSummary> {
  // 1. load all transactions
  const all: { id: string; fingerprint: string; raw_description: string; amount: string; currency: string; transaction_date: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const page = must(
      await supabase
        .from("transactions")
        .select("id,fingerprint,raw_description,amount,currency,transaction_date")
        .eq("user_id", userId)
        .order("transaction_date")
        .range(from, from + 999),
      "load transactions",
    );
    all.push(...page);
    if (page.length < 1000) break;
  }
  const idByFp = new Map(all.map((t) => [t.fingerprint, t.id]));
  const normalized: NormalizedTransaction[] = all.map((t) => ({
    date: t.transaction_date,
    rawDescription: t.raw_description,
    amount: Number(t.amount).toFixed(2),
    currency: t.currency,
    row: 0,
  }));
  const { subscriptions, alerts } = detectRecurring(normalized);

  // 2. reconcile subscriptions
  const existing = must(
    await supabase.from("subscriptions").select("id,merchant_key,currency,status").eq("user_id", userId),
    "load subscriptions",
  );
  const exKey = (k: string, c: string) => `${k}::${c}`;
  const existingMap = new Map(existing.map((s) => [exKey(s.merchant_key, s.currency), s]));
  const keep = new Set<string>();
  const idBySub = new Map<string, string>();

  for (const s of subscriptions) {
    const k = exKey(s.merchantKey, s.currency);
    keep.add(k);
    const fields = {
      display_name: s.displayName,
      cadence: s.cadence,
      estimated_amount: s.estimatedAmount,
      monthly_equivalent: s.monthlyEquivalent,
      annualized_cost: s.annualizedCost,
      confidence: s.confidence,
      observation_count: s.evidence.observationCount,
      first_seen: s.evidence.dates[0],
      last_seen: s.evidence.dates[s.evidence.dates.length - 1],
      evidence: s.evidence,
    };
    const prev = existingMap.get(k);
    if (prev) {
      must(
        await supabase
          .from("subscriptions")
          .update({ ...fields, status: prev.status === "dismissed" ? "dismissed" : s.status })
          .eq("id", prev.id)
          .eq("user_id", userId),
        "update subscription",
      );
      idBySub.set(k, prev.id);
    } else {
      const row = must(
        await supabase
          .from("subscriptions")
          .insert({ user_id: userId, merchant_key: s.merchantKey, currency: s.currency, status: s.status, ...fields })
          .select("id")
          .single(),
        "insert subscription",
      );
      idBySub.set(k, row.id);
    }
  }

  // remove subscriptions that are no longer supported by the data
  const stale = existing.filter((s) => !keep.has(exKey(s.merchant_key, s.currency))).map((s) => s.id);
  for (const part of chunk(stale, 100)) {
    must(await supabase.from("subscriptions").delete().in("id", part).eq("user_id", userId), "delete stale");
  }

  // 3. evidence links: replace for current subscriptions
  const subIds = [...idBySub.values()];
  for (const part of chunk(subIds, 100)) {
    must(await supabase.from("subscription_transactions").delete().in("subscription_id", part), "clear links");
  }
  const links: { subscription_id: string; transaction_id: string; match_reason: string }[] = [];
  for (const s of subscriptions) {
    const sid = idBySub.get(exKey(s.merchantKey, s.currency))!;
    for (const fp of s.transactionFingerprints) {
      const tid = idByFp.get(fp);
      if (tid) links.push({ subscription_id: sid, transaction_id: tid, match_reason: `${s.cadence} pattern` });
    }
  }
  for (const part of chunk(links)) {
    must(await supabase.from("subscription_transactions").insert(part), "insert links");
  }

  // 4. alerts: insert new ones (keep review state of existing), remove ones no longer valid
  const wanted = new Set<string>();
  for (const a of alerts) {
    const sid = idBySub.get(exKey(a.merchantKey, a.currency))!;
    wanted.add(`${sid}|${a.observedAt}|${a.latestAmount}`);
    must(
      await supabase.from("price_alerts").upsert(
        {
          user_id: userId,
          subscription_id: sid,
          previous_amount: a.previousAmount,
          latest_amount: a.latestAmount,
          difference: a.difference,
          percentage: a.percentage,
          previous_date: a.previousDate,
          observed_at: a.observedAt,
        },
        { onConflict: "subscription_id,observed_at,latest_amount", ignoreDuplicates: true },
      ),
      "upsert alert",
    );
  }
  const currentAlerts = must(
    await supabase.from("price_alerts").select("id,subscription_id,observed_at,latest_amount").eq("user_id", userId),
    "load alerts",
  );
  const staleAlerts = currentAlerts
    .filter((a) => !wanted.has(`${a.subscription_id}|${a.observed_at}|${Number(a.latest_amount).toFixed(2)}`))
    .map((a) => a.id);
  for (const part of chunk(staleAlerts, 100)) {
    must(await supabase.from("price_alerts").delete().in("id", part).eq("user_id", userId), "delete stale alerts");
  }

  return {
    subscriptions: subscriptions.length,
    alerts: alerts.length,
    needsReview: subscriptions.filter((s) => s.status === "needs_review").length,
  };
}
