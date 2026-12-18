import type { DealStage, Schemas } from "@/lib/api/client";

export type LostReason = NonNullable<Schemas["StageMoveIn"]["lost_reason"]>;

export const STAGES: { id: DealStage; label: string }[] = [
  { id: "NEW", label: "New" },
  { id: "QUALIFIED", label: "Qualified" },
  { id: "QUOTATION", label: "Quotation" },
  { id: "NEGOTIATION", label: "Negotiation" },
  { id: "READY_TO_CLOSE", label: "Ready to close" },
  { id: "WON", label: "Won" },
  { id: "LOST", label: "Lost" },
];

export const LOST_REASONS: { id: LostReason; label: string }[] = [
  { id: "price_too_high", label: "Price too high" },
  { id: "delivery_not_suitable", label: "Delivery not suitable" },
  { id: "bought_competitor", label: "Bought from a competitor" },
  { id: "product_unavailable", label: "Product unavailable" },
  { id: "no_response_postponed", label: "No response / postponed" },
  { id: "budget", label: "Budget" },
  { id: "duplicate", label: "Duplicate" },
  { id: "opted_out", label: "Opted out" },
  { id: "other", label: "Other" },
];

/** The normal order a deal moves in. LOST can happen from any open stage. */
const STAGE_FLOW: DealStage[] = ["NEW", "QUALIFIED", "QUOTATION", "NEGOTIATION", "READY_TO_CLOSE", "WON"]; // no PAYMENT (#321)

export function stageLabel(stage: DealStage): string {
  return STAGES.find((item) => item.id === stage)?.label ?? stage;
}

export function lostReasonLabel(reason: string): string {
  return LOST_REASONS.find((item) => item.id === reason)?.label ?? reason;
}

/** The next stage. Once the customer has accepted the quote, Negotiation is skipped: there is nothing left to negotiate. */
export function nextStageOf(stage: DealStage, isQuoteAccepted = false): DealStage | null {
  const position = STAGE_FLOW.indexOf(stage);
  const next = position === -1 || position === STAGE_FLOW.length - 1 ? null : STAGE_FLOW[position + 1];
  return next === "NEGOTIATION" && isQuoteAccepted ? "READY_TO_CLOSE" : next;
}

/**
 * The moves the sample backend allows (DealDetail.next_stages, WP-E28): the next stage and LOST while the deal is
 * open; none once it is won or lost (a lost deal is reopened with its own action).
 */
export function sampleNextStages(stage: DealStage, isQuoteAccepted = false): DealStage[] {
  if (isClosedStage(stage)) return [];
  const next = nextStageOf(stage, isQuoteAccepted);
  return next ? [next, "LOST"] : ["LOST"];
}

/** True when the move goes forward in the usual order (team review, 19 Dec: never offer a step back, such as Ready to close → Negotiation). */
export function isForwardMove(from: DealStage, to: DealStage): boolean {
  return STAGE_FLOW.indexOf(to) > STAGE_FLOW.indexOf(from);
}

export function isClosedStage(stage: DealStage): boolean {
  return stage === "WON" || stage === "LOST";
}
