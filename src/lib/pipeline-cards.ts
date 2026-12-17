import { isClosedStage, nextStageOf } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import type { BuyerCard, Deal } from "@/lib/api/crm";

export type PipelineSort = "DEFAULT" | "DUE" | "UPDATED";

export interface PipelineFilters {
  search: string;
  ownerId: string;
  sort: PipelineSort;
}

export const EMPTY_FILTERS: PipelineFilters = { search: "", ownerId: "", sort: "DEFAULT" };

export function hasActiveFilters(filters: PipelineFilters): boolean {
  return Boolean(filters.search || filters.ownerId);
}

const SORTERS: Record<PipelineSort, ((a: Deal, b: Deal) => number) | null> = {
  DEFAULT: null,
  // Deals without a next action go last.
  DUE: (a, b) => (a.next_action_at ?? "~").localeCompare(b.next_action_at ?? "~"),
  UPDATED: (a, b) => b.updated_at.localeCompare(a.updated_at),
};

export function applyFilters(deals: Deal[], filters: PipelineFilters, ownerName: (id: string | null) => string): Deal[] {
  const needle = filters.search.trim().toLowerCase();
  const filtered = deals.filter(
    (deal) =>
      (!filters.ownerId || deal.owner_user_id === filters.ownerId) &&
      (!needle || `${deal.number} ${deal.buyer_name ?? ""} ${(deal.products ?? []).join(" ")} ${ownerName(deal.owner_user_id)}`.toLowerCase().includes(needle)),
  );
  const sorter = SORTERS[filters.sort];
  return sorter ? filtered.sort(sorter) : filtered;
}

/** #180: the buyer cards the search and owner filters leave: a card whose buyer matches the search keeps all their
 *  (owner-filtered) deals; otherwise only the deals that match it; a card with none left is hidden. */
export function filterBuyerCards(cards: BuyerCard[], filters: PipelineFilters, ownerName: (id: string | null) => string): BuyerCard[] {
  const needle = filters.search.trim().toLowerCase();
  return cards.flatMap((card) => {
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
