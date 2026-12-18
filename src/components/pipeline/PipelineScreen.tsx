"use client";

import { Plus, SearchX } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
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
import { type PipelineView, PipelineToolbar, ViewToggle, keepViewFilters } from "@/components/pipeline/PipelineToolbar";
import { Button, ErrorState, LoadingState, PageHeader } from "@/components/ui";

/** The filters the backend applies (owner, product); unset ones are left out. */
const toDealFilters = (filters: PipelineFilters): DealFilters => ({ owner_user_id: filters.ownerId || undefined, product_id: filters.productId || undefined });

/** The last search, filters and view, so they are still set when the person comes back to the Pipeline (until a reload). */
// #180 (16 Dec): the pipeline shows the buyer first
const remembered: { filters: PipelineFilters; view: PipelineView } = { filters: EMPTY_FILTERS, view: "BUYERS" };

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
  const [filters, setFilters] = useRemembered("filters");
  const [view, setView] = useRemembered("view");
  // Kept here, not in the toolbar: a filter change reloads the deals, and the toolbar is re-created after that.
  const [areFiltersOpen, setFiltersOpen] = useState(false);
  const [isAddingDeal, setIsAddingDeal] = useState(false);

  const dealFilters = toDealFilters(filters);
  const { data: deals, error } = useFilteredDeals(dealFilters);
  const { data: buyers, error: buyersError } = useBuyers(view === "BUYERS" ? dealFilters : null);
  const requestsByDeal = useRequestsByDeal();

  if (error && !deals) return <ErrorState message={error.message} />;
  if (!deals) return <LoadingState />;

  const visibleDeals = applyFilters(deals, filters, nameOf);
  const clearFilters = () => setFilters(EMPTY_FILTERS);
  const switchView = (next: PipelineView) => {
    setFilters(keepViewFilters(filters, next));
    setView(next);
  };
  // The Buyer and Deal filters list what this page has: one entry per buyer, A to Z; deals newest first, as the API sends them.
  const buyerOptions = [...new Map(deals.filter((deal) => deal.contact_id).map((deal) => [deal.contact_id!, deal.buyer_name || "Unnamed buyer"])).entries()]
    .map(([id, name]) => ({ id, name }))
    .sort((a, b) => a.name.localeCompare(b.name, undefined, { sensitivity: "base" }));
  const dealOptions = deals.map((deal) => ({ id: deal.id, name: deal.buyer_name ? `${deal.number} · ${deal.buyer_name}` : deal.number }));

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
      <PageHeader title="Leads">
        <div className="flex flex-wrap items-center gap-2">
          <ExportButtons entity="deals" />
          <ViewToggle view={view} onViewChange={switchView} />
          {can(role, "CREATE_DEALS") && !isAddingDeal && (
            <Button onClick={() => setIsAddingDeal(true)}>
              <Plus className="size-4" /> New deal
            </Button>
          )}
        </div>
      </PageHeader>
      {isAddingDeal && <NewDealForm onClose={() => setIsAddingDeal(false)} />}

      <PipelineToolbar
        view={view}
        areFiltersOpen={areFiltersOpen}
        onToggleFilters={() => setFiltersOpen((open) => !open)}
        filters={filters}
        onFiltersChange={setFilters}
        onClear={clearFilters}
        owners={(staff ?? []).filter((member) => member.role === "sales").map((member) => ({ id: member.id, name: member.full_name }))}
        products={(products ?? []).map((product) => ({ id: product.id, name: product.name }))}
        buyers={buyerOptions}
        deals={dealOptions}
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
