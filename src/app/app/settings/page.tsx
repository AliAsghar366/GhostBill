import { getContext } from "@/lib/server/queries";
import { PageHeader } from "@/components/ui";
import { SettingsPanel } from "@/components/SettingsPanel";

export const metadata = { title: "Settings" };
export default async function Page() {
  const { supabase, user, currency, displayName } = await getContext();
  const { data } = await supabase.from("statements").select("id,filename,status,row_count,imported_count,created_at").order("created_at", { ascending: false });
  return (
    <>
      <PageHeader title="Settings & privacy" />
      <SettingsPanel email={user.email ?? ""} displayName={displayName ?? ""} currency={currency} statements={data ?? []} />
    </>
  );
}
