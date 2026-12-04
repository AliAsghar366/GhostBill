import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getContext } from "@/lib/server/queries";
import { UUID_RE } from "@/lib/api/http";
import { fmtDate, fmtMoney, fmtPct } from "@/lib/money";
import { Badge, Card, ConfidenceBadge, PageHeader } from "@/components/ui";
import { SubscriptionActions } from "@/components/SubscriptionActions";
import { PriceHistoryChart } from "@/components/PriceHistoryChart";
import { CANCEL_LABEL } from "@/components/SubscriptionList";

export const metadata = { title: "Subscription" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await getContext();
  const { data: sub } = await supabase.from("subscriptions").select("*").eq("id", id).maybeSingle();
  if (!sub) notFound();
  const { data: links } = await supabase.from("subscription_transactions").select("transaction_id").eq("subscription_id", id);
  const ids = (links ?? []).map((l) => l.transaction_id);
  const { data: txns } = ids.length ? await supabase.from("transactions").select("id,raw_description,amount,transaction_date").in("id", ids).order("transaction_date", { ascending: false }) : { data: [] };
  const { data: alerts } = await supabase.from("price_alerts").select("*").eq("subscription_id", id).order("observed_at", { ascending: false });
  const ev = sub.evidence as { reasons?: string[]; intervalConsistency?: number; medianIntervalDays?: number };
  const points = [...(txns ?? [])].reverse().map((t) => ({ date: t.transaction_date as string, amount: Number(t.amount) }));
  return (
    <>
      <Link href="/app/subscriptions" className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />All subscriptions</Link>
      <PageHeader title={sub.display_name} subtitle={`${sub.cadence[0].toUpperCase() + sub.cadence.slice(1)} · first seen ${fmtDate(sub.first_seen)} · last charge ${fmtDate(sub.last_seen)}`}
        actions={<div className="flex flex-wrap gap-2"><ConfidenceBadge level={sub.confidence} />{sub.status === "dismissed" && <Badge>Dismissed</Badge>}<Badge tone={sub.cancellation_status === "cancellation_confirmed" ? "positive" : "accent"}>{CANCEL_LABEL[sub.cancellation_status]}</Badge></div>} />
      <div className="grid gap-4 sm:grid-cols-3">
        <Card><p className="text-sm text-muted">Latest charge</p><p className="text-2xl font-semibold">{fmtMoney(sub.estimated_amount, sub.currency)}</p></Card>
        <Card><p className="text-sm text-muted">Monthly equivalent</p><p className="text-2xl font-semibold">{fmtMoney(sub.monthly_equivalent, sub.currency)}</p></Card>
        <Card><p className="text-sm text-muted">Annualized cost</p><p className="text-2xl font-semibold">{fmtMoney(sub.annualized_cost, sub.currency)}</p></Card>
      </div>
      <div className="mt-5"><SubscriptionActions id={id} status={sub.status} cancellation={sub.cancellation_status} /></div>

      {(alerts ?? []).filter((a) => a.status !== "dismissed").map((a) => (
        <div key={a.id} className="mt-5 rounded-xl border border-warning/40 bg-warning/5 p-4 text-sm"><strong>Possible price increase:</strong> {fmtMoney(a.previous_amount, sub.currency)} on {fmtDate(a.previous_date)} → {fmtMoney(a.latest_amount, sub.currency)} on {fmtDate(a.observed_at)} (+{fmtMoney(a.difference, sub.currency)}, +{fmtPct(a.percentage)}). Tax, currency, usage or a plan change can also explain this.</div>
      ))}

      <div className="mt-6 grid gap-6 lg:grid-cols-2">
        <Card><h2 className="mb-3 font-semibold">Price trend</h2><PriceHistoryChart points={points} currency={sub.currency} /></Card>
        <Card>
          <h2 className="mb-3 font-semibold">Why we think this recurs</h2>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted">{(ev.reasons ?? []).map((r) => <li key={r}>{r}</li>)}</ul>
          <p className="mt-3 text-xs text-muted">This is a pattern in your data, not a confirmed subscription record.</p>
        </Card>
      </div>

      <Card className="mt-6">
        <h2 className="mb-3 font-semibold">Evidence: matched charges ({txns?.length ?? 0})</h2>
        <div className="overflow-x-auto"><table className="w-full min-w-[420px] text-left text-sm"><caption className="sr-only">Charges matched to this subscription</caption>
          <thead><tr className="border-b border-line text-muted"><th scope="col" className="py-2 font-medium">Date</th><th scope="col" className="py-2 font-medium">Statement description</th><th scope="col" className="py-2 text-right font-medium">Amount</th></tr></thead>
          <tbody>{(txns ?? []).map((t) => <tr key={t.id} className="border-b border-line/50"><td className="py-2 whitespace-nowrap">{fmtDate(t.transaction_date)}</td><td className="py-2 break-words">{t.raw_description}</td><td className="py-2 text-right">{fmtMoney(t.amount, sub.currency)}</td></tr>)}</tbody></table></div>
      </Card>
    </>
  );
}
