"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, Circle, Copy, Info, RefreshCw } from "lucide-react";
import { Button, Card, ConfirmDialog, Field, api, cx, inputCls, useToast } from "@/components/ui";

type DType = "cancellation_email" | "refund_request" | "cancellation_steps";
interface Draft { id: string; draft_type: DType; subject: string; body: string; provenance: string; status: "draft_ready" | "sent_by_user"; updated_at: string }
const TYPES: { v: DType; label: string; hint: string }[] = [
  { v: "cancellation_email", label: "Cancellation email", hint: "A message asking the merchant to cancel." },
  { v: "refund_request", label: "Refund request", hint: "Ask about refunding a specific charge." },
  { v: "cancellation_steps", label: "Cancellation steps", hint: "General steps — no merchant-specific claims." },
];
const STEPS = [["not_started", "Not started"], ["draft_ready", "Draft ready"], ["sent_by_user", "Sent by you"], ["cancellation_confirmed", "Cancellation confirmed"]] as const;

export function CancellationAssistant({ subscriptionId, merchant, status, drafts: initial }: { subscriptionId: string; merchant: string; status: string; drafts: Draft[] }) {
  const router = useRouter();
  const toast = useToast();
  const [drafts, setDrafts] = useState<Draft[]>(initial);
  const [type, setType] = useState<DType>(initial[0]?.draft_type ?? "cancellation_email");
  const current = drafts.find((d) => d.draft_type === type);
  const [subject, setSubject] = useState(current?.subject ?? "");
  const [body, setBody] = useState(current?.body ?? "");
  const [busy, setBusy] = useState("");
  const [confirm, setConfirm] = useState(false);
  const [error, setError] = useState("");
  const dirty = !!current && (subject !== current.subject || body !== current.body);

  function pick(t: DType) {
    setType(t);
    const d = drafts.find((x) => x.draft_type === t);
    setSubject(d?.subject ?? ""); setBody(d?.body ?? ""); setError("");
  }
  async function generate() {
    setBusy("gen"); setError("");
    try {
      const { draft } = await api<{ draft: Draft }>("/api/drafts", { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subscription_id: subscriptionId, draft_type: type }) });
      setDrafts((l) => [...l.filter((d) => d.draft_type !== type), draft]);
      setSubject(draft.subject); setBody(draft.body);
      toast("success", current ? "Draft regenerated." : "Draft generated. It has not been sent.");
      router.refresh();
    } catch (e) { setError(e instanceof Error ? e.message : "Couldn't generate the draft."); }
    finally { setBusy(""); }
  }
  async function save() {
    if (!current) return;
    setBusy("save");
    try {
      const { draft } = await api<{ draft: Draft }>(`/api/drafts/${current.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ subject, body }) });
      setDrafts((l) => l.map((d) => (d.id === draft.id ? draft : d)));
      toast("success", "Edits saved.");
    } catch (e) { toast("error", e instanceof Error ? e.message : "Couldn't save."); }
    finally { setBusy(""); }
  }
  async function copy() {
    const text = type === "cancellation_steps" ? body : `Subject: ${subject}\n\n${body}`;
    try { await navigator.clipboard.writeText(text); toast("success", "Copied to clipboard."); }
    catch { toast("error", "Couldn't access the clipboard. Select the text and copy it manually."); }
  }
  async function markSent() {
    if (!current) return;
    setBusy("sent");
    try {
      const { draft } = await api<{ draft: Draft }>(`/api/drafts/${current.id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ status: "sent_by_user" }) });
      setDrafts((l) => l.map((d) => (d.id === draft.id ? draft : d)));
      toast("success", "Marked as sent by you."); router.refresh();
    } catch (e) { toast("error", e instanceof Error ? e.message : "Couldn't update."); }
    finally { setBusy(""); }
  }
  async function markConfirmed() {
    setBusy("confirm");
    try {
      await api(`/api/subscriptions/${subscriptionId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ cancellation_status: "cancellation_confirmed" }) });
      toast("success", "Cancellation confirmed — this now counts toward confirmed savings."); setConfirm(false); router.refresh();
    } catch (e) { toast("error", e instanceof Error ? e.message : "Couldn't update."); }
    finally { setBusy(""); }
  }

  const idx = STEPS.findIndex(([k]) => k === status);
  return (
    <div className="space-y-6">
      <ol className="grid gap-2 sm:grid-cols-4" aria-label="Cancellation status">
        {STEPS.map(([k, label], i) => (
          <li key={k} aria-current={i === idx ? "step" : undefined} className={cx("flex items-center gap-2 rounded-lg border p-3 text-sm", i <= idx ? "border-accent/60 bg-accent/10" : "border-line text-muted")}>
            {i <= idx ? <CheckCircle2 className="size-4 text-accent" aria-hidden /> : <Circle className="size-4" aria-hidden />}{label}
          </li>
        ))}
      </ol>

      <Card>
        <div role="radiogroup" aria-label="Draft type" className="grid gap-2 sm:grid-cols-3">
          {TYPES.map((t) => (
            <button key={t.v} role="radio" aria-checked={type === t.v} onClick={() => pick(t.v)} className={cx("rounded-lg border p-3 text-left text-sm", type === t.v ? "border-accent bg-accent/10" : "border-line hover:border-accent/60")}>
              <span className="block font-medium">{t.label}{drafts.some((d) => d.draft_type === t.v) && <span className="ml-2 text-xs text-positive">· draft saved</span>}</span>
              <span className="text-xs text-muted">{t.hint}</span>
            </button>
          ))}
        </div>

        {!current ? (
          <div className="mt-5 text-center"><p className="mb-3 text-sm text-muted">Generate a draft for {merchant} using only the charges found in your statement.</p><Button onClick={generate} loading={busy === "gen"}>Generate draft</Button></div>
        ) : (
          <div className="mt-5 space-y-4">
            <p className="flex items-start gap-2 rounded-lg border border-warning/40 bg-warning/5 p-3 text-sm"><Info className="mt-0.5 size-4 shrink-0 text-warning" aria-hidden />This draft has <strong>not been sent</strong>. GhostBill never sends email or cancels anything for you — copy it and send it yourself. A draft is not a cancellation.</p>
            <Field label={type === "cancellation_steps" ? "Title" : "Subject"} htmlFor="subj"><input id="subj" className={inputCls} value={subject} maxLength={300} onChange={(e) => setSubject(e.target.value)} /></Field>
            <Field label={type === "cancellation_steps" ? "Steps" : "Message"} htmlFor="body" hint="Fill in the [bracketed] placeholders before sending."><textarea id="body" rows={16} className={inputCls + " font-mono leading-relaxed"} value={body} maxLength={10000} onChange={(e) => setBody(e.target.value)} /></Field>
            <p className="text-xs text-muted">{current.provenance}</p>
            {error && <p role="alert" className="text-sm text-danger">{error}</p>}
            <div className="flex flex-wrap gap-2">
              <Button variant="secondary" onClick={copy}><Copy className="size-4" aria-hidden />Copy</Button>
              <Button variant="secondary" onClick={save} loading={busy === "save"} disabled={!dirty}>Save edits</Button>
              <Button variant="secondary" onClick={generate} loading={busy === "gen"}><RefreshCw className="size-4" aria-hidden />Regenerate</Button>
              {type !== "cancellation_steps" && current.status !== "sent_by_user" && <Button variant="ghost" onClick={markSent} loading={busy === "sent"}>I sent this myself</Button>}
            </div>
            {dirty && <p className="text-xs text-warning">Regenerating replaces your unsaved edits.</p>}
          </div>
        )}
        {!current && error && <p role="alert" className="mt-3 text-center text-sm text-danger">{error}</p>}
      </Card>

      {status !== "cancellation_confirmed" ? (
        <Card className="flex flex-wrap items-center justify-between gap-3"><div><p className="font-medium">Did the merchant confirm the cancellation?</p><p className="text-sm text-muted">Savings are only counted once you confirm it.</p></div><Button onClick={() => setConfirm(true)}>I&apos;ve confirmed the cancellation</Button></Card>
      ) : <p className="flex items-center gap-2 text-sm text-positive"><CheckCircle2 className="size-4" aria-hidden />You confirmed this cancellation. It counts toward confirmed savings.</p>}

      <ConfirmDialog open={confirm} title="Confirm cancellation?" body={`Only confirm if ${merchant} has actually confirmed the cancellation (or you cancelled it yourself and saw it succeed). This adds its annual cost to your confirmed savings.`} confirmLabel="Yes, it's cancelled" loading={busy === "confirm"} onConfirm={markConfirmed} onCancel={() => setConfirm(false)} />
    </div>
  );
}
