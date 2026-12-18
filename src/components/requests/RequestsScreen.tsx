"use client";

import { CircleCheck } from "lucide-react";
import { useState } from "react";
import { type ChangeRequest, type RequestStatus, useChangeRequests } from "@/lib/api/change-requests";
import { useDeals } from "@/lib/api/crm";
import { humanize } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useStoredState, useUrlTab } from "@/hooks/useRemembered";
import { RequestCard } from "@/components/requests/RequestCard";
import { SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { Pagination, usePaging } from "@/components/Pagination";
import { ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

const TAB_LABEL: Record<RequestStatus, string> = { open: "Open", closed: "Closed" };
const FILTER_CLASS = "glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white";

/** The Requests filters, kept in the browser after a refresh (team review, 18 Dec). */
interface RequestFilters {
  type: string;
  owner: string;
  escalated: "" | "yes";
  deal: string;
}
const NO_FILTERS: RequestFilters = { type: "", owner: "", escalated: "", deal: "" };

/** Overdue and soonest due first (team review, 18 Dec, item 63). */
const byDue = (a: ChangeRequest, b: ChangeRequest) => a.sla_due_at.localeCompare(b.sla_due_at);

/** §13: every change request the buyer made, open ones overdue first; search, filters and pages. */
export function RequestsScreen() {
  const [status, setStatus] = useUrlTab<RequestStatus>("tab", "open", ["open", "closed"]);
  const { data: requests, error } = useChangeRequests(status);
  const { data: deals } = useDeals();
  const { nameOf } = useStaffNames();
  const [search, setSearch] = useState("");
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
    .filter((request) => !filters.escalated || Boolean(request.escalated_at))
    .filter((request) => !filters.deal || request.deal_id === filters.deal)
    .filter((request) => !query || `${request.buyer_text} ${request.buyer_text_en ?? ""} ${humanize(request.type)} ${dealOf(request.deal_id)?.number ?? ""} ${buyerOf(request.deal_id) ?? ""}`.toLowerCase().includes(query))
    .sort(status === "open" ? byDue : (a, b) => b.created_at.localeCompare(a.created_at));
  const paging = usePaging(shown, 10);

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

  return (
    <>
      <PageHeader title="Requests">
        <SegmentedControl options={tabs} value={status} onChange={setStatus} label="Status" />
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search requests" />
        <Dropdown label="Type" value={filters.type} options={[{ value: "", label: "All types" }, ...types.map((type) => ({ value: type, label: humanize(type) }))]} onChange={setFilter("type")} className={FILTER_CLASS} />
        <Dropdown label="Handled by" value={filters.owner} options={[{ value: "", label: "Everyone" }, ...owners.map((id) => ({ value: id, label: nameOf(id) }))]} onChange={setFilter("owner")} className={FILTER_CLASS} />
        <Dropdown label="Deal" value={filters.deal} options={[{ value: "", label: "All deals" }, ...dealIds.map((id) => ({ value: id, label: [buyerOf(id), dealOf(id)?.number].filter(Boolean).join(" · ") || "Deal" }))]} onChange={setFilter("deal")} className={FILTER_CLASS} />
        <button type="button" aria-pressed={Boolean(filters.escalated)} onClick={() => setFilter("escalated")(filters.escalated ? "" : "yes")} className={`press h-10 rounded-full px-4 text-sm font-semibold shadow-sm transition-colors ${filters.escalated ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}>
          Escalated
        </button>
        {isFiltered && (
          <button type="button" onClick={() => (setFilters(NO_FILTERS), setSearch(""))} className="press h-10 rounded-full px-4 text-sm font-medium text-neutral-500 hover-white hover:text-black">
            Clear
          </button>
        )}
      </div>

      {error && !requests ? (
        <ErrorState message={error.message} />
      ) : !requests ? (
        <LoadingState />
      ) : shown.length === 0 ? (
        <div className="animate-enter panel flex flex-col items-center py-16 text-center">
          <CircleCheck className="size-6 text-neutral-400" />
          <p className="mt-3 font-medium">{isFiltered ? "Nothing matches" : `No ${status} requests`}</p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {paging.pageItems.map((request, index) => (
              <RequestCard key={request.id} request={request} dealNumber={dealOf(request.deal_id)?.number} buyerName={buyerOf(request.deal_id)} index={index} />
            ))}
          </div>
          <Pagination {...paging} />
        </>
      )}
    </>
  );
}
