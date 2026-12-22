"use client";

import { Plus, SearchX } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
import type { DealStage } from "@/lib/api/client";
import { useProducts } from "@/lib/api/catalogue";
import { useRequestsByDeal } from "@/lib/api/change-requests";
import { type Deal, type DealFilters, hasAcceptedQuote, moveDeal, useBuyers, useFilteredDeals } from "@/lib/api/crm";
import { EMPTY_FILTERS, type PipelineFilters, applyFilters, filterBuyerCards, inDateRange, moveBlockedReason } from "@/lib/pipeline-cards";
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
import { useStoredState, useUrlTab } from "@/hooks/useRemembered";

/** The filters the backend applies (owner, product); unset ones are left out. */
const toDealFilters = (filters: PipelineFilters): DealFilters => ({ owner_user_id: filters.ownerId || undefined, product_id: filters.productId || undefined });


export function PipelineScreen() {
  const { role } = useSession();
  const { nameOf, staff } = useStaffNames();
  const { data: products } = useProducts();
  // Kept after a refresh (team review, 18 Dec): the view in the address, the filters in the browser.
  // #180 (16 Dec): the pipeline shows the buyer first
  const [filters, setFilters] = useStoredState<PipelineFilters>("pipeline.filters", EMPTY_FILTERS);
  const [view, setView] = useUrlTab<PipelineView>("view", "BOARD");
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
        {/* Phone and tablet (team review, 22 Dec): By buyer / Board / Table and New deal on one line; the download is
            an icon beside the filters (PipelineToolbar). From a laptop up all in one row as before. */}
        <div className="flex items-center gap-2 max-lg:w-full lg:flex-wrap">
          <div className="max-lg:hidden">
            <ExportButtons entity="deals" />
          </div>
          <div className="max-lg:min-w-0 max-lg:flex-1">
            <ViewToggle view={view} onViewChange={switchView} />
          </div>
          {can(role, "CREATE_DEALS") && !isAddingDeal && (
            <Button onClick={() => setIsAddingDeal(true)} aria-label="New deal" className="max-lg:size-10 max-lg:shrink-0 max-lg:px-0">
              <Plus className="size-4" /> <span className="max-lg:hidden">New deal</span>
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
        <KanbanBoard deals={visibleDeals.filter((deal) => inDateRange(deal, filters))} ownerName={nameOf} requestsByDeal={requestsByDeal} onMove={handleMove} />
      ) : (
        <PipelineTable deals={visibleDeals.filter((deal) => inDateRange(deal, filters))} ownerName={nameOf} />
      )}
    </>
  );
}
