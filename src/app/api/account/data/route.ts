import { NextResponse } from "next/server";
import { must, route } from "@/lib/api/http";

/** Deletes ALL of the signed-in user's statements and derived data (cascades to transactions, subscriptions, alerts, drafts). */
export const DELETE = route(async ({ supabase, user }) => {
  must(await supabase.from("subscriptions").delete().eq("user_id", user.id), "delete subscriptions");
  must(await supabase.from("statements").delete().eq("user_id", user.id), "delete statements");
  await supabase.from("user_activity").insert({ user_id: user.id, entity_type: "account", action: "data_deleted" });
  return NextResponse.json({ deleted: true });
});
