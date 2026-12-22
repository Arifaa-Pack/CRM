"use client";

import { AnimatePresence } from "motion/react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isClosedStage, stageLabel } from "@/config/stages";
import type { Deal } from "@/lib/api/crm";
import { formatHour, formatRelative } from "@/lib/format";
import { DealRow, EmptyRow, Panel } from "@/components/lists";
import { TABLE_BODY, TABLE_HEAD_ROW } from "@/components/DataTable";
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
type FollowUpGroup = { title: string; items: FollowUp[]; total?: number; trailingFor: (item: FollowUp) => string; isUrgent?: boolean };

const countText = ({ items, total = items.length }: FollowUpGroup) => (total > items.length ? `${items.length} of ${total}` : items.length);

/** Tablet and laptop: each group as rows of pills. */
function Group({ group, ownerName }: { group: FollowUpGroup; ownerName: (id: string | null) => string }) {
  const { title, items, trailingFor, isUrgent = false } = group;
  if (!items.length) return null;
  return (
    <div className="px-4 pb-3">
      <p className={`px-2 pb-2 ${CAPS_LABEL}`}>
        {title} · {countText(group)}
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

/** Team review (22 Dec): on a phone one real table (deal, when, stage, owner), each group a heading row, so the columns line up. */
function PhoneTable({ groups, ownerName }: { groups: FollowUpGroup[]; ownerName: (id: string | null) => string }) {
  const router = useRouter();
  return (
    // Deal and When stay on one line; Stage and Owner may wrap, so all four columns fit a phone without scrolling.
    <div className="scroll-thin overflow-x-auto px-2 pb-3">
      <table className="w-full text-sm wrap-normal">
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            {["Deal", "When", "Stage", "Owner"].map((heading) => (
              <th key={heading} scope="col" className="px-2 py-2 whitespace-nowrap">
                {heading}
              </th>
            ))}
          </tr>
        </thead>
        {groups.map((group) =>
          group.items.length ? (
            <tbody key={group.title} className={TABLE_BODY}>
              <tr>
                <td colSpan={4} className={`px-2 pt-3 pb-1.5 whitespace-nowrap ${CAPS_LABEL}`}>
                  {group.title} · {countText(group)}
                </td>
              </tr>
              {group.items.map((item) => (
                <tr key={item.deal.id} onClick={() => router.push(`/deals/${item.deal.id}`)} className="cursor-pointer">
                  <td className="px-2 py-2.5 font-semibold whitespace-nowrap">
                    <Link href={`/deals/${item.deal.id}`} onClick={(event) => event.stopPropagation()}>
                      {item.deal.number}
                    </Link>
                  </td>
                  <td className={`px-2 py-2.5 whitespace-nowrap tabular-nums ${group.isUrgent ? "font-bold text-black" : "font-medium"}`}>{group.trailingFor(item)}</td>
                  <td className="px-2 py-2.5 font-medium">{stageLabel(item.deal.stage)}</td>
                  <td className="px-2 py-2.5 font-medium">{ownerName(item.deal.owner_user_id)}</td>
                </tr>
              ))}
            </tbody>
          ) : null,
        )}
      </table>
    </div>
  );
}

export function FollowUpsPanel({ deals, now, ownerName, index }: { deals: Deal[]; now: number; ownerName: (id: string | null) => string; index: number }) {
  const { overdue, today, upcoming, upcomingTotal } = groupFollowUps(deals, now);
  const relative = ({ deal }: FollowUp) => formatRelative(deal.next_action_at!, now);
  const groups: FollowUpGroup[] = [
    { title: "Overdue", items: overdue, isUrgent: true, trailingFor: (item) => `${relative(item).replace(" ago", "")} overdue` },
    { title: "Today", items: today, trailingFor: ({ dueMs }) => formatHour(dueMs) },
    { title: "Upcoming", items: upcoming, total: upcomingTotal, trailingFor: relative },
  ];
  const isEmpty = !overdue.length && !today.length && !upcoming.length;
  return (
    <Panel title="Follow-ups" index={index}>
      <div className="hidden sm:block">
        {groups.map((group) => (
          <Group key={group.title} group={group} ownerName={ownerName} />
        ))}
      </div>
      {!isEmpty && (
        <div className="sm:hidden">
          <PhoneTable groups={groups} ownerName={ownerName} />
        </div>
      )}
      {isEmpty && <EmptyRow text="No follow-ups planned" />}
    </Panel>
  );
}
