"use client";

import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInbox } from "@/lib/api/crm";
import { useOrders } from "@/lib/api/records";
import { useNow } from "@/hooks/useNow";
import { byAttention, inboxKindLabel, inboxTabLabel, inboxTabOf, isClosableTask, isPricingNeeded } from "@/lib/api/tasks";
import { EmptyRow, InboxRow, PricingNeededAlert } from "@/components/lists";
import { SearchBox } from "@/components/DataTable";
import { TaskActions } from "@/components/TaskActions";
import { OrderHistoryList } from "@/components/records/OrderHistoryScreen";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import type { InboxItem } from "@/lib/api/crm";

const ALL = "all";
/** Bug 16: delivered orders and their messages, as the last tab of the Inbox. */
const ORDER_HISTORY = "order_history";

/** Items without Mark done (approvals, buyer requests…) are finished on the deal page: say so. */
const DonePageHint = () => <p className="text-xs text-neutral-500">Done on the deal page</p>;

/**
 * The list split by urgency, like the Overview's Follow-ups (usability review, 18 Dec), with Pricing needed as its
 * own group on top. Items keep their order inside.
 */
function groupByUrgency(allItems: InboxItem[], now: number): { title: string; items: InboxItem[] }[] {
  const endOfToday = new Date(now).setHours(23, 59, 59, 999);
  const dueMs = (item: InboxItem) => (item.due_at ? new Date(item.due_at).getTime() : null);
  const items = allItems.filter((item) => !isPricingNeeded(item.kind));
  return [
    { title: "Pricing needed", items: allItems.filter((item) => isPricingNeeded(item.kind)) },
    { title: "Overdue", items: items.filter((item) => item.overdue) },
    { title: "Due today", items: items.filter((item) => !item.overdue && dueMs(item) !== null && dueMs(item)! <= endOfToday) },
    { title: "Later", items: items.filter((item) => !item.overdue && dueMs(item) !== null && dueMs(item)! > endOfToday) },
    { title: "No deadline", items: items.filter((item) => !item.overdue && dueMs(item) === null) },
  ].filter((group) => group.items.length > 0);
}

/** §20.2 My inbox: everything waiting for this person, overdue first, then by due time. */
export function InboxScreen() {
  const { data: inbox, error } = useInbox();
  const { data: delivered } = useOrders("delivered");
  const now = useNow();
  const [selectedKind, setKind] = useState(ALL);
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
    .sort(byAttention);
  const pricingCount = inbox.filter((item) => isPricingNeeded(item.kind)).length;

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
      <div className="mb-4 space-y-3">
        {/* Buyers waiting for a price come first, as an alert (usability review, 18 Dec); a tap shows only them. */}
        <PricingNeededAlert count={pricingCount} onShow={kind === "pricing_needed" ? undefined : () => setKind("pricing_needed")} />
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
      </div>
      <section className="animate-enter panel">
        {/* A new list per tab: switching shows it at once; only an item finished in place fades out. */}
        <div key={kind} className="space-y-4 p-4 pt-5">
          {groupByUrgency(items, now).map((group) => (
            <div key={group.title}>
              <p className={`px-2 pb-2 ${CAPS_LABEL}`}>
                {group.title} · {group.items.length}
              </p>
              <ul className="space-y-2">
                <AnimatePresence initial={false}>
                  {group.items.map((item) => (
                    <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} showKind={kind === ALL || kind === inboxTabOf("final_quote_needed")} footer={isClosableTask(item.kind) ? <TaskActions taskId={item.ref_id} /> : <DonePageHint />} />
                  ))}
                </AnimatePresence>
              </ul>
            </div>
          ))}
          {items.length === 0 && <EmptyRow text={query ? "Nothing matches your search" : "Nothing waiting"} />}
        </div>
      </section>
      </>
      )}
    </>
  );
}
