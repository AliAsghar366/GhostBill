import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { AppShell } from "@/components/AppShell";

export const dynamic = "force-dynamic";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = await createClient();
  const { data } = await supabase.auth.getUser();
  if (!data.user) redirect("/login");
  const { count } = await supabase.from("price_alerts").select("id", { count: "exact", head: true }).eq("status", "new");
  return <AppShell email={data.user.email ?? ""} alertCount={count ?? 0}>{children}</AppShell>;
}
