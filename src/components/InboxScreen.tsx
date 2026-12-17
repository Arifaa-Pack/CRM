"use client";

import { Search } from "lucide-react";
import { AnimatePresence } from "motion/react";
import { useState } from "react";
import { useInbox } from "@/lib/api/crm";
import { useOrders } from "@/lib/api/records";
import { useNow } from "@/hooks/useNow";
import { inboxKindLabel, inboxTabLabel, inboxTabOf, isClosableTask } from "@/lib/api/tasks";
import { EmptyRow, InboxRow } from "@/components/lists";
import { TaskActions } from "@/components/TaskActions";
import { OrderHistoryList } from "@/components/records/OrderHistoryScreen";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

const ALL = "all";
/** Bug 16: delivered orders and their messages, as the last tab of the Inbox. */
const ORDER_HISTORY = "order_history";

/** Items without Mark done (approvals, buyer requests…) are finished on the deal page: say so. */
const DonePageHint = () => <p className="text-xs text-neutral-500">Done on the deal page</p>;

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
    .sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));
  const overdueCount = inbox.filter((item) => item.overdue).length;

  return (
    <>
      <PageHeader title="Inbox" subtitle={overdueCount > 0 ? `${inbox.length} waiting · ${overdueCount} overdue` : `${inbox.length} waiting`}>
        <SegmentedControl options={[...tabs, { id: ORDER_HISTORY, label: `Order history (${delivered?.length ?? 0})` }]} value={kind} onChange={setKind} label="Type" />
      </PageHeader>
      {kind === ORDER_HISTORY ? (
        <OrderHistoryList />
      ) : (
      <section className="animate-enter panel p-4">
        <label className="relative mb-3 block sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-4 size-4 -translate-y-1/2 text-neutral-400" />
          <input
            type="search"
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Search by deal or task"
            className="glass h-10 w-full rounded-full pr-4 pl-10 text-sm shadow-sm outline-none placeholder:text-neutral-400 hover:bg-white focus:border-black"
          />
        </label>
        {/* A new list per tab: switching shows it at once; only an item finished in place fades out. */}
        <ul key={kind} className="space-y-2">
          <AnimatePresence initial={false}>
            {items.map((item) => (
              <InboxRow key={`${item.kind}-${item.ref_id}`} item={item} now={now} showKind={kind === ALL || kind === inboxTabOf("final_quote_needed")} footer={isClosableTask(item.kind) ? <TaskActions taskId={item.ref_id} /> : <DonePageHint />} />
            ))}
          </AnimatePresence>
        </ul>
        {items.length === 0 && <EmptyRow text={query ? "Nothing matches your search" : "Nothing waiting"} />}
      </section>
      )}
    </>
  );
}
