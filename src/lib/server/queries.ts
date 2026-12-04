import { cache } from "react";
import { createClient } from "@/lib/supabase/server";
import type { SubRow } from "@/lib/summary";

export const getContext = cache(async () => {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  const { data: profile } = await supabase.from("profiles").select("display_name,preferred_currency").maybeSingle();
  return { supabase, user: data.user!, currency: (profile?.preferred_currency as string | undefined)?.trim() || "USD", displayName: profile?.display_name as string | null | undefined };
});

export async function getSubscriptions(): Promise<{ subs: SubRow[]; failed: boolean }> {
  const { supabase } = await getContext();
  const { data, error } = await supabase
    .from("subscriptions")
    .select("id,display_name,currency,cadence,estimated_amount,monthly_equivalent,annualized_cost,confidence,status,cancellation_status,observation_count,first_seen,last_seen")
    .order("annualized_cost", { ascending: false });
  return { subs: (data ?? []) as SubRow[], failed: !!error };
}

export async function getAlerts() {
  const { supabase } = await getContext();
  const { data, error } = await supabase
    .from("price_alerts")
    .select("id,subscription_id,previous_amount,latest_amount,difference,percentage,previous_date,observed_at,status,subscriptions(display_name,currency,cadence)")
    .order("observed_at", { ascending: false });
  type Row = { id: string; subscription_id: string; previous_amount: number; latest_amount: number; difference: number; percentage: number; previous_date: string; observed_at: string; status: "new" | "reviewed" | "dismissed"; subscriptions: { display_name: string; currency: string; cadence: string } | { display_name: string; currency: string; cadence: string }[] | null };
  const rows = ((data ?? []) as unknown as Row[]).map((r) => ({ ...r, subscriptions: Array.isArray(r.subscriptions) ? r.subscriptions[0] ?? null : r.subscriptions }));
  return { alerts: rows, failed: !!error };
}
