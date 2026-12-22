"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { isClosedStage, stageLabel } from "@/config/stages";
import type { Deal } from "@/lib/api/crm";
import { formatHour, formatRelative } from "@/lib/format";
import { DealRow, EmptyRow, Panel } from "@/components/lists";
import { CAPS_LABEL } from "@/components/ui";

const UPCOMING_LIMIT = 5;

/** Open deals with a next action, split the way the spec asks: overdue, today, upcoming. */
export function groupFollowUps(deals: Deal[], now: number) {
  const endOfToday = new Date(now).setHours(23, 59, 59, 999);
  const due = deals
    .filter((deal) => deal.next_action_at && !isClosedStage(deal.stage))
    .map((deal) => ({ deal, dueMs: new Date(deal.next_action_at!).getTime() }))
    .sort((a, b) => a.dueMs - b.dueMs);
  return {
    overdue: due.filter(({ dueMs }) => dueMs < now),
    today: due.filter(({ dueMs }) => dueMs >= now && dueMs <= endOfToday),
    upcoming: due.filter(({ dueMs }) => dueMs > endOfToday).slice(0, UPCOMING_LIMIT),
    upcomingTotal: due.filter(({ dueMs }) => dueMs > endOfToday).length,
  };
}

type FollowUp = ReturnType<typeof groupFollowUps>["overdue"][number];

function Group({ title, items, total = items.length, ownerName, trailingFor, isUrgent = false }: { title: string; items: FollowUp[]; total?: number; ownerName: (id: string | null) => string; trailingFor: (item: FollowUp) => string; isUrgent?: boolean }) {
  if (!items.length) return null;
  const detailOf = (item: FollowUp) => `${stageLabel(item.deal.stage)} · ${ownerName(item.deal.owner_user_id)}`;
  return (
    <div className="px-4 pb-3">
      <p className={`px-2 pb-2 ${CAPS_LABEL}`}>
        {title} · {total > items.length ? `${items.length} of ${total}` : items.length}
      </p>
      <ul className="hidden space-y-2 sm:block">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <DealRow key={item.deal.id} href={`/deals/${item.deal.id}`} title={item.deal.number} detail={detailOf(item)} trailing={trailingFor(item)} isUrgent={isUrgent} />
          ))}
        </AnimatePresence>
      </ul>
      {/* Team review (22 Dec): on a phone the rows read like a table (deal on the left, when on the right), not pills
          with an empty right side. */}
      <ul className="divide-y divide-dashed divide-neutral-200 sm:hidden">
        {items.map((item) => (
          <li key={item.deal.id}>
            <Link href={`/deals/${item.deal.id}`} className="flex items-start justify-between gap-3 px-2 py-2.5">
              <span className="min-w-0">
                <span className="block text-sm font-semibold">{item.deal.number}</span>
                <span className="block text-xs font-medium wrap-break-word text-neutral-600">{detailOf(item)}</span>
              </span>
              <span className={`shrink-0 text-xs tabular-nums ${isUrgent ? "font-bold text-black" : "font-semibold text-neutral-600"}`}>{trailingFor(item)}</span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}

export function FollowUpsPanel({ deals, now, ownerName, index }: { deals: Deal[]; now: number; ownerName: (id: string | null) => string; index: number }) {
  const { overdue, today, upcoming, upcomingTotal } = groupFollowUps(deals, now);
  const relative = ({ deal }: FollowUp) => formatRelative(deal.next_action_at!, now);
  return (
    <Panel title="Follow-ups" index={index}>
      <Group title="Overdue" items={overdue} ownerName={ownerName} isUrgent trailingFor={(item) => `${relative(item).replace(" ago", "")} overdue`} />
      <Group title="Today" items={today} ownerName={ownerName} trailingFor={({ dueMs }) => formatHour(dueMs)} />
      <Group title="Upcoming" items={upcoming} total={upcomingTotal} ownerName={ownerName} trailingFor={relative} />
      {!overdue.length && !today.length && !upcoming.length && <EmptyRow text="No follow-ups planned" />}
    </Panel>
  );
}
