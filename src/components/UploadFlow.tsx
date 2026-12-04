"use client";
import Link from "next/link";
import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { CheckCircle2, FileSpreadsheet, ShieldCheck, UploadCloud } from "lucide-react";
import { Badge, Button, Card, ErrorPanel, Field, inputCls, Skeleton } from "@/components/ui";

const MAX = 2 * 1024 * 1024;
interface Mapping { date?: string; description?: string; amount?: string; debit?: string; credit?: string; currency?: string; amountSign: string; dateFormat: string; decimalSeparator: string; defaultCurrency: string }
interface Preview { statement_id: string; filename: string; row_count: number; headers: string[]; preview: Record<string, string>[]; suggested_mapping: Partial<Mapping>; date_format_ambiguous: boolean; mapping_confident: boolean; warnings: string[] }
interface Result { transactions_read?: number; transactions_imported?: number; subscriptions: number; alerts: number; needsReview: number; warnings?: string[]; skipped?: { row: number; reason: string }[]; already_analyzed?: boolean }
type Stage = "idle" | "uploading" | "mapping" | "analyzing" | "done";

export function UploadFlow({ defaultCurrency }: { defaultCurrency: string }) {
  const router = useRouter();
  const input = useRef<HTMLInputElement>(null);
  const [stage, setStage] = useState<Stage>("idle");
  const [drag, setDrag] = useState(false);
  const [error, setError] = useState("");
  const [prev, setPrev] = useState<Preview | null>(null);
  const [map, setMap] = useState<Mapping | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [mapError, setMapError] = useState("");
  const [demo, setDemo] = useState(false);

  async function upload(file: File) {
    setError("");
    if (file.size > MAX) return setError("That file is larger than the 2 MB limit.");
    if (file.size === 0) return setError("That file is empty.");
    if (!/\.(csv|txt)$/i.test(file.name) && file.type && !/csv|text/.test(file.type)) return setError("Please choose a .csv file.");
    setStage("uploading");
    try {
      const fd = new FormData();
      fd.append("file", file);
      const res = await fetch("/api/statements", { method: "POST", body: fd });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message ?? "Upload failed");
      const p = json as Preview;
      setPrev(p);
      setMap({ amountSign: "positive_is_charge", dateFormat: "auto", decimalSeparator: ".", defaultCurrency, ...p.suggested_mapping } as Mapping);
      setStage("mapping");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Upload failed");
      setStage("idle");
    }
  }

  async function useSample() {
    setDemo(true);
    try {
      const r = await fetch("/sample-statement.csv");
      const blob = await r.blob();
      await upload(new File([blob], "sample-statement-DEMO.csv", { type: "text/csv" }));
    } catch { setError("Couldn't load the sample file."); }
  }

  async function analyze() {
    if (!prev || !map) return;
    setMapError("");
    if (!map.date || !map.description || (!map.amount && !map.debit && !map.credit)) return setMapError("Choose the date, description and amount columns.");
    if (prev.date_format_ambiguous && map.dateFormat === "auto") return setMapError("Dates like 03/04/2026 are ambiguous. Pick the date format first.");
    setStage("analyzing");
    try {
      const body = { mapping: { ...map, amount: map.amount || undefined, debit: map.debit || undefined, credit: map.credit || undefined, currency: map.currency || undefined } };
      const res = await fetch(`/api/statements/${prev.statement_id}/analyze`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json?.error?.message ?? "Analysis failed");
      setResult(json as Result);
      setStage("done");
      router.refresh();
    } catch (e) {
      setMapError(e instanceof Error ? e.message : "Analysis failed");
      setStage("mapping");
    }
  }

  function reset() { setStage("idle"); setPrev(null); setMap(null); setResult(null); setError(""); setMapError(""); setDemo(false); if (input.current) input.current.value = ""; }

  if (stage === "uploading" || stage === "analyzing") {
    return (
      <Card><div role="status" aria-live="polite" className="space-y-3"><p className="font-medium">{stage === "uploading" ? "Uploading and checking your file…" : "Analyzing your transactions…"}</p><Skeleton className="h-4 w-3/4" /><Skeleton className="h-4 w-1/2" /><Skeleton className="h-24 w-full" /></div></Card>
    );
  }

  if (stage === "done" && result) {
    return (
      <Card className="space-y-4">
        <div className="flex items-center gap-2 text-positive"><CheckCircle2 className="size-5" aria-hidden /><h2 className="text-lg font-semibold">Analysis complete</h2>{demo && <Badge tone="accent">Demo data</Badge>}</div>
        <ul className="grid gap-3 sm:grid-cols-3">
          <li className="rounded-lg bg-surface p-4"><p className="text-2xl font-semibold">{result.transactions_imported ?? 0}</p><p className="text-xs text-muted">new transactions imported{result.transactions_read !== undefined && ` of ${result.transactions_read} read`}</p></li>
          <li className="rounded-lg bg-surface p-4"><p className="text-2xl font-semibold">{result.subscriptions}</p><p className="text-xs text-muted">recurring patterns ({result.needsReview} need review)</p></li>
          <li className="rounded-lg bg-surface p-4"><p className="text-2xl font-semibold">{result.alerts}</p><p className="text-xs text-muted">possible price increases</p></li>
        </ul>
        {result.warnings && result.warnings.length > 0 && <ul className="list-disc space-y-1 pl-5 text-sm text-warning">{result.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
        {result.skipped && result.skipped.length > 0 && <details className="text-sm text-muted"><summary className="cursor-pointer">Skipped rows ({result.skipped.length}{result.skipped.length >= 20 ? "+" : ""})</summary><ul className="mt-2 list-disc pl-5">{result.skipped.map((s) => <li key={s.row}>Row {s.row}: {s.reason}</li>)}</ul></details>}
        <div className="flex flex-wrap gap-2"><Link href="/app" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#0b1020]">Go to dashboard</Link><Link href="/app/subscriptions" className="rounded-lg border border-line px-4 py-2 text-sm hover:border-accent">View subscriptions</Link><Button variant="ghost" onClick={reset}>Upload another</Button></div>
      </Card>
    );
  }

  if (stage === "mapping" && prev && map) {
    const sel = (key: keyof Mapping, label: string, optional = false) => (
      <Field label={label} htmlFor={`m-${key}`}>
        <select id={`m-${key}`} className={inputCls} value={(map[key] as string) ?? ""} onChange={(e) => setMap({ ...map, [key]: e.target.value || undefined })}>
          <option value="">{optional ? "— none —" : "Select column"}</option>
          {prev.headers.map((h) => <option key={h} value={h}>{h}</option>)}
        </select>
      </Field>
    );
    return (
      <div className="space-y-5">
        <Card>
          <div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><FileSpreadsheet className="size-5 text-accent" aria-hidden /><div><p className="font-medium break-all">{prev.filename}</p><p className="text-xs text-muted">{prev.row_count} data rows</p></div></div>{demo && <Badge tone="accent">Demo data</Badge>}</div>
          {prev.warnings.length > 0 && <ul className="mt-3 list-disc pl-5 text-sm text-warning">{prev.warnings.map((w) => <li key={w}>{w}</li>)}</ul>}
          {!prev.mapping_confident && <p className="mt-3 text-sm text-warning">We couldn&apos;t map every column confidently. Please confirm the choices below.</p>}
        </Card>
        <Card>
          <h2 className="mb-3 font-semibold">Preview (first {prev.preview.length} rows)</h2>
          <div className="overflow-x-auto"><table className="w-full min-w-[480px] text-left text-sm"><caption className="sr-only">Preview of the uploaded CSV</caption>
            <thead><tr className="border-b border-line text-muted">{prev.headers.map((h) => <th key={h} scope="col" className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
            <tbody>{prev.preview.map((r, i) => <tr key={i} className="border-b border-line/50">{prev.headers.map((h) => <td key={h} className="max-w-56 truncate px-2 py-2" title={r[h]}>{r[h]}</td>)}</tr>)}</tbody></table></div>
        </Card>
        <Card className="space-y-4">
          <h2 className="font-semibold">Map columns</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {sel("date", "Date")}{sel("description", "Description / merchant")}{sel("amount", "Amount (signed)", true)}
            {sel("debit", "Debit column (if separate)", true)}{sel("credit", "Credit column (if separate)", true)}{sel("currency", "Currency column", true)}
          </div>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            <Field label="Which amounts are charges?" htmlFor="m-sign"><select id="m-sign" className={inputCls} value={map.amountSign} onChange={(e) => setMap({ ...map, amountSign: e.target.value })}><option value="negative_is_charge">Negative numbers</option><option value="positive_is_charge">Positive numbers</option></select></Field>
            <Field label="Date format" htmlFor="m-df" hint={prev.date_format_ambiguous ? "Your dates could be read two ways — please confirm." : undefined} error={prev.date_format_ambiguous && map.dateFormat === "auto" ? "Required for these dates." : undefined}>
              <select id="m-df" className={inputCls} value={map.dateFormat} onChange={(e) => setMap({ ...map, dateFormat: e.target.value })}><option value="auto">Auto-detect</option><option value="ymd">YYYY-MM-DD</option><option value="mdy">MM/DD/YYYY</option><option value="dmy">DD/MM/YYYY</option></select></Field>
            <Field label="Decimal separator" htmlFor="m-dec"><select id="m-dec" className={inputCls} value={map.decimalSeparator} onChange={(e) => setMap({ ...map, decimalSeparator: e.target.value })}><option value=".">1,234.56</option><option value=",">1.234,56</option></select></Field>
            <Field label="Currency (when no column)" htmlFor="m-cur"><input id="m-cur" className={inputCls} maxLength={3} value={map.defaultCurrency} onChange={(e) => setMap({ ...map, defaultCurrency: e.target.value.toUpperCase() })} /></Field>
          </div>
          {mapError && <ErrorPanel message={mapError} />}
          <div className="flex gap-2"><Button onClick={analyze}>Analyze statement</Button><Button variant="ghost" onClick={reset}>Cancel</Button></div>
        </Card>
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); const f = e.dataTransfer.files?.[0]; if (f) upload(f); }}
        className={`rounded-xl border-2 border-dashed p-10 text-center transition ${drag ? "border-accent bg-accent/10" : "border-line bg-card"}`}>
        <UploadCloud className="mx-auto size-8 text-accent" aria-hidden />
        <p className="mt-3 font-medium">Drag and drop your CSV here</p>
        <p className="text-sm text-muted">CSV only · up to 2 MB · up to 5,000 rows</p>
        <input ref={input} id="file" type="file" accept=".csv,text/csv,text/plain" className="sr-only" onChange={(e) => { const f = e.target.files?.[0]; if (f) upload(f); }} />
        <div className="mt-4 flex flex-wrap justify-center gap-2">
          <Button onClick={() => input.current?.click()}>Browse files</Button>
          <Button variant="secondary" onClick={useSample}>Try the fictional sample CSV</Button>
        </div>
      </div>
      {error && <ErrorPanel message={error} />}
      <p className="flex items-start gap-2 text-sm text-muted"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-positive" aria-hidden />Your file is checked and parsed on our server. Parsed transactions are stored privately in your account; the raw file text is removed after analysis. Delete anything from Settings. <a className="underline" href="/sample-statement.csv" download>Download the sample CSV</a>.</p>
    </div>
  );
}
