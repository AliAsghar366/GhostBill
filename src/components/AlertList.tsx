"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { ArrowRight } from "lucide-react";
import { Badge, Button, Card, api, useToast } from "@/components/ui";
import { fmtDate, fmtMoney, fmtPct } from "@/lib/money";

export interface AlertRow { id: string; subscription_id: string; previous_amount: number; latest_amount: number; difference: number; percentage: number; previous_date: string; observed_at: string; status: "new" | "reviewed" | "dismissed"; name: string; currency: string }

export function AlertList({ alerts }: { alerts: AlertRow[] }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  async function setStatus(id: string, status: string) {
    setBusy(id + status);
    try { await api(`/api/alerts/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status }) }); toast("success", status === "dismissed" ? "Alert dismissed." : "Marked as reviewed."); router.refresh(); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Update failed"); }
    finally { setBusy(""); }
  }
  return (
    <ul className="space-y-3">
      {alerts.map((a) => (
        <li key={a.id}><Card className={a.status === "new" ? "border-warning/40" : ""}>
          <div className="flex flex-wrap items-start justify-between gap-2">
            <div><h2 className="font-semibold break-words">{a.name}</h2><p className="text-xs text-muted">Observed {fmtDate(a.observed_at)}</p></div>
            <Badge tone={a.status === "new" ? "warning" : "muted"}>{a.status === "new" ? "New — possible price increase" : a.status === "reviewed" ? "Reviewed" : "Dismissed"}</Badge>
          </div>
          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-4">
            <div><dt className="text-muted">Previous ({fmtDate(a.previous_date)})</dt><dd className="font-semibold">{fmtMoney(a.previous_amount, a.currency)}</dd></div>
            <div><dt className="text-muted">Latest ({fmtDate(a.observed_at)})</dt><dd className="font-semibold">{fmtMoney(a.latest_amount, a.currency)}</dd></div>
            <div><dt className="text-muted">Difference</dt><dd className="font-semibold text-warning">+{fmtMoney(a.difference, a.currency)}</dd></div>
            <div><dt className="text-muted">Change</dt><dd className="font-semibold text-warning">+{fmtPct(a.percentage)}</dd></div>
          </dl>
          <p className="mt-3 text-xs text-muted">Possible causes: a price change by the merchant, tax, currency conversion, usage-based billing, a plan change, or a billing error. We can&apos;t tell which from the statement alone.</p>
          <div className="mt-4 flex flex-wrap gap-2">
            <Link href={`/app/subscriptions/${a.subscription_id}`} className="inline-flex min-h-10 items-center gap-1 rounded-lg border border-line px-4 py-2 text-sm hover:border-accent">Open subscription <ArrowRight className="size-3.5" aria-hidden /></Link>
            {a.status === "new" && <Button variant="secondary" loading={busy === a.id + "reviewed"} onClick={() => setStatus(a.id, "reviewed")}>Mark reviewed</Button>}
            {a.status !== "dismissed" && <Button variant="ghost" loading={busy === a.id + "dismissed"} onClick={() => setStatus(a.id, "dismissed")}>Dismiss</Button>}
          </div>
        </Card></li>
      ))}
    </ul>
  );
}
