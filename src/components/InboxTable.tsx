"use client";

import { ArrowRight, Check, PanelRight } from "lucide-react";
import { markTaskDone } from "@/lib/api/tasks";
import { PhoneAction, type PhoneDetailsContent } from "@/components/PhoneAccordion";
import Link from "next/link";
import type { InboxItem } from "@/lib/api/crm";
import { inboxKindLabel, isClosableTask } from "@/lib/api/tasks";
import { dueText, TranslatedLine } from "@/components/lists";
import { capitalize } from "@/lib/format";
import type { Column } from "@/components/DataTable";
import { SideDrawer } from "@/components/SideDrawer";
import { TaskActions } from "@/components/TaskActions";

export const inboxKey = (item: InboxItem) => `${item.kind}-${item.ref_id}`;

export type Due = "" | "overdue" | "today" | "later" | "none";
export const DUE_OPTIONS: { value: Due; label: string }[] = [
  { value: "", label: "Any time" },
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Due today" },
  { value: "later", label: "Later" },
  { value: "none", label: "No deadline" },
];

/** Which Due filter an item falls under. */
export function dueGroupOf(item: InboxItem, now: number): Due {
  if (item.overdue) return "overdue";
  if (!item.due_at) return "none";
  return new Date(item.due_at).getTime() <= new Date(now).setHours(23, 59, 59, 999) ? "today" : "later";
}

/** Team review (19 Dec): every time list newest first, so the latest due time is at the top; no deadline last. */
export const byDueLatestFirst = (a: InboxItem, b: InboxItem) => (b.due_at ?? "").localeCompare(a.due_at ?? "");

/**
 * Team review (19 Dec): the Inbox and the Overview's "Waiting for you" are the same table (like the Catalog's), so
 * they read the same: what, buyer · deal, type and when it is due.
 */
export function inboxColumns(now: number, buyerOf: (item: InboxItem) => string | undefined): Column<InboxItem>[] {
  // Team review (22 Dec): long text wraps onto a second line instead of being cut with "…".
  return [
    // Team review (19 Dec): whatever case the backend sends, every word starts with a capital ("Fresh Box Meals").
    { label: "What", cell: (item) => <span className="capitalize">{capitalize(item.title)}</span>, sub: (item) => item.title_en && <TranslatedLine text={item.title_en} />, width: "40%", wrap: true },
    // The deal number never splits ("D- / 1005"): the line breaks between the buyer and the number only.
    { label: "Buyer", cell: (item) => <span className="capitalize">{[buyerOf(item), item.deal_number].filter(Boolean).map((part, index) => <span key={index}>{index > 0 && " · "}<span className="whitespace-nowrap">{part}</span></span>)}</span>, width: "26%", wrap: true },
    { label: "Type", cell: (item) => inboxKindLabel(item.kind), width: "16%", wrap: true },
    { label: "Due", cell: (item) => <span className={item.overdue ? "font-semibold" : ""}>{dueText(item, now)}</span>, width: "18%" },
  ];
}

/**
 * Phone and tablet (team review, 23 Dec): an inbox item opened under its row: buyer, type, due, then Open deal, Mark done
 * (a task) and the side panel (onMore) for the rest, e.g. Delete.
 */
export function inboxPhoneDetails(item: InboxItem, now: number, buyerName: string | undefined, onMore?: () => void): PhoneDetailsContent {
  return {
    facts: [
      ["Buyer", [buyerName, item.deal_number].filter(Boolean).join(" · ") || "—"],
      ["Type", inboxKindLabel(item.kind)],
      ["Due", <span key="due" className={item.overdue ? "font-semibold" : ""}>{dueText(item, now)}</span>],
    ],
    actions: (
      <>
        <PhoneAction icon={ArrowRight} label="Open deal" href={`/deals/${item.deal_id}`} />
        {isClosableTask(item.kind) && <PhoneAction icon={Check} label="Mark done" onClick={() => void markTaskDone(item.ref_id)} />}
        {onMore && <PhoneAction icon={PanelRight} label="More" onClick={onMore} />}
      </>
    ),
  };
}

/** One inbox item in the side panel: what it is, when it is due, and its buttons. */
export function InboxDrawer({ item, now, buyerName, onClose }: { item: InboxItem; now: number; buyerName?: string; onClose: () => void }) {
  const facts: [string, string][] = [
    ["Buyer", [buyerName, item.deal_number].filter(Boolean).join(" · ")],
    ["Type", inboxKindLabel(item.kind)],
    ["Due", dueText(item, now)],
  ];
  return (
    <SideDrawer title={<span className="capitalize">{capitalize(item.title)}</span>} subtitle={item.title_en ? <TranslatedLine text={item.title_en} /> : undefined} onClose={onClose}>
      <dl className="panel grid grid-cols-[7rem_1fr] gap-x-4 gap-y-3 p-5 text-sm max-lg:grid-cols-[4.5rem_1fr] max-lg:p-4">
        {facts.map(([label, value]) => (
          <div key={label} className="contents">
            <dt className="text-xs font-bold tracking-wide uppercase">{label}</dt>
            <dd className={label === "Due" && item.overdue ? "font-semibold" : ""}>{value}</dd>
          </div>
        ))}
      </dl>
      <div className="flex flex-wrap items-start gap-2">
        <Link href={`/deals/${item.deal_id}`} className="press inline-flex h-10 items-center gap-2 rounded-full bg-black px-5 text-sm font-medium text-white shadow-md hover:bg-neutral-800">
          Open deal <ArrowRight className="size-4" />
        </Link>
        {isClosableTask(item.kind) ? <TaskActions taskId={item.ref_id} /> : <p className="self-center text-xs text-neutral-500">Done on the deal page</p>}
      </div>
    </SideDrawer>
  );
}
