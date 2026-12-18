"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { CheckCheck } from "lucide-react";
import { type Deal, useDeals, useInbox } from "@/lib/api/crm";
import { useOrders } from "@/lib/api/records";
import { useNow } from "@/hooks/useNow";
import { inboxKindLabel, inboxTabLabel, inboxTabOf, isClosableTask, markTasksDone } from "@/lib/api/tasks";
import { ConfirmButton } from "@/components/ConfirmButton";
import { EmptyRow, InboxRow } from "@/components/lists";
import { SearchBox } from "@/components/DataTable";
import { TaskActions } from "@/components/TaskActions";
import { OrderHistoryList } from "@/components/records/OrderHistoryScreen";
import { Pagination, usePaging } from "@/components/Pagination";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import type { InboxItem } from "@/lib/api/crm";
import { useUrlTab } from "@/hooks/useRemembered";

const ALL = "all";
/** Bug 16: delivered orders and their messages, as the last tab of the Inbox. */
const ORDER_HISTORY = "order_history";

/** Items without Mark done (approvals, buyer requests…) are finished on the deal page: say so. */
const DonePageHint = () => <p className="text-xs text-neutral-500">Done on the deal page</p>;

/** The list split by urgency, like the Overview's Follow-ups (usability review, 18 Dec). Items keep their order inside. */
function groupByUrgency(items: InboxItem[], now: number): { title: string; items: InboxItem[] }[] {
  const endOfToday = new Date(now).setHours(23, 59, 59, 999);
  const dueMs = (item: InboxItem) => (item.due_at ? new Date(item.due_at).getTime() : null);
  return [
    { title: "Overdue", items: items.filter((item) => item.overdue) },
    { title: "Due today", items: items.filter((item) => !item.overdue && dueMs(item) !== null && dueMs(item)! <= endOfToday) },
    { title: "Later", items: items.filter((item) => !item.overdue && dueMs(item) !== null && dueMs(item)! > endOfToday) },
    { title: "No deadline", items: items.filter((item) => !item.overdue && dueMs(item) === null) },
  ].filter((group) => group.items.length > 0);
}

/** One page of the list, grouped by urgency, with ‹ 1 2 3 › page tabs under the card. */
const buyerOf = (deal: Deal | undefined) => deal && (deal.buyer_identified ? deal.buyer_name || undefined : "Website visitor");

function InboxItems({ items, now, showKind, emptyText }: { items: InboxItem[]; now: number; showKind: boolean; emptyText: string }) {
  const paging = usePaging(items);
  const { data: deals } = useDeals();
  // Team review (18 Dec): tick several tasks and mark them done together (only tasks closed by hand can be ticked).
  const [chosen, setChosen] = useState<Set<string>>(new Set());
  const closableOnPage = paging.pageItems.filter((item) => isClosableTask(item.kind)).map((item) => item.ref_id);
  const chosenIds = [...chosen].filter((id) => items.some((item) => item.ref_id === id && isClosableTask(item.kind)));
  const isAllChosen = closableOnPage.length > 0 && closableOnPage.every((id) => chosen.has(id));
  const toggle = (id: string) => setChosen((current) => {
    const next = new Set(current);
    if (next.has(id)) next.delete(id);
    else next.add(id);
    return next;
  });
  const toggleAll = () => setChosen((current) => {
    const next = new Set(current);
    closableOnPage.forEach((id) => (isAllChosen ? next.delete(id) : next.add(id)));
    return next;
  });
  return (
    <>
      <section className="animate-enter panel">
        <div className="space-y-4 p-4 pt-5">
          {closableOnPage.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 px-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={isAllChosen} onChange={toggleAll} className="size-4 accent-black" /> Select all on this page
              </label>
              {chosenIds.length > 0 && (
                <ConfirmButton
                  variant="secondary"
                  question={`Mark ${chosenIds.length} ${chosenIds.length === 1 ? "task" : "tasks"} done?`}
                  confirmLabel="Mark done"
                  onConfirm={() => void markTasksDone(chosenIds).then(() => setChosen(new Set()))}
                >
                  <CheckCheck className="size-4" /> Mark {chosenIds.length} done
                </ConfirmButton>
              )}
            </div>
          )}
          {groupByUrgency(paging.pageItems, now).map((group) => (
            <div key={group.title}>
              <p className={`px-2 pb-2 ${CAPS_LABEL}`}>
                {group.title} · {group.items.length}
              </p>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {group.items.map((item) => (
                    <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} buyerName={buyerOf(deals?.find((deal) => deal.id === item.deal_id))} showKind={showKind} footer={
                        isClosableTask(item.kind) ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <label className="flex cursor-pointer items-center gap-2 text-xs font-medium text-neutral-600">
                              <input type="checkbox" checked={chosen.has(item.ref_id)} onChange={() => toggle(item.ref_id)} className="size-4 accent-black" aria-label={`Select ${item.title}`} /> Select
                            </label>
                            <TaskActions taskId={item.ref_id} />
                          </div>
                        ) : (
                          <DonePageHint />
                        )
                      } />
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          ))}
          {items.length === 0 && <EmptyRow text={emptyText} />}
        </div>
      </section>
      <Pagination {...paging} />
    </>
  );
}

/** §20.2 My inbox: everything waiting for this person, overdue first, then by due time. */
export function InboxScreen() {
  const { data: inbox, error } = useInbox();
  const { data: delivered } = useOrders("delivered");
  const now = useNow();
  const [selectedKind, setKind] = useUrlTab<string>("tab", ALL);
  const [search, setSearch] = useState("");

  if (error && !inbox) return <ErrorState message={error.message} />;
  if (!inbox || now === null) return <LoadingState />;

  const kinds = [...new Set(inbox.map((item) => inboxTabOf(item.kind)))];
  const kind = kinds.includes(selectedKind) || selectedKind === ORDER_HISTORY ? selectedKind : ALL;
  // Each tab says how many items it holds: "All (4)", "Approvals (2)".
  const countOf = (id: string) => inbox.filter((item) => inboxTabOf(item.kind) === id).length;
  const tabs = [{ id: ALL, label: `All (${inbox.length})` }, ...kinds.map((id) => ({ id, label: `${inboxTabLabel(id)} (${countOf(id)})` }))];
  const query = search.trim().toLowerCase();
  const items = inbox
    .filter((item) => kind === ALL || inboxTabOf(item.kind) === kind)
    .filter((item) => !query || `${item.title} ${item.deal_number} ${inboxKindLabel(item.kind)}`.toLowerCase().includes(query))
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));

  return (
    <>
      <PageHeader title="Inbox">
        <SegmentedControl options={[...tabs, { id: ORDER_HISTORY, label: `Order history (${delivered?.length ?? 0})` }]} value={kind} onChange={setKind} label="Type" />
      </PageHeader>
      {kind === ORDER_HISTORY ? (
        <OrderHistoryList />
      ) : (
      // The same card as the Overview's lists: the rows grouped by urgency under bold capitals headings.
      <>
      {/* The search sits above the card, like on Contacts, Catalog and Inventory (usability review, 18 Dec). */}
      <div className="mb-4">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
      </div>
      {/* A new list per tab: switching shows it at once, on page 1. */}
      <InboxItems key={kind} items={items} now={now} showKind={kind === ALL || kind === inboxTabOf("final_quote_needed")} emptyText={query ? "Nothing matches your search" : "Nothing waiting"} />
      </>
      )}
    </>
  );
}
