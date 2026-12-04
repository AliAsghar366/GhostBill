import { NextResponse } from "next/server";
import { ApiError, assertUuid, must, route } from "@/lib/api/http";
import { runAnalysis } from "@/lib/server/analyze";

export const GET = route(async ({ supabase }, _req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  const { data } = await supabase.from("statements").select("id,filename,status,row_count,imported_count,warnings,created_at").eq("id", id).maybeSingle();
  if (!data) throw new ApiError("NOT_FOUND", "Not found.");
  return NextResponse.json({ statement: data });
});

/** Deletes the statement and its transactions, then re-derives subscriptions/alerts from what remains. */
export const DELETE = route(async ({ supabase, user }, _req, { params }: { params: Promise<{ id: string }> }) => {
  const { id } = await params;
  assertUuid(id);
  const { data } = await supabase.from("statements").select("id").eq("id", id).maybeSingle();
  if (!data) throw new ApiError("NOT_FOUND", "Not found.");
  must(await supabase.from("statements").delete().eq("id", id).eq("user_id", user.id), "delete statement");
  const summary = await runAnalysis(supabase, user.id);
  return NextResponse.json({ deleted: true, remaining: summary });
});
