import { getContext } from "@/lib/server/queries";
import { PageHeader } from "@/components/ui";
import { UploadFlow } from "@/components/UploadFlow";
import { Photo } from "@/components/Photo";

export const metadata = { title: "Upload statement" };
export default async function Page() {
  const { currency } = await getContext();
  return (
    <>
      <PageHeader title="Upload a statement" subtitle="Export a CSV from your bank or card provider, then upload it here. GhostBill doesn't connect to your bank." />
      <Photo name="statement-review" className="mb-5 h-28 sm:h-36" sizes="(min-width: 1024px) 70vw, 100vw"><p className="text-sm font-medium">Tip: download a CSV from your bank&apos;s “export transactions” option.</p></Photo>
      <UploadFlow defaultCurrency={currency} />
    </>
  );
}
