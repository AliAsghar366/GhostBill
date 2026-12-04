import { getSubscriptions } from "@/lib/server/queries";
import { SubscriptionList } from "@/components/SubscriptionList";
import { ErrorPanel, PageHeader } from "@/components/ui";

export const metadata = { title: "Subscriptions" };
export default async function Page() {
  const { subs, failed } = await getSubscriptions();
  return (
    <>
      <PageHeader title="Subscriptions" subtitle="Detected recurring charges. These are patterns in your statement, not confirmed subscription records." />
      {failed ? <ErrorPanel message="We couldn't load subscriptions. Please refresh." /> : <SubscriptionList subs={subs} />}
    </>
  );
}
