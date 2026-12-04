import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, assertUuid, must, readJson, route } from "@/lib/api/http";

export const PATCH = route(async ({ supabase, user }, req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  const body = z.object({ subject: z.string().max(300).optional(), body: z.string().max(10000).optional(), status: z.enum(["draft_ready", "sent_by_user"]).optional() })
    .refine((v) => Object.keys(v).length > 0).parse(await readJson(req));
  const { data: found } = await supabase.from("cancellation_drafts").select("id,subscription_id").eq("id", id).maybeSingle();
  if (!found) throw new ApiError("NOT_FOUND", "Not found.");
  const saved = must(await supabase.from("cancellation_drafts").update(body).eq("id", id).eq("user_id", user.id).select("*").single(), "update draft");
  if (body.status === "sent_by_user") {
    // Only the user can say they sent it; we never send anything ourselves.
    await supabase.from("subscriptions").update({ cancellation_status: "sent_by_user" }).eq("id", found.subscription_id).eq("user_id", user.id).neq("cancellation_status", "cancellation_confirmed");
  }
  return NextResponse.json({ draft: saved });
});

export const DELETE = route(async ({ supabase, user }, _req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  must(await supabase.from("cancellation_drafts").delete().eq("id", id).eq("user_id", user.id), "delete draft");
  return NextResponse.json({ deleted: true });
});
