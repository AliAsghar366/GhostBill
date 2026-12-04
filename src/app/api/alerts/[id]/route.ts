import { NextResponse } from "next/server";
import { z } from "zod";
import { ApiError, assertUuid, must, readJson, route } from "@/lib/api/http";

export const PATCH = route(async ({ supabase, user }, req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  const { status } = z.object({ status: z.enum(["new", "reviewed", "dismissed"]) }).parse(await readJson(req));
  const { data: found } = await supabase.from("price_alerts").select("id").eq("id", id).maybeSingle();
  if (!found) throw new ApiError("NOT_FOUND", "Not found.");
  const data = must(await supabase.from("price_alerts").update({ status }).eq("id", id).eq("user_id", user.id).select("id,status").single(), "update alert");
  return NextResponse.json({ alert: data });
});
