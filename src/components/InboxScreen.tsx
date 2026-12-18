"use client";

import { CheckCheck } from "lucide-react";
import { useState } from "react";
import { type Deal, type InboxItem, useDeals, useInbox } from "@/lib/api/crm";
import { useOrders } from "@/lib/api/records";
import { useNow } from "@/hooks/useNow";
import { useStoredState, useUrlTab } from "@/hooks/useRemembered";
import { inboxKindLabel, inboxTabLabel, inboxTabOf, isClosableTask, markTasksDone } from "@/lib/api/tasks";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { ConfirmButton } from "@/components/ConfirmButton";
import { InboxDrawer, byUrgency, inboxColumns, inboxKey } from "@/components/InboxTable";
import { OrderHistoryList } from "@/components/records/OrderHistoryScreen";
import { PageHeader, ErrorState, LoadingState, SegmentedControl } from "@/components/ui";

const ALL = "all";
/** Bug 16: delivered orders and their messages, as the last tab of the Inbox. */
const ORDER_HISTORY = "order_history";
const FILTER_CLASS = "glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white";

type Due = "" | "overdue" | "today" | "later" | "none";
const DUE_OPTIONS: { value: Due; label: string }[] = [
  { value: "", label: "Any time" },
  { value: "overdue", label: "Overdue" },
  { value: "today", label: "Due today" },
  { value: "later", label: "Later" },
  { value: "none", label: "No deadline" },
];

/** The Inbox filters, kept in the browser after a refresh (team review, 19 Dec). */
interface InboxFilters {
  due: Due;
  deal: string;
}
const NO_FILTERS: InboxFilters = { due: "", deal: "" };

function dueGroupOf(item: InboxItem, now: number): Due {
  if (item.overdue) return "overdue";
  if (!item.due_at) return "none";
  return new Date(item.due_at).getTime() <= new Date(now).setHours(23, 59, 59, 999) ? "today" : "later";
}

const buyerOfDeal = (deal: Deal | undefined) => deal && (deal.buyer_identified ? deal.buyer_name || undefined : "Website visitor");

/**
 * §20.2 My inbox, laid out like the Catalog (team review, 19 Dec): search and filters, one table, and a click opens
 * the item in a side panel. Tasks closed by hand can be ticked and marked done together.
 */
export function InboxScreen() {
  const { data: inbox, error } = useInbox();
  const { data: delivered } = useOrders("delivered");
  const { data: deals } = useDeals();
  const now = useNow();
  const [selectedKind, setKind] = useUrlTab<string>("tab", ALL);
  const [search, setSearch] = useState("");
  const [filters, setFilters] = useStoredState<InboxFilters>("inbox.filters", NO_FILTERS);
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [chosen, setChosen] = useState<Set<string>>(new Set());

  if (error && !inbox) return <ErrorState message={error.message} />;
  if (!inbox || now === null) return <LoadingState />;

  const buyerOf = (item: InboxItem) => buyerOfDeal(deals?.find((deal) => deal.id === item.deal_id));
  const kinds = [...new Set(inbox.map((item) => inboxTabOf(item.kind)))];
  const kind = kinds.includes(selectedKind) || selectedKind === ORDER_HISTORY ? selectedKind : ALL;
  // Each tab says how many items it holds: "All (4)", "Approvals (2)".
  const countOf = (id: string) => inbox.filter((item) => inboxTabOf(item.kind) === id).length;
  const tabs = [{ id: ALL, label: `All (${inbox.length})` }, ...kinds.map((id) => ({ id, label: `${inboxTabLabel(id)} (${countOf(id)})` }))];
  const query = search.trim().toLowerCase();
  const items = inbox
    .filter((item) => kind === ALL || inboxTabOf(item.kind) === kind)
    .filter((item) => !filters.due || dueGroupOf(item, now) === filters.due)
    .filter((item) => !filters.deal || item.deal_id === filters.deal)
    .filter((item) => !query || `${item.title} ${item.title_en ?? ""} ${item.deal_number} ${buyerOf(item) ?? ""} ${inboxKindLabel(item.kind)}`.toLowerCase().includes(query))
    .sort(byUrgency);
  const dealOptions = [...new Map(inbox.map((item) => [item.deal_id, [buyerOf(item), item.deal_number].filter(Boolean).join(" · ")])).entries()].map(([value, label]) => ({ value, label }));
  const isFiltered = Boolean(filters.due || filters.deal || query);
  const openItem = inbox.find((item) => inboxKey(item) === openKey);

  // Bulk Mark done: only tasks closed by hand can be ticked.
  const closable = items.filter((item) => isClosableTask(item.kind)).map((item) => item.ref_id);
  const chosenIds = closable.filter((id) => chosen.has(id));
  const isAllChosen = closable.length > 0 && chosenIds.length === closable.length;
  const toggle = (id: string) =>
    setChosen((current) => {
      const next = new Set(current);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  const columns: Column<InboxItem>[] = [
    {
      label: "",
      cell: (item) =>
        isClosableTask(item.kind) ? (
          <input type="checkbox" checked={chosen.has(item.ref_id)} onChange={() => toggle(item.ref_id)} onClick={(event) => event.stopPropagation()} aria-label={`Select ${item.title}`} className="size-4 accent-black" />
        ) : null,
      width: "3rem",
    },
    ...inboxColumns(now, buyerOf),
  ];

  return (
    <>
      <PageHeader title="Inbox">
        <SegmentedControl options={[...tabs, { id: ORDER_HISTORY, label: `Order history (${delivered?.length ?? 0})` }]} value={kind} onChange={(next) => (setKind(next), setChosen(new Set()))} label="Type" />
      </PageHeader>
      {kind === ORDER_HISTORY ? (
        <OrderHistoryList />
      ) : (
        <>
          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" />
            <Dropdown label="Due" value={filters.due} options={DUE_OPTIONS} onChange={(due) => setFilters({ ...filters, due: due as Due })} className={`${FILTER_CLASS} ${filters.due ? "text-black" : "text-neutral-600"}`} />
            <Dropdown label="Buyer or deal" value={filters.deal} options={[{ value: "", label: "All buyers" }, ...dealOptions]} onChange={(deal) => setFilters({ ...filters, deal })} searchable className={`${FILTER_CLASS} ${filters.deal ? "text-black" : "text-neutral-600"}`} />
            {isFiltered && (
              <button type="button" onClick={() => (setFilters(NO_FILTERS), setSearch(""))} className="press h-10 rounded-full px-4 text-sm font-medium text-neutral-500 hover-white hover:text-black">
                × Clear
              </button>
            )}
          </div>
          {closable.length > 0 && (
            <div className="mb-3 flex flex-wrap items-center gap-3 px-2">
              <label className="flex cursor-pointer items-center gap-2 text-sm font-medium">
                <input type="checkbox" checked={isAllChosen} onChange={() => setChosen(isAllChosen ? new Set() : new Set(closable))} className="size-4 accent-black" /> Select all tasks
              </label>
              {chosenIds.length > 0 && (
                <ConfirmButton variant="secondary" question={`Mark ${chosenIds.length} ${chosenIds.length === 1 ? "task" : "tasks"} done?`} confirmLabel="Mark done" onConfirm={() => void markTasksDone(chosenIds).then(() => setChosen(new Set()))}>
                  <CheckCheck className="size-4" /> Mark {chosenIds.length} done
                </ConfirmButton>
              )}
            </div>
          )}
          <DataTable
            rows={items}
            columns={columns}
            rowKey={inboxKey}
            activeKey={openKey}
            onRowClick={(item) => setOpenKey(inboxKey(item))}
            minWidth={820}
            emptyText={isFiltered ? "Nothing matches" : "Nothing waiting"}
            mobileCard={(item) => (
              <>
                <p className="flex justify-between gap-3 text-sm font-semibold">
                  <span className="truncate">{item.title}</span>
                  <span className={`shrink-0 text-xs ${item.overdue ? "font-bold" : "font-medium text-neutral-500"}`}>{inboxColumns(now, buyerOf)[3].cell(item)}</span>
                </p>
                <p className="mt-0.5 truncate text-xs text-neutral-600">{[buyerOf(item), item.deal_number, inboxKindLabel(item.kind)].filter(Boolean).join(" · ")}</p>
              </>
            )}
          />
          {openItem && <InboxDrawer item={openItem} now={now} buyerName={buyerOf(openItem)} onClose={() => setOpenKey(null)} />}
        </>
      )}
    </>
  );
}
