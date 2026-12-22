import { isClosedStage, nextStageOf } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import type { BuyerCard, Deal } from "@/lib/api/crm";

/**
 * The pipeline's filters (usability review, 18 Dec): each view has its own. Table: product (the backend applies it)
 * and buyer; Board: deal, stage and buyer; By buyer: the last activity's date range. Search and owner apply everywhere.
 */
export interface PipelineFilters {
  search: string;
  ownerId: string;
  productId: string;
  buyerId: string;
  dealId: string;
  stage: DealStage | "";
  /** "YYYY-MM-DD", inclusive. */
  from: string;
  to: string;
}

export const EMPTY_FILTERS: PipelineFilters = { search: "", ownerId: "", productId: "", buyerId: "", dealId: "", stage: "", from: "", to: "" };

export function hasActiveFilters(filters: PipelineFilters): boolean {
  return Object.values(filters).some(Boolean);
}

export function applyFilters(deals: Deal[], filters: PipelineFilters, ownerName: (id: string | null) => string): Deal[] {
  const needle = filters.search.trim().toLowerCase();
  return deals.filter(
    (deal) =>
      (!filters.ownerId || deal.owner_user_id === filters.ownerId) &&
      (!filters.buyerId || deal.contact_id === filters.buyerId) &&
      (!filters.dealId || deal.id === filters.dealId) &&
      (!filters.stage || deal.stage === filters.stage) &&
      (!needle || `${deal.number} ${deal.buyer_name ?? ""} ${(deal.products ?? []).join(" ")} ${ownerName(deal.owner_user_id)}`.toLowerCase().includes(needle)),
  );
}

/** Team review (21 Dec): the Table and Board date range, on each deal's last activity (the API sends no created date). */
export const inDateRange = (deal: Deal, filters: PipelineFilters) => {
  const day = new Date(deal.updated_at).toLocaleDateString("en-CA"); // the local day, as YYYY-MM-DD
  return (!filters.from || day >= filters.from) && (!filters.to || day <= filters.to);
};

/** #180: the buyer cards the filters leave: a card whose buyer matches the search keeps all their (owner-filtered)
 *  deals; otherwise only the deals that match it; a card with none left, or last active outside the dates, is hidden. */
export function filterBuyerCards(cards: BuyerCard[], filters: PipelineFilters, ownerName: (id: string | null) => string): BuyerCard[] {
  const needle = filters.search.trim().toLowerCase();
  return cards.flatMap((card) => {
    const day = new Date(card.last_activity_at).toLocaleDateString("en-CA"); // the local day, as YYYY-MM-DD
    if ((filters.from && day < filters.from) || (filters.to && day > filters.to)) return [];
    const buyerMatches = !needle || [card.name, card.company?.name, card.phone, card.email].some((value) => value?.toLowerCase().includes(needle));
    const deals = applyFilters(card.deals, buyerMatches ? { ...filters, search: "" } : filters, ownerName);
    return deals.length ? [{ ...card, deals }] : [];
  });
}

/** Why a deal can't move to `targetStage` from the board, or null when it may (the backend checks the rest). */
export function moveBlockedReason(deal: Deal, targetStage: DealStage, isQuoteAccepted = false): string | null {
  if (targetStage === deal.stage) return null;
  if (isClosedStage(deal.stage)) return "Deal is closed";
  if (targetStage === "LOST") return "Open the deal to mark it lost with a reason";
  if (targetStage === "NEGOTIATION" && isQuoteAccepted) return "The customer accepted the quote: move it to Ready to close";
  if (targetStage !== nextStageOf(deal.stage, isQuoteAccepted)) return "Deals move one stage at a time";
  return null;
}

/** The stage this deal can move to with one click, or null. */
export function quickMoveStageOf(deal: Deal, isQuoteAccepted = false): DealStage | null {
  const nextStage = nextStageOf(deal.stage, isQuoteAccepted);
  return nextStage && !moveBlockedReason(deal, nextStage, isQuoteAccepted) ? nextStage : null;
}
