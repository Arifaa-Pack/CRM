"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { stageLabel } from "@/config/stages";
import type { Deal } from "@/lib/api/crm";
import { pauseReasonLabel } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { productsLine } from "@/components/pipeline/BuyerBoard";
import { TABLE_BODY, TABLE_CARD, TABLE_HEAD_ROW, TABLE_LIMITS } from "@/components/DataTable";
import { Pagination, usePaging } from "@/components/Pagination";
import { DealStarted } from "@/components/pipeline/DealStarted";
import { ConfirmedTick } from "@/components/ui";
import { useOpenRow } from "@/components/PhoneAccordion";
import { PhoneDealRow, followUpText } from "@/components/pipeline/PhoneDealRow";

/** Fixed widths keep every column lined up, whatever the text length. */
const COLUMNS = [
  { label: "Deal", width: "22%" },
  { label: "Stage", width: "18%" },
  { label: "AI", width: "18%" },
  { label: "Owner", width: "20%" },
  { label: "Next action", width: "22%" },
];

/** Every cell follows the same pattern: a main line, then a small grey line under it. */
function Cell({ main, sub, subIsStrong = false }: { main: ReactNode; sub?: ReactNode; subIsStrong?: boolean }) {
  return (
    <td className="px-4 py-3.5 align-middle">
      <p className="line-clamp-2 wrap-break-word text-sm font-medium">{main}</p>
      <p className={`mt-0.5 truncate text-xs lg:whitespace-normal lg:wrap-break-word ${subIsStrong ? "font-medium text-black" : "text-neutral-500"}`}>{sub ?? " "}</p>
    </td>
  );
}



/** Phone and tablet (team review, 22 Dec): a simple list, only the buyer and the deal number; the deal page shows the rest. */
function PhoneDealList({ deals }: { deals: Deal[] }) {
  // Team (24 Dec): page numbers like the CMS, not Show more.
  const paging = usePaging(deals);
  const now = useNow();
  const openRow = useOpenRow();
  return (
    <div className="space-y-3 lg:hidden">
      <ul className={`animate-enter panel p-1.5 ${TABLE_BODY}`}>
        {paging.pageItems.map((deal) => (
          <li key={deal.id}>
            <PhoneDealRow deal={deal} now={now} isOpen={openRow.openKey === deal.id} onToggle={() => openRow.toggle(deal.id)} />
          </li>
        ))}
      </ul>
      <Pagination {...paging} />
    </div>
  );
}

export function PipelineTable({ deals, ownerName }: { deals: Deal[]; ownerName: (id: string | null) => string }) {
  const router = useRouter();
  const now = useNow();

  return (
    <>
      <PhoneDealList deals={deals} />
    <div className={`animate-enter lift hidden lg:block ${TABLE_CARD} ${TABLE_LIMITS}`}>
      {/* Below a laptop the columns fit their text (table-auto), so nothing is cut with "…". */}
      <table className="table-hover w-full min-w-[760px] table-fixed text-sm max-lg:table-auto lg:max-xl:min-w-0 lg:max-xl:table-auto">
        <colgroup>
          {COLUMNS.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            {COLUMNS.map((column) => (
              <th key={column.label} scope="col" className="px-4 py-3 lg:max-xl:wrap-normal">
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed divide-neutral-200">
          {deals.map((deal) => {
            const owner = ownerName(deal.owner_user_id);
            const due = followUpText(deal, now);
            return (
              <tr key={deal.id} onClick={() => router.push(`/deals/${deal.id}`)} className="cursor-pointer">
                <Cell
                  main={
                    <span className="flex items-baseline gap-2">
                      <Link href={`/deals/${deal.id}`} onClick={(event) => event.stopPropagation()} className="font-semibold hover:underline">
                        {deal.number}
                      </Link>
                      <DealStarted dealId={deal.id} className="text-xs font-medium" />
                    </span>
                  }
                  sub={deal.opted_out_at ? "Opted out" : <span className="inline-flex max-w-full items-center gap-1">{deal.buyer_name && <ConfirmedTick confirmed={deal.buyer_confirmed} />}<span className="truncate lg:whitespace-normal lg:wrap-break-word">{[deal.buyer_name, productsLine(deal.products)].filter(Boolean).join(" · ")}</span></span>}
                  subIsStrong={Boolean(deal.opted_out_at)}
                />
                <Cell main={stageLabel(deal.stage)} />
                <Cell main={deal.ai_enabled ? "On" : "Paused"} sub={deal.ai_paused_reason ? pauseReasonLabel(deal.ai_paused_reason) : undefined} />
                <Cell main={owner} />
                <Cell main={<span className={due.isOverdue ? "font-semibold" : undefined}>{due.text}</span>} />
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
    </>
  );
}
