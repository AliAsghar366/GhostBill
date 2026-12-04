import { NextResponse } from "next/server";
import { must, route } from "@/lib/api/http";

export const GET = route(async ({ supabase, user }) => {
  const data = must(
    await supabase.from("price_alerts").select("*, subscriptions(display_name,currency,cadence)").eq("user_id", user.id).order("observed_at", { ascending: false }),
    "list alerts",
  );
  return NextResponse.json({ alerts: data });
});
