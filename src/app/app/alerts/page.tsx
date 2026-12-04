import Link from "next/link";
import { getAlerts } from "@/lib/server/queries";
import { EmptyState, ErrorPanel, PageHeader } from "@/components/ui";
import { AlertList } from "@/components/AlertList";

export const metadata = { title: "Price alerts" };
export default async function Page() {
  const { alerts, failed } = await getAlerts();
  const rows = alerts.map((a) => ({ ...a, name: a.subscriptions?.display_name ?? "Unknown merchant", currency: a.subscriptions?.currency ?? "USD" }));
  return (
    <>
      <PageHeader title="Price alerts" subtitle="Like-for-like charges from the same merchant and currency that went up. These are possible increases, not confirmed price changes." />
      {failed ? <ErrorPanel message="We couldn't load alerts. Please refresh." /> : rows.length === 0 ? (
        <EmptyState photo="analytics-laptop" title="No price alerts" body="We only raise an alert when we have several comparable charges and the latest one is meaningfully higher." action={<Link href="/app/upload" className="rounded-lg bg-accent px-4 py-2 text-sm font-semibold text-[#151d29]">Upload a statement</Link>} />
      ) : <AlertList alerts={rows} />}
    </>
  );
}
