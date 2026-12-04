import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, assertUuid, must, readJson, route } from "@/lib/api/http";
import { generateDraft } from "@/lib/drafts/generate";

const Body = z.object({ subscription_id: z.string(), draft_type: z.enum(["cancellation_email", "refund_request", "cancellation_steps"]) });

/** Creates (or regenerates) the draft of a type for a subscription from known facts only. */
export const POST = route(async ({ supabase, user }, req) => {
  const body = Body.parse(await readJson(req));
  assertUuid(body.subscription_id);
  const since = new Date(Date.now() - 60_000).toISOString();
  const { count } = await supabase.from("cancellation_drafts").select("id", { count: "exact", head: true }).eq("user_id", user.id).gte("updated_at", since);
  if ((count ?? 0) >= 30) throw new ApiError("RATE_LIMITED", "Too many drafts. Please wait a moment.");

  const { data: sub } = await supabase.from("subscriptions").select("*").eq("id", body.subscription_id).maybeSingle();
  if (!sub) throw new ApiError("NOT_FOUND", "Not found.");
  const links = must(await supabase.from("subscription_transactions").select("transaction_id").eq("subscription_id", sub.id), "links");
  const txns = links.length
    ? must(await supabase.from("transactions").select("amount,transaction_date").in("id", links.map((l) => l.transaction_id)).order("transaction_date", { ascending: false }), "txns")
    : [];
  const alerts = must(await supabase.from("price_alerts").select("previous_amount,latest_amount,observed_at").eq("subscription_id", sub.id).order("observed_at", { ascending: false }).limit(1), "alerts");
  const draft = generateDraft(body.draft_type, {
    merchantName: sub.display_name, cadence: sub.cadence, currency: sub.currency,
    latestAmount: String(sub.estimated_amount), lastChargeDate: sub.last_seen, firstChargeDate: sub.first_seen,
    chargeCount: sub.observation_count,
    recentCharges: txns.slice(0, 5).map((t) => [t.transaction_date, Number(t.amount).toFixed(2)] as [string, string]),
    priceIncrease: alerts[0] ? { previous: String(alerts[0].previous_amount), latest: String(alerts[0].latest_amount), observedAt: alerts[0].observed_at } : null,
  });
  const saved = must(
    await supabase.from("cancellation_drafts").upsert(
      { user_id: user.id, subscription_id: sub.id, draft_type: body.draft_type, subject: draft.subject, body: draft.body, provenance: draft.provenance, status: "draft_ready" },
      { onConflict: "subscription_id,draft_type" },
    ).select("*").single(),
    "save draft",
  );
  if (sub.cancellation_status === "not_started") {
    await supabase.from("subscriptions").update({ cancellation_status: "draft_ready" }).eq("id", sub.id).eq("user_id", user.id);
  }
  return NextResponse.json({ draft: saved }, { status: 201 });
});
