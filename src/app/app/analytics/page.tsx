import { getContext, getSubscriptions } from "@/lib/server/queries";
import { totalsByCurrency } from "@/lib/summary";
import { fmtMoney } from "@/lib/money";
import { Card, EmptyState, PageHeader } from "@/components/ui";
import { Photo } from "@/components/Photo";
import Link from "next/link";

export const metadata = { title: "Savings" };

export default async function Page() {
  const { supabase, currency } = await getContext();
  const { subs } = await getSubscriptions();
  const totals = totalsByCurrency(subs, currency);
  const confirmed = subs.filter((s) => s.cancellation_status === "cancellation_confirmed");

  // Monthly recurring spend = linked evidence transactions grouped by month (preferred currency).
  const { data: links } = await supabase.from("subscription_transactions").select("transaction_id");
  const ids = (links ?? []).map((l) => l.transaction_id);
  const months = new Map<string, number>();
  for (let i = 0; i < ids.length; i += 200) {
    const { data } = await supabase.from("transactions").select("amount,transaction_date").in("id", ids.slice(i, i + 200)).eq("currency", currency);
    for (const t of data ?? []) { const m = (t.transaction_date as string).slice(0, 7); months.set(m, (months.get(m) ?? 0) + Number(t.amount)); }
  }
  const series = [...months.entries()].sort(([a], [b]) => a.localeCompare(b)).slice(-12);
  const max = Math.max(1, ...series.map(([, v]) => v));
  const p = totals[0];

  if (!subs.length) return (<><PageHeader title="Savings" /><EmptyState photo="savings-growth" title="No data yet" body="Upload a statement to see recurring spend and potential savings." action={<Link href="/app/upload" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#151d29]">Upload a statement</Link>} /></>);

  return (
    <>
      <PageHeader title="Savings" subtitle="Potential savings are estimates. Only cancellations you confirm count as savings." />
      <Photo name="savings-growth" className="mb-5 h-32 sm:h-40" sizes="(min-width: 1024px) 70vw, 100vw"><p className="text-sm font-medium">Only confirmed cancellations count as savings.</p></Photo>
      <div className="grid gap-4 sm:grid-cols-2">
        <Card><p className="text-sm text-muted">Potential savings / year ({p.currency})</p><p className="text-3xl font-semibold">{fmtMoney(p.potential, p.currency)}</p><p className="mt-1 text-xs text-muted">If every active detected subscription were cancelled. Not a promise.</p></Card>
        <Card><p className="text-sm text-muted">Confirmed savings / year ({p.currency})</p><p className="text-3xl font-semibold text-positive">{fmtMoney(p.confirmed, p.currency)}</p><p className="mt-1 text-xs text-muted">{confirmed.length} cancellation(s) you confirmed.</p></Card>
      </div>
      {totals.length > 1 && <p className="mt-3 text-sm text-muted">Other currencies (kept separate): {totals.slice(1).map((t) => `${t.currency}: potential ${fmtMoney(t.potential, t.currency)}, confirmed ${fmtMoney(t.confirmed, t.currency)}`).join(" · ")}</p>}

      <Card className="mt-6">
        <h2 className="mb-1 font-semibold">Recurring charges by month ({currency})</h2>
        {series.length === 0 ? <p className="text-sm text-muted">No recurring charges in {currency}.</p> : (
          <>
            <div className="mt-4 flex h-40 items-end gap-2" role="img" aria-label={`Bar chart of monthly recurring charges in ${currency}. Table below has the same data.`}>
              {series.map(([m, v]) => <div key={m} className="flex h-full flex-1 flex-col items-center justify-end gap-1"><div className="w-full rounded-t bg-accent" style={{ height: `${Math.max(4, (v / max) * 100)}%` }} title={`${m}: ${fmtMoney(v, currency)}`} /><span className="text-[10px] text-muted">{m.slice(2)}</span></div>)}
            </div>
            <table className="mt-4 w-full text-sm"><caption className="sr-only">Monthly recurring charges</caption><thead><tr className="text-left text-muted"><th scope="col" className="py-1 font-medium">Month</th><th scope="col" className="py-1 text-right font-medium">Recurring charges</th></tr></thead>
              <tbody>{series.map(([m, v]) => <tr key={m} className="border-t border-line/50"><td className="py-1">{m}</td><td className="py-1 text-right">{fmtMoney(v, currency)}</td></tr>)}</tbody></table>
          </>
        )}
      </Card>

      <Card className="mt-6">
        <h2 className="mb-2 font-semibold">Confirmed cancellations</h2>
        {confirmed.length === 0 ? <p className="text-sm text-muted">None yet. Use the cancellation assistant, then confirm once the merchant has cancelled.</p> :
          <ul className="divide-y divide-line text-sm">{confirmed.map((s) => <li key={s.id} className="flex justify-between py-2"><span>{s.display_name}</span><span className="text-positive">{fmtMoney(s.annualized_cost, s.currency)} / yr</span></li>)}</ul>}
      </Card>

      <Card className="mt-6 text-sm text-muted">
        <h2 className="mb-2 font-semibold text-ink">Methodology</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Monthly equivalent: weekly × 52 ÷ 12, monthly × 1, quarterly ÷ 3, annual ÷ 12. Annualized = monthly equivalent × 12, from the latest charge.</li>
          <li>Totals exclude dismissed and low-confidence (Needs Review) patterns, and are never added across currencies.</li>
          <li>Potential savings = annualized cost of active, not-yet-cancelled subscriptions. Confirmed savings = only those you marked Cancellation Confirmed.</li>
        </ul>
      </Card>
    </>
  );
}
