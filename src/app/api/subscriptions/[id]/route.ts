import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, assertUuid, must, readJson, route } from "@/lib/api/http";

type P = { params: Promise<{ id: string }> };

export const GET = route(async ({ supabase }, _req, { params }: P) => {
  const { id } = await params;
  assertUuid(id);
  const { data: sub } = await supabase.from("subscriptions").select("*").eq("id", id).maybeSingle();
  if (!sub) throw new ApiError("NOT_FOUND", "Not found.");
  const links = must(await supabase.from("subscription_transactions").select("transaction_id").eq("subscription_id", id), "links");
  const ids = links.map((l) => l.transaction_id);
  const txns = ids.length ? must(await supabase.from("transactions").select("id,raw_description,amount,currency,transaction_date").in("id", ids).order("transaction_date", { ascending: false }), "txns") : [];
  const alerts = must(await supabase.from("price_alerts").select("*").eq("subscription_id", id), "alerts");
  const drafts = must(await supabase.from("cancellation_drafts").select("*").eq("subscription_id", id), "drafts");
  return NextResponse.json({ subscription: sub, transactions: txns, alerts, drafts });
});

const Patch = z.object({
  status: z.enum(["active", "needs_review", "dismissed"]).optional(),
  cancellation_status: z.enum(["not_started", "draft_ready", "sent_by_user", "cancellation_confirmed"]).optional(),
}).refine((v) => v.status || v.cancellation_status, "Nothing to update");

export const PATCH = route(async ({ supabase, user }, req, { params }: P) => {
  const { id } = await params;
  assertUuid(id);
  const body = Patch.parse(await readJson(req));
  const { data: sub } = await supabase.from("subscriptions").select("id,cancellation_status").eq("id", id).maybeSingle();
  if (!sub) throw new ApiError("NOT_FOUND", "Not found.");
  const update: Record<string, unknown> = {};
  if (body.status) update.status = body.status;
  if (body.cancellation_status) {
    if (body.cancellation_status === "draft_ready") {
      const { count } = await supabase.from("cancellation_drafts").select("id", { count: "exact", head: true }).eq("subscription_id", id);
      if (!count) throw new ApiError("CONFLICT", "Generate a draft before marking Draft Ready.");
    }
    update.cancellation_status = body.cancellation_status;
    update.cancellation_confirmed_at = body.cancellation_status === "cancellation_confirmed" ? new Date().toISOString() : null;
  }
  const data = must(await supabase.from("subscriptions").update(update).eq("id", id).eq("user_id", user.id).select("id,status,cancellation_status,cancellation_confirmed_at").single(), "update subscription");
  return NextResponse.json({ subscription: data });
});
