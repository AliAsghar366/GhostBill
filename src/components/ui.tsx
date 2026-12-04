"use client";
import { createContext, useCallback, useContext, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { AlertTriangle, CheckCircle2, CircleHelp, Loader2, X, XCircle } from "lucide-react";
import type { Confidence } from "@/lib/types";
import { Photo, type PhotoName } from "@/components/Photo";

import { cx } from "@/lib/cx";
export { cx };

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "secondary" | "danger" | "ghost"; loading?: boolean };
export function Button({ variant = "primary", loading, className, children, disabled, ...p }: BtnProps) {
  const v = {
    primary: "bg-accent text-[#151d29] hover:brightness-110 font-semibold",
    secondary: "bg-card border border-line text-ink hover:border-accent",
    danger: "bg-danger/15 border border-danger/60 text-danger hover:bg-danger/25",
    ghost: "text-muted hover:text-ink hover:bg-card",
  }[variant];
  return (
    <button {...p} disabled={disabled || loading} aria-busy={loading || undefined}
      className={cx("inline-flex items-center justify-center gap-2 rounded-lg px-4 py-2 text-sm transition disabled:opacity-50 disabled:cursor-not-allowed min-h-10", v, className)}>
      {loading && <Loader2 className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

export function Card({ className, children }: { className?: string; children: ReactNode }) {
  return <div className={cx("rounded-xl border border-line bg-card p-5", className)}>{children}</div>;
}

export function PageHeader({ title, subtitle, actions }: { title: string; subtitle?: string; actions?: ReactNode }) {
  return (
    <div className="mb-6 flex flex-wrap items-start justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
        {subtitle && <p className="mt-1 text-sm text-muted">{subtitle}</p>}
      </div>
      {actions && <div className="max-w-full">{actions}</div>}
    </div>
  );
}

export function Field({ label, children, hint, error, htmlFor }: { label: string; children: ReactNode; hint?: string; error?: string; htmlFor?: string }) {
  return (
    <div className="space-y-1.5">
      <label htmlFor={htmlFor} className="text-sm font-medium">{label}</label>
      {children}
      {hint && !error && <p className="text-xs text-muted">{hint}</p>}
      {error && <p role="alert" className="text-xs text-danger">{error}</p>}
    </div>
  );
}
export const inputCls = "w-full rounded-lg border border-line bg-surface px-3 py-2 text-sm text-ink placeholder:text-muted/70 focus:border-accent min-h-10";

const CONF: Record<Confidence, { label: string; cls: string; Icon: typeof CheckCircle2; help: string }> = {
  high: { label: "High confidence", cls: "text-positive border-positive/40 bg-positive/10", Icon: CheckCircle2, help: "Evidence available; strong repeated pattern." },
  medium: { label: "Review recommended", cls: "text-warning border-warning/40 bg-warning/10", Icon: AlertTriangle, help: "Plausible pattern with some variation." },
  low: { label: "Needs review", cls: "text-danger border-danger/40 bg-danger/10", Icon: CircleHelp, help: "Not confirmed; user review required." },
};
export function ConfidenceBadge({ level }: { level: Confidence }) {
  const c = CONF[level];
  return (
    <span title={c.help} className={cx("inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", c.cls)}>
      <c.Icon className="size-3.5" aria-hidden />{c.label}
    </span>
  );
}

export function Badge({ children, tone = "muted" }: { children: ReactNode; tone?: "muted" | "positive" | "warning" | "danger" | "accent" }) {
  const t = { muted: "text-muted border-line", positive: "text-positive border-positive/40 bg-positive/10", warning: "text-warning border-warning/40 bg-warning/10", danger: "text-danger border-danger/40 bg-danger/10", accent: "text-accent border-accent/40 bg-accent/10" }[tone];
  return <span className={cx("inline-flex shrink-0 items-center rounded-full border px-2 py-0.5 text-xs font-medium whitespace-nowrap", t)}>{children}</span>;
}

export function EmptyState({ title, body, action, photo }: { title: string; body: string; action?: ReactNode; photo?: PhotoName }) {
  return (
    <div className="overflow-hidden rounded-xl border border-dashed border-line text-center">
      {photo && <Photo name={photo} className="h-40 rounded-none border-0 sm:h-52" sizes="(min-width: 1024px) 70vw, 100vw" />}
      <div className="px-6 py-10">
      <h2 className="text-lg font-semibold">{title}</h2>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted">{body}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
      </div>
    </div>
  );
}

export function ErrorPanel({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <div role="alert" className="flex items-start gap-3 rounded-xl border border-danger/50 bg-danger/10 p-4 text-sm">
      <XCircle className="mt-0.5 size-4 shrink-0 text-danger" aria-hidden />
      <div className="flex-1"><p>{message}</p>{onRetry && <button onClick={onRetry} className="mt-2 underline">Try again</button>}</div>
    </div>
  );
}

export function Skeleton({ className }: { className?: string }) { return <div className={cx("skeleton", className)} aria-hidden />; }

export function ConfirmDialog({ open, title, body, confirmLabel, loading, onConfirm, onCancel }: {
  open: boolean; title: string; body: string; confirmLabel: string; loading?: boolean; onConfirm: () => void; onCancel: () => void;
}) {
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-black/60 p-4" onKeyDown={(e) => e.key === "Escape" && onCancel()}>
      <div role="alertdialog" aria-modal="true" aria-labelledby="cd-title" aria-describedby="cd-body" className="w-full max-w-md rounded-xl border border-line bg-surface p-6">
        <h2 id="cd-title" className="text-lg font-semibold">{title}</h2>
        <p id="cd-body" className="mt-2 text-sm text-muted">{body}</p>
        <div className="mt-5 flex justify-end gap-2">
          <Button variant="secondary" onClick={onCancel} autoFocus>Cancel</Button>
          <Button variant="danger" loading={loading} onClick={onConfirm}>{confirmLabel}</Button>
        </div>
      </div>
    </div>
  );
}

// ---- toasts ----
type Toast = { id: number; kind: "success" | "error"; text: string };
const ToastCtx = createContext<(kind: Toast["kind"], text: string) => void>(() => {});
export const useToast = () => useContext(ToastCtx);
export function ToastProvider({ children }: { children: ReactNode }) {
  const [list, setList] = useState<Toast[]>([]);
  const push = useCallback((kind: Toast["kind"], text: string) => {
    const id = Date.now() + Math.random();
    setList((l) => [...l, { id, kind, text }]);
    setTimeout(() => setList((l) => l.filter((t) => t.id !== id)), 5000);
  }, []);
  return (
    <ToastCtx.Provider value={push}>
      {children}
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2" role="status" aria-live="polite">
        {list.map((t) => (
          <div key={t.id} className={cx("flex items-center gap-2 rounded-lg border bg-surface px-4 py-3 text-sm shadow-lg", t.kind === "success" ? "border-positive/50" : "border-danger/50")}>
            {t.kind === "success" ? <CheckCircle2 className="size-4 text-positive" aria-hidden /> : <XCircle className="size-4 text-danger" aria-hidden />}
            {t.text}
            <button aria-label="Dismiss" onClick={() => setList((l) => l.filter((x) => x.id !== t.id))}><X className="size-3.5 text-muted" /></button>
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export async function api<T = unknown>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, init);
  const json = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(json?.error?.message ?? "Request failed");
  return json as T;
}
