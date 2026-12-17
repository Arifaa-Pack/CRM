"use client";

import { Plus, SearchX } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
import { isClosedStage } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import { useProducts } from "@/lib/api/catalogue";
import { useRequestsByDeal } from "@/lib/api/change-requests";
import { type Deal, type DealFilters, hasAcceptedQuote, moveDeal, useBuyers, useFilteredDeals } from "@/lib/api/crm";
import { EMPTY_FILTERS, type PipelineFilters, applyFilters, filterBuyerCards, moveBlockedReason } from "@/lib/pipeline-cards";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { showToast } from "@/components/Toaster";
import { ExportButtons } from "@/components/ExportButtons";
import { BuyerBoard } from "@/components/pipeline/BuyerBoard";
import { KanbanBoard } from "@/components/pipeline/KanbanBoard";
import { NewDealForm } from "@/components/pipeline/NewDealForm";
import { PipelineTable } from "@/components/pipeline/PipelineTable";
import { EMPTY_SERVER_FILTERS, type PipelineView, PipelineToolbar, type ServerFilters, ViewToggle } from "@/components/pipeline/PipelineToolbar";
import { Button, ErrorState, LoadingState, PageHeader } from "@/components/ui";

/** The backend's query for the toolbar's server filters; unset ones are left out. */
function toDealFilters(server: ServerFilters, ownerId: string): DealFilters {
  return {
    owner_user_id: ownerId || undefined,
    country: server.country.length === 2 ? server.country : undefined,
    product_id: server.productId || undefined,
    min_value_aed: server.minValue || undefined,
    max_value_aed: server.maxValue || undefined,
    unassigned: server.unassigned || undefined,
    escalated: server.escalated || undefined,
    opted_out: server.optedOut || undefined,
  };
}

/** The last search, filters and view, so they are still set when the person comes back to the Pipeline (until a reload). */
// #180 (16 Dec): the pipeline shows the buyer first
const remembered: { filters: PipelineFilters; server: ServerFilters; view: PipelineView } = { filters: EMPTY_FILTERS, server: EMPTY_SERVER_FILTERS, view: "BUYERS" };

/** useState that also keeps its value in `remembered`. */
function useRemembered<K extends keyof typeof remembered>(key: K) {
  const [value, setValue] = useState(remembered[key]);
  const update = (next: (typeof remembered)[K]) => {
    remembered[key] = next;
    setValue(next);
  };
  return [value, update] as const;
}

export function PipelineScreen() {
  const { role } = useSession();
  const { nameOf, staff } = useStaffNames();
  const { data: products } = useProducts();
  const [savedFilters, setFilters] = useRemembered("filters");
  const [serverFilters, setServerFilters] = useRemembered("server");
  const [view, setView] = useRemembered("view");
  // Kept here, not in the toolbar: a filter change reloads the deals, and the toolbar is re-created after that.
  const [areFiltersOpen, setFiltersOpen] = useState(false);
  const [isAddingDeal, setIsAddingDeal] = useState(false);

  // A sales person only sees their own deals, so the owner filter is for the roles that see everyone's.
  const canFilterByOwner = can(role, "SEE_ALL_DEALS");
  const filters = canFilterByOwner ? savedFilters : { ...savedFilters, ownerId: "" };
  const dealFilters = toDealFilters(serverFilters, filters.ownerId);
  const { data: deals, error } = useFilteredDeals(dealFilters);
  const { data: buyers, error: buyersError } = useBuyers(view === "BUYERS" ? dealFilters : null);
  const requestsByDeal = useRequestsByDeal();

  if (error && !deals) return <ErrorState message={error.message} />;
  if (!deals) return <LoadingState />;

  const visibleDeals = applyFilters(deals, filters, nameOf);
  const openCount = visibleDeals.filter((deal) => !isClosedStage(deal.stage)).length;
  const wonCount = visibleDeals.filter((deal) => deal.stage === "WON").length;
  const clearFilters = () => {
    setFilters({ ...EMPTY_FILTERS, sort: filters.sort });
    setServerFilters(EMPTY_SERVER_FILTERS);
  };

  const emptyState = (
    <div className="animate-enter lift panel flex flex-col items-center py-16 text-center">
      <SearchX className="size-6 text-neutral-400" />
      <p className="mt-3 font-medium">No deals</p>
      {deals.length > 0 && (
        <Button variant="secondary" className="mt-5" onClick={clearFilters}>
          Clear filters
        </Button>
      )}
    </div>
  );
  const visibleCards = buyers ? filterBuyerCards(buyers, filters, nameOf) : null;
  const buyersBody =
    buyersError && !buyers ? (
      <ErrorState message={buyersError.message} />
    ) : !visibleCards ? (
      <LoadingState />
    ) : visibleCards.length === 0 ? (
      emptyState
    ) : (
      <BuyerBoard cards={visibleCards} ownerName={nameOf} />
    );

  const handleMove = async (deal: Deal, targetStage: DealStage) => {
    // Leaving Quotation depends on the quote: once the customer accepted it, Negotiation is skipped.
    const isQuoteAccepted = deal.stage === "QUOTATION" && targetStage !== "LOST" && (await hasAcceptedQuote(deal.id));
    const blockedReason = moveBlockedReason(deal, targetStage, isQuoteAccepted);
    if (blockedReason) return showToast(blockedReason);
    void moveDeal(deal, targetStage);
  };

  return (
    <>
      <PageHeader title="Pipeline" subtitle={`${openCount} open · ${wonCount} won`}>
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons entity="deals" />
          <ViewToggle view={view} onViewChange={setView} />
          {can(role, "CREATE_DEALS") && !isAddingDeal && (
            <Button onClick={() => setIsAddingDeal(true)}>
              <Plus className="size-4" /> New deal
            </Button>
          )}
        </div>
      </PageHeader>
      {isAddingDeal && <NewDealForm onClose={() => setIsAddingDeal(false)} />}

      <PipelineToolbar
        areFiltersOpen={areFiltersOpen}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        filters={filters}
        serverFilters={serverFilters}
        onFiltersChange={setFilters}
        onServerFiltersChange={setServerFilters}
        onClear={clearFilters}
        owners={canFilterByOwner ? (staff ?? []).filter((member) => member.role === "sales").map((member) => ({ id: member.id, name: member.full_name })) : []}
        products={(products ?? []).map((product) => ({ id: product.id, name: product.name }))}
        canSeeTeamFlags={canFilterByOwner}
      />

      {view === "BUYERS" ? (
        buyersBody
      ) : visibleDeals.length === 0 ? (
        emptyState
      ) : view === "BOARD" ? (
        <KanbanBoard deals={visibleDeals} ownerName={nameOf} requestsByDeal={requestsByDeal} onMove={handleMove} />
      ) : (
        <PipelineTable deals={visibleDeals} ownerName={nameOf} />
      )}
    </>
  );
}
