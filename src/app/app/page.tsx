import Link from "next/link";
import { AlertTriangle, ArrowRight, PiggyBank, Repeat, Wallet } from "lucide-react";
import { getAlerts, getContext, getSubscriptions } from "@/lib/server/queries";
import { totalsByCurrency } from "@/lib/summary";
import { fmtMoney, fmtPct } from "@/lib/money";
import { Card, EmptyState, ErrorPanel, PageHeader, ConfidenceBadge } from "@/components/ui";

export const metadata = { title: "Dashboard" };

export default async function Dashboard() {
  const { currency } = await getContext();
  const [{ subs, failed }, { alerts }] = await Promise.all([getSubscriptions(), getAlerts()]);
  if (failed) return <ErrorPanel message="We couldn't load your data. Please refresh to try again." />;
  if (!subs.length) {
    return (
      <>
        <PageHeader title="Welcome to GhostBill" subtitle="Upload a bank or card CSV to find recurring charges." />
        <EmptyState photo="statement-review" title="Nothing here yet" body="Upload a statement CSV — or try the built-in fictional sample — to see recurring spend, price alerts and cancellation drafts." action={<Link href="/app/upload" className="rounded-lg bg-accent px-5 py-2.5 text-sm font-semibold text-[#0b1020]">Scan my statement</Link>} />
      </>
    );
  }
  const totals = totalsByCurrency(subs, currency);
  const primary = totals[0];
  const others = totals.slice(1);
  const newAlerts = alerts.filter((a) => a.status === "new");
  const top = subs.filter((s) => s.status === "active" && s.cancellation_status !== "cancellation_confirmed").slice(0, 5);
  const review = subs.filter((s) => s.status === "needs_review");

  return (
    <>
      <PageHeader title="Dashboard" subtitle="Recurring charges found in your uploaded statements. Figures are estimates based on patterns." />
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <Card><Wallet className="size-5 text-accent" aria-hidden /><p className="mt-3 text-sm text-muted">Annualized recurring spend</p><p className="text-2xl font-semibold">{fmtMoney(primary.annual, primary.currency)}</p><p className="text-xs text-muted">{fmtMoney(primary.monthly, primary.currency)} / month</p></Card>
        <Card><Repeat className="size-5 text-accent" aria-hidden /><p className="mt-3 text-sm text-muted">Active subscriptions</p><p className="text-2xl font-semibold">{totals.reduce((n, t) => n + t.activeCount, 0)}</p><p className="text-xs text-muted">{review.length} need review</p></Card>
        <Card><AlertTriangle className="size-5 text-warning" aria-hidden /><p className="mt-3 text-sm text-muted">Possible price increases</p><p className="text-2xl font-semibold">{newAlerts.length}</p><p className="text-xs text-muted">awaiting your review</p></Card>
        <Card><PiggyBank className="size-5 text-positive" aria-hidden /><p className="mt-3 text-sm text-muted">Potential savings / year</p><p className="text-2xl font-semibold">{fmtMoney(primary.potential, primary.currency)}</p><p className="text-xs text-muted">Confirmed: {fmtMoney(primary.confirmed, primary.currency)}</p></Card>
      </div>
      {others.length > 0 && (
        <p className="mt-3 text-sm text-muted">Other currencies (not converted or added): {others.map((o) => `${fmtMoney(o.annual, o.currency)} / yr`).join(" · ")}</p>
      )}

      <div className="mt-8 grid gap-6 lg:grid-cols-2">
        <section aria-labelledby="top-h">
          <div className="mb-3 flex items-center justify-between"><h2 id="top-h" className="font-semibold">Biggest recurring charges</h2><Link href="/app/subscriptions" className="flex items-center gap-1 text-sm text-accent">View all <ArrowRight className="size-3.5" aria-hidden /></Link></div>
          <ul className="space-y-2">
            {top.map((s) => (
              <li key={s.id}><Link href={`/app/subscriptions/${s.id}`} className="flex items-center justify-between gap-3 rounded-xl border border-line bg-card p-4 hover:border-accent">
                <span className="min-w-0"><span className="block break-words font-medium">{s.display_name}</span><span className="mt-1 block"><ConfidenceBadge level={s.confidence} /></span></span>
                <span className="text-right"><span className="block font-semibold">{fmtMoney(s.annualized_cost, s.currency)}</span><span className="text-xs text-muted">per year</span></span>
              </Link></li>
            ))}
            {top.length === 0 && <li className="text-sm text-muted">No active subscriptions to show.</li>}
          </ul>
        </section>
        <section aria-labelledby="al-h">
          <div className="mb-3 flex items-center justify-between"><h2 id="al-h" className="font-semibold">Price alerts</h2><Link href="/app/alerts" className="flex items-center gap-1 text-sm text-accent">View all <ArrowRight className="size-3.5" aria-hidden /></Link></div>
          {newAlerts.length === 0 ? <p className="rounded-xl border border-dashed border-line p-4 text-sm text-muted">No new alerts. We only alert when a like-for-like charge from the same merchant goes up.</p> : (
            <ul className="space-y-2">
              {newAlerts.slice(0, 4).map((a) => (
                <li key={a.id}><Link href="/app/alerts" className="block rounded-xl border border-warning/40 bg-warning/5 p-4 hover:border-warning">
                  <p className="font-medium">{a.subscriptions?.display_name}</p>
                  <p className="text-sm text-muted">Possible price increase: {fmtMoney(a.previous_amount, a.subscriptions?.currency ?? "USD")} → {fmtMoney(a.latest_amount, a.subscriptions?.currency ?? "USD")} (+{fmtPct(a.percentage)})</p>
                </Link></li>
              ))}
            </ul>
          )}
          {review.length > 0 && <p className="mt-4 rounded-xl border border-line p-4 text-sm text-muted">{review.length} pattern(s) are low-confidence and excluded from the totals above. <Link className="text-accent underline" href="/app/subscriptions">Review them</Link>.</p>}
        </section>
      </div>
    </>
  );
}
