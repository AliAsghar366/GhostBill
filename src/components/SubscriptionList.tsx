"use client";
import Link from "next/link";
import { useMemo, useState } from "react";
import { Search } from "lucide-react";
import type { SubRow } from "@/lib/summary";
import { fmtMoney } from "@/lib/money";
import { fmtDate } from "@/lib/money";
import { Badge, ConfidenceBadge, EmptyState, inputCls } from "@/components/ui";

const CAD: Record<string, string> = { weekly: "Weekly", monthly: "Monthly", quarterly: "Quarterly", annual: "Annual" };
export const CANCEL_LABEL: Record<string, string> = { not_started: "Not started", draft_ready: "Draft ready", sent_by_user: "Sent by you", cancellation_confirmed: "Cancellation confirmed" };

export function SubscriptionList({ subs }: { subs: SubRow[] }) {
  const [q, setQ] = useState("");
  const [conf, setConf] = useState("all");
  const [cad, setCad] = useState("all");
  const [show, setShow] = useState("open");
  const [sort, setSort] = useState("annual");

  const list = useMemo(() => {
    let l = subs.filter((s) => s.display_name.toLowerCase().includes(q.trim().toLowerCase()));
    if (conf !== "all") l = l.filter((s) => s.confidence === conf);
    if (cad !== "all") l = l.filter((s) => s.cadence === cad);
    if (show === "open") l = l.filter((s) => s.status !== "dismissed");
    else if (show === "dismissed") l = l.filter((s) => s.status === "dismissed");
    return [...l].sort((a, b) => sort === "name" ? a.display_name.localeCompare(b.display_name) : sort === "recent" ? b.last_seen.localeCompare(a.last_seen) : Number(b.annualized_cost) - Number(a.annualized_cost));
  }, [subs, q, conf, cad, show, sort]);

  if (!subs.length) return <EmptyState photo="phone-payment" title="No subscriptions detected yet" body="Upload a statement and GhostBill will look for repeating charges." action={<Link href="/app/upload" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#0b1020]">Upload a statement</Link>} />;

  const sel = (label: string, v: string, set: (v: string) => void, opts: [string, string][]) => (
    <label className="text-xs text-muted">{label}
      <select value={v} onChange={(e) => set(e.target.value)} className={inputCls + " mt-1"}>{opts.map(([val, t]) => <option key={val} value={val}>{t}</option>)}</select>
    </label>
  );
  return (
    <div>
      <div className="mb-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
        <label className="relative text-xs text-muted sm:col-span-2 lg:col-span-1">Search
          <Search className="pointer-events-none absolute bottom-2.5 left-3 size-4" aria-hidden />
          <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Merchant name" className={inputCls + " mt-1 pl-9"} />
        </label>
        {sel("Confidence", conf, setConf, [["all", "All"], ["high", "High"], ["medium", "Medium"], ["low", "Needs review"]])}
        {sel("Cadence", cad, setCad, [["all", "All"], ["weekly", "Weekly"], ["monthly", "Monthly"], ["quarterly", "Quarterly"], ["annual", "Annual"]])}
        {sel("Show", show, setShow, [["open", "Active & review"], ["dismissed", "Dismissed"], ["all", "Everything"]])}
        {sel("Sort by", sort, setSort, [["annual", "Annual cost"], ["name", "Name"], ["recent", "Latest charge"]])}
      </div>
      <p className="mb-2 text-sm text-muted" aria-live="polite">{list.length} of {subs.length} shown</p>
      {list.length === 0 ? <EmptyState title="No matches" body="Try clearing a filter." /> : (
        <ul className="space-y-2">
          {list.map((s) => (
            <li key={s.id}>
              <Link href={`/app/subscriptions/${s.id}`} className="grid gap-2 rounded-xl border border-line bg-card p-4 hover:border-accent sm:grid-cols-[1fr_auto] sm:items-center">
                <div className="min-w-0">
                  <p className="break-words font-medium">{s.display_name}</p>
                  <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-muted">
                    {CAD[s.cadence]} · {s.observation_count} charges · last {fmtDate(s.last_seen)}
                    <ConfidenceBadge level={s.confidence} />
                    {s.status === "dismissed" && <Badge>Dismissed</Badge>}
                    {s.cancellation_status !== "not_started" && <Badge tone={s.cancellation_status === "cancellation_confirmed" ? "positive" : "accent"}>{CANCEL_LABEL[s.cancellation_status]}</Badge>}
                  </p>
                </div>
                <div className="sm:text-right">
                  <p className="font-semibold">{fmtMoney(s.estimated_amount, s.currency)}<span className="text-xs font-normal text-muted"> / {s.cadence === "annual" ? "yr" : s.cadence === "quarterly" ? "qtr" : s.cadence === "weekly" ? "wk" : "mo"}</span></p>
                  <p className="text-xs text-muted">{fmtMoney(s.annualized_cost, s.currency)} per year</p>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
