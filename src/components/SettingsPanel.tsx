"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, Card, ConfirmDialog, Field, api, inputCls, useToast } from "@/components/ui";
import { fmtDate } from "@/lib/money";

const CURRENCIES = ["USD", "EUR", "GBP", "CAD", "AUD", "JPY", "CHF", "INR", "SEK", "NOK", "DKK", "NZD", "SGD", "AED", "PKR"];
interface St { id: string; filename: string; status: string; row_count: number; imported_count: number; created_at: string }

export function SettingsPanel({ email, displayName, currency, statements }: { email: string; displayName: string; currency: string; statements: St[] }) {
  const router = useRouter();
  const toast = useToast();
  const [name, setName] = useState(displayName);
  const [cur, setCur] = useState(currency);
  const [saving, setSaving] = useState(false);
  const [del, setDel] = useState<St | null>(null);
  const [delAll, setDelAll] = useState(false);
  const [busy, setBusy] = useState(false);

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault(); setSaving(true);
    try { await api("/api/profile", { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ display_name: name, preferred_currency: cur }) }); toast("success", "Profile saved."); router.refresh(); }
    catch (err) { toast("error", err instanceof Error ? err.message : "Couldn't save."); }
    finally { setSaving(false); }
  }
  async function remove(url: string, msg: string) {
    setBusy(true);
    try { await api(url, { method: "DELETE" }); toast("success", msg); setDel(null); setDelAll(false); router.refresh(); }
    catch (err) { toast("error", err instanceof Error ? err.message : "Couldn't delete."); }
    finally { setBusy(false); }
  }

  return (
    <div className="space-y-6">
      <Card>
        <h2 className="mb-4 font-semibold">Profile</h2>
        <form onSubmit={saveProfile} className="grid gap-4 sm:grid-cols-2">
          <Field label="Email" htmlFor="s-email"><input id="s-email" className={inputCls} value={email} readOnly /></Field>
          <Field label="Display name" htmlFor="s-name"><input id="s-name" className={inputCls} value={name} maxLength={100} onChange={(e) => setName(e.target.value)} /></Field>
          <Field label="Preferred currency" htmlFor="s-cur" hint="Used for dashboard headline totals. Other currencies are shown separately, never converted.">
            <select id="s-cur" className={inputCls} value={cur} onChange={(e) => setCur(e.target.value)}>{[...new Set([currency, ...CURRENCIES])].map((c) => <option key={c}>{c}</option>)}</select>
          </Field>
          <div className="flex items-end"><Button type="submit" loading={saving}>Save profile</Button></div>
        </form>
      </Card>

      <Card>
        <h2 className="mb-3 font-semibold">Statement history</h2>
        {statements.length === 0 ? <p className="text-sm text-muted">No statements uploaded.</p> : (
          <ul className="divide-y divide-line">
            {statements.map((s) => (
              <li key={s.id} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm">
                <div className="min-w-0"><p className="break-all font-medium">{s.filename}</p><p className="text-xs text-muted">{fmtDate(s.created_at.slice(0, 10))} · {s.row_count} rows · {s.status === "analyzed" ? `${s.imported_count} imported` : s.status}</p></div>
                <Button variant="danger" onClick={() => setDel(s)}>Delete</Button>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card className="text-sm text-muted">
        <h2 className="mb-2 font-semibold text-ink">Privacy and data</h2>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your CSV is parsed on the server. The raw file text is deleted when analysis finishes; parsed transactions (date, description, amount, currency) stay in your private account until you delete them.</li>
          <li>Every table is protected by row-level security: only your signed-in account can read or change your rows.</li>
          <li>Recurring detection is rule-based and runs on our server. Your data is not sent to an AI provider.</li>
          <li>Deleting a statement removes its transactions and re-derives subscriptions and alerts from what remains. Deleting all data removes every statement, subscription, alert and draft.</li>
        </ul>
        <div className="mt-4"><Button variant="danger" onClick={() => setDelAll(true)}>Delete all my data</Button></div>
      </Card>

      <ConfirmDialog open={!!del} title="Delete this statement?" body={`This permanently deletes "${del?.filename}" and its transactions. Subscriptions and alerts will be recalculated from your remaining data.`} confirmLabel="Delete statement" loading={busy} onConfirm={() => del && remove(`/api/statements/${del.id}`, "Statement deleted.")} onCancel={() => setDel(null)} />
      <ConfirmDialog open={delAll} title="Delete all your data?" body="This permanently deletes every statement, transaction, subscription, price alert and draft. Your account itself is kept. This cannot be undone." confirmLabel="Delete everything" loading={busy} onConfirm={() => remove("/api/account/data", "All data deleted.")} onCancel={() => setDelAll(false)} />
    </div>
  );
}
