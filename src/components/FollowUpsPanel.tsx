"use client";

import { AnimatePresence } from "motion/react";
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
  return (
    <div className="px-4 pb-3">
      <p className={`px-2 pb-2 ${CAPS_LABEL}`}>
        {title} · {total > items.length ? `${items.length} of ${total}` : items.length}
      </p>
      <ul className="space-y-2">
        <AnimatePresence initial={false}>
          {items.map((item) => (
            <DealRow key={item.deal.id} href={`/deals/${item.deal.id}`} title={item.deal.number} detail={`${stageLabel(item.deal.stage)} · ${ownerName(item.deal.owner_user_id)}`} trailing={trailingFor(item)} isUrgent={isUrgent} />
          ))}
        </AnimatePresence>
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
