"use client";

import { AnimatePresence } from "motion/react";
import { useOpenRow } from "@/components/PhoneAccordion";
import { PhoneDealRow } from "@/components/pipeline/PhoneDealRow";
import { useState } from "react";
import { isClosedStage, stageLabel } from "@/config/stages";
import type { Deal } from "@/lib/api/crm";
import { formatHour, formatRelative } from "@/lib/format";
import { DealRow, EmptyRow, Panel } from "@/components/lists";
import { SearchBox, TABLE_BODY } from "@/components/DataTable";
import { Pagination, usePaging } from "@/components/Pagination";
import { CAPS_LABEL } from "@/components/ui";

const UPCOMING_LIMIT = 5;
/** Phone and tablet (team, 24 Dec): six follow-ups a page, with page tabs (1 2 3) instead of "See all". */
const PHONE_PAGE_SIZE = 6;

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
    allUpcoming: due.filter(({ dueMs }) => dueMs > endOfToday),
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

/**
 * Phone and tablet (team review, 22 Dec): like the Waiting for you list, only the buyer under each group heading; a
 * tap opens the deal. The deal list has no company name, so the buyer's name shows (the deal number when unknown).
 */
function PhoneList({ groups, now }: { groups: FollowUpGroup[]; now: number }) {
  const openRow = useOpenRow();
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  // One list across the groups, so the pages run on from Overdue to Today to Upcoming; each page keeps the headings.
  const rows = groups.flatMap((group) => group.items.filter(({ deal }) => !needle || `${deal.buyer_name ?? ""} ${deal.number}`.toLowerCase().includes(needle)).map((item) => ({ group, item })));
  const paging = usePaging(rows, PHONE_PAGE_SIZE);
  const pageGroups = groups.map((group) => ({ group, items: paging.pageItems.filter((row) => row.group === group).map((row) => row.item) })).filter(({ items }) => items.length);
  return (
    <div className="px-2 pb-3">
      <div className="px-3 pb-1">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" small keepOnPhone />
      </div>
      {needle && rows.length === 0 && <p className="px-3 py-3 text-sm text-neutral-500">Nothing matches</p>}
      {pageGroups.map(({ group, items }) => (
        <div key={group.title}>
          <p className={`px-3 pt-3 pb-1 ${CAPS_LABEL}`}>
            {group.title} · {rows.filter((row) => row.group === group).length}
          </p>
          <ul className={TABLE_BODY}>
            {items.map((item) => (
              <li key={item.deal.id}>
                {/* Team review (23 Dec): the same row as Leads: a tap opens it under the row, with Open deal. */}
                <PhoneDealRow deal={item.deal} now={now} isOpen={openRow.openKey === item.deal.id} onToggle={() => openRow.toggle(item.deal.id)} />
              </li>
            ))}
          </ul>
        </div>
      ))}
      <Pagination {...paging} />
    </div>
  );
}

export function FollowUpsPanel({ deals, now, ownerName, index }: { deals: Deal[]; now: number; ownerName: (id: string | null) => string; index: number }) {
  const { overdue, today, upcoming, upcomingTotal, allUpcoming } = groupFollowUps(deals, now);
  const relative = ({ deal }: FollowUp) => formatRelative(deal.next_action_at!, now);
  const groups: FollowUpGroup[] = [
    { title: "Overdue", items: overdue, isUrgent: true, trailingFor: (item) => `${relative(item).replace(" ago", "")} overdue` },
    { title: "Today", items: today, trailingFor: ({ dueMs }) => formatHour(dueMs) },
    { title: "Upcoming", items: upcoming, total: upcomingTotal, trailingFor: relative },
  ];
  const isEmpty = !overdue.length && !today.length && !upcoming.length;
  return (
    <Panel title="Follow-ups" index={index}>
      <div className="hidden lg:block">
        {groups.map((group) => (
          <Group key={group.title} group={group} ownerName={ownerName} />
        ))}
      </div>
      {!isEmpty && (
        <div className="lg:hidden">
          <PhoneList groups={groups.map((group) => (group.title === "Upcoming" ? { ...group, items: allUpcoming } : group))} now={now} />
        </div>
      )}
      {isEmpty && <EmptyRow text="No follow-ups planned" />}
    </Panel>
  );
}
