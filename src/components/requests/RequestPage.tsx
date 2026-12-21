"use client";

import { ArrowLeft } from "lucide-react";
import Link from "next/link";
import { type ChangeRequest, useChangeRequest } from "@/lib/api/change-requests";
import { useDeal } from "@/lib/api/crm";
import { RequestCard } from "@/components/requests/RequestCard";
import { ErrorState, LoadingState, PageHeader } from "@/components/ui";

/** The card with its deal's buyer and number; the deal is read only once the request says which one it is. */
function RequestWithDeal({ request }: { request: ChangeRequest }) {
  const { data: deal } = useDeal(request.deal_id);
  const buyerName = deal ? (deal.buyer_identified ? deal.contact.full_name || "Buyer" : "Website visitor") : undefined;
  return (
    <>
      <PageHeader title={buyerName ? `Request · ${buyerName}` : "Request"} />
      <RequestCard request={request} dealNumber={deal?.number} buyerName={buyerName} isPage />
    </>
  );
}

/** One change request on its own page (team review, 18 Dec): the full card with its actions, and a way back. */
export function RequestPage({ id }: { id: string }) {
  const { data: request, error } = useChangeRequest(id);
  return (
    <>
      <Link href="/requests" className="press glass mb-4 inline-flex h-11 items-center gap-2 rounded-full px-4 text-sm font-medium shadow-sm hover-white">
        <ArrowLeft className="size-4" /> Requests
      </Link>
      {error && !request ? <ErrorState message={error.message} status={error.status} /> : !request ? <LoadingState /> : <RequestWithDeal request={request} />}
    </>
  );
}
