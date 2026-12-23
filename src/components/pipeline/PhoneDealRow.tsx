"use client";

import { ArrowRight } from "lucide-react";
import { stageLabel } from "@/config/stages";
import { AccordionRow, PhoneAction } from "@/components/PhoneAccordion";
import { productsLine } from "@/components/pipeline/BuyerBoard";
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
 * the next follow-up (team review, 22 Dec); an overdue one in black. A tap opens the deal's stage, product and
 * follow-up under it, with Open deal (team review, 23 Dec: every phone list opens the same way).
 */
export function PhoneDealRow({ deal, now, isOpen, onToggle }: { deal: Deal; now: number | null; isOpen: boolean; onToggle: () => void }) {
  const due = followUpText(deal, now);
  return (
    <AccordionRow
      isOpen={isOpen}
      onToggle={onToggle}
      summary={
        <>
          <p className="text-sm font-semibold wrap-break-word">{deal.buyer_identified ? deal.buyer_name || "Buyer" : "Website visitor"}</p>
          <p className="mt-0.5 text-xs text-neutral-600">
            {deal.number}
            {due.text !== "—" && <span className={due.isOverdue ? "font-semibold text-black" : ""}> · {due.text}</span>}
          </p>
        </>
      }
      details={{
        facts: [
          ["Stage", deal.quotation_in_progress ? "Quotation in progress" : stageLabel(deal.stage)],
          ["Product", productsLine(deal.products)],
          ["Follow-up", <span key="due" className={due.isOverdue ? "font-semibold" : ""}>{due.text}</span>],
        ],
        actions: <PhoneAction icon={ArrowRight} label="Open deal" href={`/deals/${deal.id}`} />,
      }}
    />
  );
}
