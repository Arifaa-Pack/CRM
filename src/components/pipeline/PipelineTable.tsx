"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import type { ReactNode } from "react";
import { stageLabel } from "@/config/stages";
import type { Deal } from "@/lib/api/crm";
import { formatRelative, pauseReasonLabel } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { productsLine } from "@/components/pipeline/BuyerBoard";
import { TABLE_CARD, TABLE_HEAD_ROW, TABLE_LIMITS } from "@/components/DataTable";
import { DealStarted } from "@/components/pipeline/DealStarted";
import { ConfirmedTick } from "@/components/ui";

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
      <p className="truncate text-sm font-medium">{main}</p>
      <p className={`mt-0.5 truncate text-xs ${subIsStrong ? "font-medium text-black" : "text-neutral-500"}`}>{sub ?? " "}</p>
    </td>
  );
}

/** When the deal's follow-up is due, in the same words as the board cards and Today. */
function followUpText(deal: Deal, now: number | null): { text: string; isOverdue: boolean } {
  if (!deal.next_action_at || now === null) return { text: "—", isOverdue: false };
  const isOverdue = new Date(deal.next_action_at).getTime() < now;
  const relative = formatRelative(deal.next_action_at, now);
  return { text: isOverdue ? `${relative.replace(" ago", "")} overdue` : `Follow-up ${relative}`, isOverdue };
}

export function PipelineTable({ deals, ownerName }: { deals: Deal[]; ownerName: (id: string | null) => string }) {
  const router = useRouter();
  const now = useNow();

  return (
    <>
      {/* Phone and tablet: one card per deal instead of a table that scrolls sideways. */}
      <ul className="space-y-2 lg:hidden">
        {deals.map((deal) => {
          const due = followUpText(deal, now);
          return (
            <li key={deal.id}>
              <Link href={`/deals/${deal.id}`} className="animate-enter panel block p-4">
                <p className="flex items-center justify-between gap-3">
                  <span className="flex items-baseline gap-2">
                    <span className="font-semibold">{deal.number}</span>
                    <DealStarted dealId={deal.id} className="text-xs font-medium" />
                  </span>
                  <span className={`text-xs ${due.isOverdue ? "font-semibold" : "text-neutral-500"}`}>{due.text}</span>
                </p>
                <p className="mt-1 flex min-w-0 items-center gap-1 text-xs">
                  {deal.buyer_name && <ConfirmedTick confirmed={deal.buyer_confirmed} />}
                  <span className="min-w-0 wrap-break-word">{[deal.buyer_name, productsLine(deal.products)].filter(Boolean).join(" · ")}</span>
                </p>
                <p className="mt-1 text-xs text-neutral-500">
                  {[stageLabel(deal.stage), ownerName(deal.owner_user_id), deal.ai_enabled ? null : "AI paused", deal.opted_out_at ? "Opted out" : null].filter(Boolean).join(" · ")}
                </p>
              </Link>
            </li>
          );
        })}
      </ul>
    <div className={`animate-enter lift hidden lg:block ${TABLE_CARD} ${TABLE_LIMITS}`}>
      <table className="table-hover w-full min-w-[760px] table-fixed text-sm">
        <colgroup>
          {COLUMNS.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            {COLUMNS.map((column) => (
              <th key={column.label} scope="col" className="px-4 py-3">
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
                  sub={deal.opted_out_at ? "Opted out" : <span className="inline-flex max-w-full items-center gap-1">{deal.buyer_name && <ConfirmedTick confirmed={deal.buyer_confirmed} />}<span className="truncate">{[deal.buyer_name, productsLine(deal.products)].filter(Boolean).join(" · ")}</span></span>}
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
