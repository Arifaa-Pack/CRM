"use client";

import { ArrowRight } from "lucide-react";
import Link from "next/link";
import { useState } from "react";
import { STAGES, stageLabel } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import type { DealRequests } from "@/lib/api/change-requests";
import type { Deal } from "@/lib/api/crm";
import { formatRelative } from "@/lib/format";
import { quickMoveStageOf } from "@/lib/pipeline-cards";
import { useNow } from "@/hooks/useNow";
import { ConfirmedTick, DealFlag } from "@/components/ui";
import { productsLine } from "@/components/pipeline/BuyerBoard";
import { DealStarted } from "@/components/pipeline/DealStarted";
import { Pagination, usePaging } from "@/components/Pagination";

interface StageListProps {
  deals: Deal[];
  ownerName: (id: string | null) => string;
  requestsByDeal: Map<string, DealRequests>;
  onMove: (deal: Deal, targetStage: DealStage) => void;
}

/** Short enough for a phone tile ("Ready to close" → "Ready"). */
const SHORT_LABEL: Partial<Record<DealStage, string>> = {
  READY_TO_CLOSE: "Ready",
};

/** "3h overdue", "Follow-up in 2d", or "No follow-up". */
function followUpText(
  deal: Deal,
  now: number,
): { text: string; isOverdue: boolean } {
  if (!deal.next_action_at) return { text: "No follow-up", isOverdue: false };
  const isOverdue = new Date(deal.next_action_at).getTime() < now;
  const relative = formatRelative(deal.next_action_at, now);
  return isOverdue
    ? { text: `${relative.replace(" ago", "")} overdue`, isOverdue }
    : { text: `Follow-up ${relative}`, isOverdue };
}

/**
 * The board on a phone or tablet (usability review, 18 Dec): the team found the sideways columns hard to use there.
 * Stage tabs with their counts on top (they wrap, never scroll sideways), then the chosen stage's deals as one
 * compact list that only scrolls down. A row opens the deal; the quick move ("Quotation →") stays on each row. Drag
 * and drop is for the laptop board only.
 */
export function StageList({
  deals,
  ownerName,
  requestsByDeal,
  onMove,
}: StageListProps) {
  const now = useNow();
  const [chosenStage, setChosenStage] = useState<DealStage | null>(null);
  const countOf = (stage: DealStage) =>
    deals.filter((deal) => deal.stage === stage).length;
  // Until a tab is tapped: the first stage that has deals.
  const stage =
    chosenStage ??
    STAGES.find((item) => countOf(item.id) > 0)?.id ??
    STAGES[0].id;
  const stageDeals = deals.filter((deal) => deal.stage === stage);
  const paging = usePaging(stageDeals);

  return (
    <div className="space-y-3">
      {/* An even grid (usability review, 18 Dec): 4 equal tiles on the first row, 3 on the second, both rows full
          width; each tile shows the stage and its count. */}
      <div
        role="tablist"
        aria-label="Stage"
        className="grid grid-cols-12 gap-1.5"
      >
        {STAGES.map((item, index) => {
          const isChosen = item.id === stage;
          return (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={isChosen}
              onClick={() => setChosenStage(item.id)}
              className={`press flex h-14 min-w-0 flex-col items-center justify-center rounded-2xl px-1 shadow-sm transition-colors ${index < 4 ? "col-span-3" : "col-span-4"} ${
                isChosen
                  ? "bg-black text-white"
                  : "glass text-black hover-white"
              }`}
            >
              <span className="w-full truncate text-center text-[11px] font-bold uppercase">
                {SHORT_LABEL[item.id] ?? item.label}
              </span>
              <span
                className={`text-base font-bold tabular-nums ${isChosen ? "text-white" : "text-neutral-600"}`}
              >
                {countOf(item.id)}
              </span>
            </button>
          );
        })}
      </div>

      {stageDeals.length === 0 ? (
        <p className="animate-enter panel py-12 text-center text-sm font-medium text-neutral-500">
          No deals in {stageLabel(stage)}
        </p>
      ) : (
        <ul className="animate-enter panel divide-y divide-dashed divide-neutral-200 p-1.5">
          {paging.pageItems.map((deal) => {
            const quickMoveStage = quickMoveStageOf(deal);
            const requests = requestsByDeal.get(deal.id);
            const followUp = now === null ? null : followUpText(deal, now);
            return (
              <li key={deal.id} className="relative">
                <Link
                  href={`/deals/${deal.id}`}
                  className="press block rounded-2xl px-3 py-3 transition-colors hover-white"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <p className="flex items-center gap-2 text-sm font-semibold">
                        <span className="min-w-0 wrap-break-word">
                          {deal.buyer_identified
                            ? deal.buyer_name || "Buyer"
                            : "Website visitor"}
                        </span>
                        <ConfirmedTick confirmed={deal.buyer_confirmed} />
                        <DealFlag deal={deal} />
                      </p>
                      <p className="text-xs font-medium wrap-break-word text-neutral-600">
                        {deal.number} <DealStarted dealId={deal.id} prefix="· " /> · {productsLine(deal.products)}
                      </p>
                      {(deal.quotation_in_progress ||
                        (requests && requests.open > 0)) && (
                        <p className="mt-0.5 text-xs font-bold wrap-break-word">
                          {[
                            deal.quotation_in_progress &&
                              "Quotation in progress",
                            requests &&
                              requests.open > 0 &&
                              `${requests.open} open ${requests.open === 1 ? "request" : "requests"}`,
                          ]
                            .filter(Boolean)
                            .join(" · ")}
                        </p>
                      )}
                    </div>
                    <div
                      className={`max-w-[40%] shrink-0 text-right text-xs ${quickMoveStage ? "pb-7" : ""}`}
                    >
                      {followUp && (
                        <p
                          className={`truncate ${followUp.isOverdue ? "font-bold text-black" : "font-medium text-neutral-600"}`}
                        >
                          {followUp.text}
                        </p>
                      )}
                      <p className="truncate font-medium text-neutral-500">
                        {ownerName(deal.owner_user_id)}
                      </p>
                    </div>
                  </div>
                </Link>
                {/* The quick move sits outside the link, so tapping it never opens the deal. */}
                {quickMoveStage && (
                  <button
                    type="button"
                    onClick={() => onMove(deal, quickMoveStage)}
                    aria-label={`Move ${deal.number} to ${stageLabel(quickMoveStage)}`}
                    className="press absolute right-3 bottom-3 flex items-center gap-1 rounded-full bg-black px-2.5 py-1 text-[11px] font-semibold text-white hover:bg-neutral-800"
                  >
                    {stageLabel(quickMoveStage)}{" "}
                    <ArrowRight className="size-3" />
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
      <Pagination {...paging} />
    </div>
  );
}
