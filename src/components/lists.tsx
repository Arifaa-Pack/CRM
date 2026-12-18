"use client";

/** Rows and panels shared by Today and the Inbox page. */
import { ArrowRight, CircleAlert, CircleCheck, TriangleAlert } from "lucide-react";
import { motion } from "motion/react";
import Link from "next/link";
import type { ReactNode } from "react";
import { LAYOUT_SPRING } from "@/config/motion";
import type { InboxItem } from "@/lib/api/crm";
import { inboxKindLabel, isPricingNeeded } from "@/lib/api/tasks";
import { formatRelative } from "@/lib/format";
import { ApprovalTimerRing } from "@/components/charts/ApprovalTimerRing";
import { CAPS_LABEL, enterDelay } from "@/components/ui";

export function Panel({ title, count, index, children }: { title: string; count?: number; index: number; children: ReactNode }) {
  return (
    // Fills the height it is given; a long list scrolls inside, under a fixed heading (usability review, 18 Dec).
    <section className="animate-enter lift panel flex h-full flex-col" style={enterDelay(index)}>
      {/* The same heading as every Overview card: small, bold, capitals. */}
      <header className="flex items-center justify-between px-5 pt-5 pb-3">
        <h2 className={CAPS_LABEL}>{title}</h2>
        {count !== undefined && <span className="grid h-6 min-w-6 place-items-center rounded-full bg-black px-2 text-xs font-semibold text-white tabular-nums transition-transform hover:scale-110">{count}</span>}
      </header>
      <div className="scroll-thin min-h-0 flex-1 overflow-y-auto">{children}</div>
    </section>
  );
}

/** The black alert tag a Pricing needed item wears, wherever it is listed (usability review, 18 Dec). */
export function PricingNeededTag() {
  return (
    <span className="inline-flex items-center gap-1 rounded-full bg-black px-2 py-0.5 text-[10px] font-bold tracking-wide whitespace-nowrap text-white uppercase">
      <TriangleAlert className="size-3" /> Pricing needed
    </span>
  );
}

/** The alert above a list when buyers wait for a price; a click shows only those items. Nothing when there are none. */
export function PricingNeededAlert({ count, onShow }: { count: number; onShow?: () => void }) {
  if (count === 0) return null;
  return (
    <button
      type="button"
      onClick={onShow}
      disabled={!onShow}
      className="press animate-enter flex w-full items-center gap-3 rounded-3xl bg-black px-4 py-3 text-left text-white shadow-sm disabled:cursor-default"
    >
      <TriangleAlert className="size-5 shrink-0" />
      <span className="min-w-0 flex-1 text-sm font-semibold">
        {count} {count === 1 ? "buyer needs" : "buyers need"} pricing
      </span>
      {onShow && <ArrowRight className="size-4 shrink-0" />}
    </button>
  );
}

export function EmptyRow({ text }: { text: string }) {
  return (
    <p className="flex items-center gap-2 px-6 pt-1 pb-6 text-sm text-neutral-400">
      <CircleCheck className="size-4" /> {text}
    </p>
  );
}

interface DealRowProps {
  href: string;
  title: string;
  /** Second line; left out when there is nothing worth saying. */
  detail?: string;
  /** Right-hand text: a time, or (inbox rows) the type above the time. */
  trailing?: ReactNode;
  isUrgent?: boolean;
  leading?: ReactNode;
  /** Quick action shown on hover, so common work is done without opening the deal. */
  action?: { label: string; onClick: () => void };
  /** Buttons under the row (e.g. a task's Done), outside the link so they don't open the deal. */
  footer?: ReactNode;
}

/** One clickable row that leads to a deal page. */
export function DealRow({ href, title, detail, trailing, isUrgent = false, leading, action, footer }: DealRowProps) {
  return (
    <motion.li layout transition={LAYOUT_SPRING} initial={{ opacity: 0, x: -8 }} animate={{ opacity: 1, x: 0 }} exit={{ opacity: 0, x: 8 }} className="group relative">
      <Link
        href={href}
        className={`flex items-center gap-3 rounded-full border py-1.5 pr-4 pl-1.5 transition-all duration-500 group-hover:translate-x-1 group-hover-white group-hover:shadow-sm ${isUrgent ? "border-black" : "border-neutral-200 group-hover:border-neutral-400"}`}
      >
        {leading}
        <div className={`min-w-0 flex-1 ${leading ? "" : "pl-3"}`}>
          {/* Two lines on a phone, so the action in a long title stays readable. */}
          <p className="line-clamp-2 text-sm font-medium sm:line-clamp-none sm:truncate">{title}</p>
          {/* A step under the black title: a little bolder than plain grey, not black (usability review, 18 Dec). */}
          {detail && <p className="line-clamp-2 text-xs font-medium text-neutral-600 sm:line-clamp-none sm:truncate">{detail}</p>}
        </div>
        {trailing && <span className={`shrink-0 text-xs tabular-nums transition-opacity font-bold text-black ${action ? "group-hover:opacity-0 [@media(hover:none)]:invisible" : ""}`}>{trailing}</span>}
        <ArrowRight className="size-4 shrink-0 -translate-x-1 text-neutral-400 opacity-0 transition-all group-hover:translate-x-0 group-hover:opacity-100" />
      </Link>
      {action && (
        <button
          onClick={action.onClick}
          className="absolute top-1/2 right-11 -translate-y-1/2 press rounded-full bg-black px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition-opacity group-hover:opacity-100 hover:bg-neutral-800 focus-visible:opacity-100 [@media(hover:hover)]:opacity-0"
        >
          {action.label}
        </button>
      )}
      {footer && <div className="pt-1.5 pl-12">{footer}</div>}
    </motion.li>
  );
}

/** When an inbox item is due, in words: "2h overdue", "Due in 1h", or how long ago it arrived when it has no deadline. */
function dueText(item: InboxItem, now: number): string {
  if (!item.due_at) return formatRelative(item.created_at, now);
  const relative = formatRelative(item.due_at, now);
  return item.overdue ? `${relative.replace(" ago", "")} overdue` : `Due ${relative}`;
}

/**
 * One inbox item (§20.2): an approval, change request, below-minimum alert or buyer message. The time sits under
 * the title; the type is left out when the list is already filtered to one type (showKind false).
 */
export function InboxRow({ item, now, showKind = true, footer }: { item: InboxItem; now: number; showKind?: boolean; footer?: ReactNode }) {
  return (
    <DealRow
      href={`/deals/${item.deal_id}`}
      // #323 (16 Dec): a buyer message in another language also shows its English translation.
      title={item.title_en ? `${item.title} (English: ${item.title_en})` : item.title}
      // Usability review (18 Dec): the line under the title keeps only the deal number; the type and the time sit in
      // the right-hand corner, the type above in grey, the time below in black bold.
      detail={item.deal_number}
      trailing={
        <span className="flex flex-col items-end gap-0.5 text-right">
          {isPricingNeeded(item.kind) ? <PricingNeededTag /> : showKind && <span className="font-medium text-neutral-600">{inboxKindLabel(item.kind)}</span>}
          <span>{dueText(item, now)}</span>
        </span>
      }
      isUrgent={item.overdue || isPricingNeeded(item.kind)}
      footer={footer}
      leading={
        isPricingNeeded(item.kind) ? (
          <span className="grid size-8 place-items-center rounded-full bg-black text-white" aria-label="Pricing needed">
            <TriangleAlert className="size-4" />
          </span>
        ) : item.overdue ? (
          <span className="grid size-8 place-items-center" aria-label="Overdue">
            <CircleAlert className="size-6" />
          </span>
        ) : item.due_at ? (
          <span className="grid size-8 place-items-center">
            <ApprovalTimerRing start={item.created_at} deadline={item.due_at} now={now} />
          </span>
        ) : undefined
      }
    />
  );
}
