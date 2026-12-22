"use client";

import { ArrowRight } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import type { DragEvent } from "react";
import { isClosedStage, stageLabel } from "@/config/stages";
import type { DealRequests } from "@/lib/api/change-requests";
import type { DealStage } from "@/lib/api/client";
import type { Deal } from "@/lib/api/crm";
import { formatRelative, titleCase } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { ConfirmedTick, DealFlag, enterDelay } from "@/components/ui";
import { productsLine } from "@/components/pipeline/BuyerBoard";
import { DealStarted } from "@/components/pipeline/DealStarted";
import { LAYOUT_SPRING } from "@/config/motion";

interface DealCardProps {
  deal: Deal;
  ownerName: string;
  /** The customer's change requests on this deal (open count, or one resolved). */
  requests?: DealRequests;
  index: number;
  isDragging: boolean;
  /** The stage this deal can move to right now, or null when it is blocked. */
  quickMoveStage: DealStage | null;
  onQuickMove: () => void;
  onDragStart: () => void;
  onDragEnd: () => void;
}

export function DealCard({ deal, ownerName, requests, index, isDragging, quickMoveStage, onQuickMove, onDragStart, onDragEnd }: DealCardProps) {
  const now = useNow();
  const isOverdue = now !== null && deal.next_action_at !== null && new Date(deal.next_action_at).getTime() < now;

  return (
    <motion.div
      layout
      layoutId={deal.id}
      transition={LAYOUT_SPRING}
      animate={{ opacity: isDragging ? 0.4 : 1, scale: isDragging ? 0.97 : 1 }}
      className="group relative"
    >
      <Link
        href={`/deals/${deal.id}`}
        draggable
        onDragStart={(event: DragEvent) => {
          event.dataTransfer.effectAllowed = "move";
          onDragStart();
        }}
        onDragEnd={onDragEnd}
        style={enterDelay(index)}
        className="animate-enter block cursor-grab rounded-2xl bg-white/70 p-4 shadow-sm backdrop-blur-md transition-[box-shadow,translate] duration-500 group-hover:-translate-y-0.5 group-hover:shadow-lg active:cursor-grabbing"
      >
        {/* Team review (19 Dec): one line each, the same order on every card; the number never breaks. */}
        <div className="flex items-baseline justify-between gap-2">
          <p className="text-sm leading-snug font-semibold whitespace-nowrap">{deal.number}</p>
          <DealStarted dealId={deal.id} className="shrink-0 text-xs font-medium text-neutral-600!" />
        </div>
        {/* #180: the buyer first, and what the deal is for */}
        {/* Team review (19 Dec): clearer text: the buyer in black, the details in one darker grey, the same size. */}
        <p className="mt-2 flex min-w-0 items-center gap-1 text-sm font-semibold">
          <span className="truncate">{deal.buyer_identified ? titleCase(deal.buyer_name || "Buyer") : "Website visitor"}</span>
          <ConfirmedTick confirmed={deal.buyer_confirmed} />
        </p>
        <p className="mt-1 truncate text-xs text-neutral-700">{titleCase(productsLine(deal.products))}</p>
        <p className={`mt-0.5 truncate text-xs ${isOverdue ? "font-semibold text-black" : "text-neutral-700"}`}>
          {deal.next_action_at && now !== null
            ? isOverdue
              ? `${formatRelative(deal.next_action_at, now).replace(" ago", "")} overdue`
              : `Follow-up ${formatRelative(deal.next_action_at, now)}`
            : "No follow-up planned"}
        </p>
        {/* The tags together in one row, only when there is one. #320 (16 Dec): the drafted quote waits for Approval 1. */}
        <div className="mt-2.5 flex flex-wrap gap-1 empty:hidden">
          <DealFlag deal={deal} />
          {deal.quotation_in_progress && <span className="rounded-full border border-black px-2.5 py-1 text-[10px] font-semibold">Quotation in progress</span>}
          {requests && requests.open > 0 ? (
            <span className="rounded-full bg-black px-2.5 py-1 text-[10px] font-semibold text-white">
              {requests.open} open {requests.open === 1 ? "request" : "requests"}
            </span>
          ) : (
            requests?.isResolved && !isClosedStage(deal.stage) && <span className="rounded-full border border-neutral-300 px-2.5 py-1 text-[10px] font-medium text-neutral-600">Request resolved</span>
          )}
        </div>
        <div className="mt-3 flex min-h-6 items-center border-t border-dashed border-neutral-200 pt-3">
          <span className="truncate text-xs font-bold text-black">{ownerName}</span>
        </div>
      </Link>

      {/* Quick action: on hover with a mouse; always shown on touch screens, which have no hover. */}
      {quickMoveStage && (
        <button
          onClick={onQuickMove}
          className="press absolute right-3.5 bottom-3.5 flex items-center gap-1 rounded-full bg-black px-3 py-1 text-[11px] font-semibold text-white opacity-0 transition-all group-hover:-translate-y-0.5 group-hover:opacity-100 hover:bg-neutral-800 focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
          aria-label={`Move ${deal.number} to ${stageLabel(quickMoveStage)}`}
        >
          {stageLabel(quickMoveStage)} <ArrowRight className="size-3" />
        </button>
      )}
    </motion.div>
  );
}
