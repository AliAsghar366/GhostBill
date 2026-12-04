import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { getContext } from "@/lib/server/queries";
import { UUID_RE } from "@/lib/api/http";
import { PageHeader } from "@/components/ui";
import { Photo } from "@/components/Photo";
import { CancellationAssistant } from "@/components/CancellationAssistant";
import { fmtMoney } from "@/lib/money";

export const metadata = { title: "Cancellation assistant" };
export default async function Page({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_RE.test(id)) notFound();
  const { supabase } = await getContext();
  const { data: sub } = await supabase.from("subscriptions").select("id,display_name,estimated_amount,currency,cancellation_status").eq("id", id).maybeSingle();
  if (!sub) notFound();
  const { data: drafts } = await supabase.from("cancellation_drafts").select("id,draft_type,subject,body,provenance,status,updated_at").eq("subscription_id", id);
  return (
    <>
      <Link href={`/app/subscriptions/${id}`} className="mb-3 inline-flex items-center gap-1 text-sm text-muted hover:text-ink"><ArrowLeft className="size-4" aria-hidden />Back to {sub.display_name}</Link>
      <PageHeader title={`Cancel ${sub.display_name}`} subtitle={`Latest charge ${fmtMoney(sub.estimated_amount, sub.currency)}. Drafts use only facts from your statement.`} />
      <Photo name="signing-papers" className="mb-5 h-28 sm:h-36" sizes="(min-width: 1024px) 70vw, 100vw"><p className="text-sm font-medium">You review, edit and send. GhostBill never sends anything.</p></Photo>
      <CancellationAssistant subscriptionId={id} merchant={sub.display_name} status={sub.cancellation_status} drafts={(drafts ?? []) as never} />
    </>
  );
}
