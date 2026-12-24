"use client";

import { useState } from "react";
import { type ChangeRequest, type RequestStatus, useChangeRequests } from "@/lib/api/change-requests";
import { useDeals } from "@/lib/api/crm";
import { formatRelative, humanize } from "@/lib/format";
import { useNow } from "@/hooks/useNow";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useStoredState, useUrlTab } from "@/hooks/useRemembered";
import { RequestCard } from "@/components/requests/RequestCard";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { SideDrawer } from "@/components/SideDrawer";
import { Dropdown } from "@/components/Dropdown";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { FiltersButton, PHONE_FILTER, PHONE_FILTER_GRID } from "@/components/pipeline/PipelineToolbar";

const TAB_LABEL: Record<RequestStatus, string> = { open: "Open", closed: "Closed" };
const FILTER_CLASS = `glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${PHONE_FILTER}`;

/** The Requests filters, kept in the browser after a refresh (team review, 18 Dec). */
interface RequestFilters {
  type: string;
  owner: string;
  deal: string;
}
const NO_FILTERS: RequestFilters = { type: "", owner: "", deal: "" };

/** Overdue and soonest due first (team review, 18 Dec, item 63). */
// Team review (19 Dec): the latest due time first, like every time list.
const byDue = (a: ChangeRequest, b: ChangeRequest) => b.sla_due_at.localeCompare(a.sla_due_at);

/**
 * §13: every change request the buyer made, open ones overdue first. Laid out like the Catalog (team review, 19 Dec):
 * search and filters, one table, and a click opens the request in a side panel.
 */
export function RequestsScreen() {
  const [status, setStatus] = useUrlTab<RequestStatus>("tab", "open", ["open", "closed"]);
  const { data: requests, error } = useChangeRequests(status);
  const { data: deals } = useDeals();
  const { nameOf } = useStaffNames();
  const now = useNow();
  const [openId, setOpenId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  const [filters, setFilters] = useStoredState<RequestFilters>("requests.filters", NO_FILTERS);
  const dealOf = (dealId: string) => deals?.find((deal) => deal.id === dealId);
  const buyerOf = (dealId: string) => {
    const deal = dealOf(dealId);
    return deal ? (deal.buyer_identified ? deal.buyer_name || "Buyer" : "Website visitor") : undefined;
  };

  const query = search.trim().toLowerCase();
  const shown = (requests ?? [])
    .filter((request) => !filters.type || request.type === filters.type)
    .filter((request) => !filters.owner || request.assigned_to === filters.owner)
    .filter((request) => !filters.deal || request.deal_id === filters.deal)
    .filter((request) => !query || `${request.buyer_text} ${request.buyer_text_en ?? ""} ${humanize(request.type)} ${dealOf(request.deal_id)?.number ?? ""} ${buyerOf(request.deal_id) ?? ""}`.toLowerCase().includes(query))
    .sort(status === "open" ? byDue : (a, b) => b.created_at.localeCompare(a.created_at));

  // Only the shown tab is loaded, so a tab's count appears once it has been opened (no extra call for the other).
  const [counts, setCounts] = useState<Partial<Record<RequestStatus, number>>>({});
  if (requests && counts[status] !== requests.length) setCounts({ ...counts, [status]: requests.length });
  const tabs = (Object.keys(TAB_LABEL) as RequestStatus[]).map((id) => ({ id, label: counts[id] === undefined ? TAB_LABEL[id] : `${TAB_LABEL[id]} (${counts[id]})` }));

  const unique = (values: (string | null)[]) => [...new Set(values.filter((value): value is string => Boolean(value)))];
  const types = unique((requests ?? []).map((request) => request.type));
  const owners = unique((requests ?? []).map((request) => request.assigned_to));
  const dealIds = unique((requests ?? []).map((request) => request.deal_id));
  const setFilter = (key: keyof RequestFilters) => (value: string) => setFilters({ ...filters, [key]: value });
  const isFiltered = Object.values(filters).some(Boolean) || Boolean(query);

  const buyerLine = (request: ChangeRequest) => [buyerOf(request.deal_id), dealOf(request.deal_id)?.number].filter(Boolean).join(" · ") || "Deal";
  const isOverdue = (request: ChangeRequest) => request.status === "open" && now !== null && new Date(request.sla_due_at).getTime() < now;
  const dueOf = (request: ChangeRequest) => {
    if (request.status !== "open" || now === null) return humanize(request.status);
    return isOverdue(request) ? `${formatRelative(request.sla_due_at, now).replace(" ago", "")} overdue` : `Due ${formatRelative(request.sla_due_at, now)}`;
  };
  const columns: Column<ChangeRequest>[] = [
    // Team review (21 Dec): one line per cell, no grey lines under them.
    { label: "Request", cell: (request) => humanize(request.type), width: "34%" },
    { label: "Buyer", cell: buyerLine, width: "22%" },
    { label: "Handled by", cell: (request) => (request.assigned_to ? nameOf(request.assigned_to) : "—"), width: "18%" },
    { label: status === "open" ? "Due" : "Status", cell: (request) => <span className={isOverdue(request) ? "font-semibold" : ""}>{dueOf(request)}</span>, width: "14%" },
    { label: "Asked", cell: (request) => (now === null ? "" : formatRelative(request.created_at, now)), width: "12%" },
  ];
  const openRequest = requests?.find((request) => request.id === openId);
  const filterCount = Object.values(filters).filter(Boolean).length;

  const pickers = (
    <>
      <Dropdown label="Type" value={filters.type} options={[{ value: "", label: "All types" }, ...types.map((type) => ({ value: type, label: humanize(type) }))]} onChange={setFilter("type")} className={FILTER_CLASS} />
      <Dropdown label="Handled by" value={filters.owner} options={[{ value: "", label: "Everyone" }, ...owners.map((id) => ({ value: id, label: nameOf(id) }))]} onChange={setFilter("owner")} className={FILTER_CLASS} />
      <Dropdown label="Deal" value={filters.deal} options={[{ value: "", label: "All deals" }, ...dealIds.map((id) => ({ value: id, label: [buyerOf(id), dealOf(id)?.number].filter(Boolean).join(" · ") || "Deal" }))]} onChange={setFilter("deal")} className={FILTER_CLASS} />
      {/* Team review (21 Dec): no Escalated filter. */}
      {isFiltered && (
        <button type="button" onClick={() => (setFilters(NO_FILTERS), setSearch(""))} className="press h-10 rounded-full px-4 text-sm font-medium text-neutral-500 hover-white hover:text-black">
          Clear
        </button>
      )}
    </>
  );

  return (
    <>
      <PageHeader title="Requests">
        {/* Phone and tablet (team review, 22 Dec): Open / Closed move to the chips line above the table. */}
        <div className="hidden lg:block">
          <SegmentedControl options={tabs} value={status} onChange={setStatus} label="Status" />
        </div>
      </PageHeader>

      <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        {pickers}
      </div>
      {/* Phone and tablet (team review, 22 Dec): Open / Closed chips, the filter icon in the right corner; a tap shows the filters. */}
      <div className="mb-4 lg:hidden">
        <div className="flex items-center gap-2">
          <div className="min-w-0 flex-1">
            <SegmentedControl options={tabs} value={status} onChange={setStatus} label="Status" phoneChips />
          </div>
          <FiltersButton isOpen={areFiltersOpen} count={filterCount} onToggle={() => setAreFiltersOpen((open) => !open)} />
        </div>
        {areFiltersOpen && <div className={`animate-enter mt-2 ${PHONE_FILTER_GRID}`}>{pickers}</div>}
      </div>

      {error && !requests ? (
        <ErrorState message={error.message} />
      ) : !requests ? (
        <LoadingState />
      ) : (
        <DataTable phoneSearch={{ value: search, onChange: setSearch }}
          rows={shown}
          columns={columns}
          rowKey={(request) => request.id}
          activeKey={openId}
          onRowClick={(request) => setOpenId(request.id)}
          minWidth={820}
          emptyText={isFiltered ? "Nothing matches" : `No ${status} requests`}
          phoneOpenLabel="Open request"
          mobileCard={(request) => (
            <>
              <p className="flex justify-between gap-3 text-sm font-semibold">
                <span className="truncate">{humanize(request.type)}</span>
                <span className="shrink-0">{dueOf(request)}</span>
              </p>
              <p className="mt-0.5 truncate text-xs text-neutral-600">{buyerLine(request)}</p>
            </>
          )}
        />
      )}

      {openRequest && (
        <SideDrawer title={humanize(openRequest.type)} subtitle={buyerLine(openRequest)} onClose={() => setOpenId(null)}>
          <RequestCard request={openRequest} dealNumber={dealOf(openRequest.deal_id)?.number} buyerName={buyerOf(openRequest.deal_id)} isPage inDrawer />
        </SideDrawer>
      )}
    </>
  );
}
