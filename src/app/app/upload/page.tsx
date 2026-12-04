import { getContext } from "@/lib/server/queries";
import { PageHeader } from "@/components/ui";
import { UploadFlow } from "@/components/UploadFlow";

export const metadata = { title: "Upload statement" };
export default async function Page() {
  const { currency } = await getContext();
  return (
    <>
      <PageHeader title="Upload a statement" subtitle="Export a CSV from your bank or card provider, then upload it here. GhostBill doesn't connect to your bank." />
      <UploadFlow defaultCurrency={currency} />
    </>
  );
}
