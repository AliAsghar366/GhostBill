"use client";
import Link from "next/link";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { Button, api, useToast } from "@/components/ui";

export function SubscriptionActions({ id, status, cancellation }: { id: string; status: string; cancellation: string }) {
  const router = useRouter();
  const toast = useToast();
  const [busy, setBusy] = useState("");
  async function patch(body: object, ok: string, key: string) {
    setBusy(key);
    try { await api(`/api/subscriptions/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) }); toast("success", ok); router.refresh(); }
    catch (e) { toast("error", e instanceof Error ? e.message : "Update failed"); }
    finally { setBusy(""); }
  }
  return (
    <div className="flex flex-wrap gap-2">
      <Link href={`/app/cancellation/${id}`} className="inline-flex min-h-10 items-center rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#151d29]">Cancellation assistant</Link>
      {status === "needs_review" && <Button variant="secondary" loading={busy === "a"} onClick={() => patch({ status: "active" }, "Marked as a real subscription.", "a")}>This is a subscription</Button>}
      {status !== "dismissed" ? <Button variant="secondary" loading={busy === "d"} onClick={() => patch({ status: "dismissed" }, "Dismissed. It won't count in your totals.", "d")}>Not a subscription — dismiss</Button>
        : <Button variant="secondary" loading={busy === "r"} onClick={() => patch({ status: "active" }, "Restored.", "r")}>Restore</Button>}
      {cancellation !== "cancellation_confirmed" && <Button variant="secondary" loading={busy === "c"} onClick={() => patch({ cancellation_status: "cancellation_confirmed" }, "Marked as cancelled — counted in confirmed savings.", "c")}>I&apos;ve confirmed it&apos;s cancelled</Button>}
    </div>
  );
}
