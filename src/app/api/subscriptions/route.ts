import { NextResponse } from "next/server";
import { must, route } from "@/lib/api/http";

export const GET = route(async ({ supabase, user }) => {
  const data = must(
    await supabase.from("subscriptions")
      .select("id,display_name,merchant_key,currency,cadence,estimated_amount,monthly_equivalent,annualized_cost,confidence,status,cancellation_status,observation_count,first_seen,last_seen")
      .eq("user_id", user.id).order("annualized_cost", { ascending: false }),
    "list subscriptions",
  );
  return NextResponse.json({ subscriptions: data });
});
