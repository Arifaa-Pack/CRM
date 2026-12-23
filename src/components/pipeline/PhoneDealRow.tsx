"use client";

import Link from "next/link";
import type { Deal } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";

/** When the deal's follow-up is due, in the same words as the board cards and Today. */
export function followUpText(deal: Deal, now: number | null): { text: string; isOverdue: boolean } {
  if (!deal.next_action_at || now === null) return { text: "—", isOverdue: false };
  const isOverdue = new Date(deal.next_action_at).getTime() < now;
  const relative = formatRelative(deal.next_action_at, now);
  return { text: isOverdue ? `${relative.replace(" ago", "")} overdue` : `Follow-up ${relative}`, isOverdue };
}

/**
 * One deal in the phone lists of Leads (Board and Table): the buyer, then the deal number with the one important fact,
 * the next follow-up (team review, 22 Dec); an overdue one in black. The deal page shows the rest.
 */
export function PhoneDealRow({ deal, now }: { deal: Deal; now: number | null }) {
  const due = followUpText(deal, now);
  return (
    <Link href={`/deals/${deal.id}`} className="press block rounded-2xl px-3 py-3 transition-colors hover-white">
      <p className="text-sm font-semibold wrap-break-word">{deal.buyer_identified ? deal.buyer_name || "Buyer" : "Website visitor"}</p>
      <p className="mt-0.5 text-xs text-neutral-600">
        {deal.number}
        {due.text !== "—" && <span className={due.isOverdue ? "font-semibold text-black" : ""}> · {due.text}</span>}
      </p>
    </Link>
  );
}
