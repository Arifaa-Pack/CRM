"use client";

/**
 * 4 Dec (Bug_Fix_1 §1.1–1.2): a deal holds several product lines. Staff add, edit (also: pick the exact catalogue
 * item) and delete them; a line naming only a website product must be matched before "Request quote" can price it.
 */
import { ApiError, api, unwrap, type Schemas } from "./client";
import { type DealDetail, afterDealChange, runAction } from "./crm";

export type DealLine = Schemas["RequirementOut"];
export type DealLineInput = Schemas["RequirementIn"];

/** "units" = the quantity is in the item's ERP unit (6 units of 1*1000 PCS = 6,000 pieces); pcs / kg as written. */
export const LINE_UNITS = [
  { value: "pcs", label: "Pieces" },
  { value: "units", label: "Units (item's packing)" },
  { value: "kg", label: "kg" },
] as const;

const linePath = (dealId: string, lineId: string) => ({ params: { path: { deal_id: dealId, requirement_id: lineId } } });

export function addDealLine(deal: DealDetail, line: DealLineInput) {
  return runAction(async () => unwrap(await api.POST("/v1/deals/{deal_id}/requirements", { params: { path: { deal_id: deal.id } }, body: line })), "Product line added", afterDealChange(deal.id));
}

/** Only the fields sent change; also how the exact catalogue item is picked (product_sku). */
export function editDealLine(deal: DealDetail, lineId: string, patch: DealLineInput, success = "Product line saved") {
  return runAction(async () => unwrap(await api.PATCH("/v1/deals/{deal_id}/requirements/{requirement_id}", { ...linePath(deal.id, lineId), body: patch })), success, afterDealChange(deal.id));
}

/** Always a soft delete: the manager or the MD can restore it from Deleted items. */
export function deleteDealLine(deal: DealDetail, lineId: string, reason: string) {
  return runAction(
    async () => unwrap(await api.DELETE("/v1/deals/{deal_id}/requirements/{requirement_id}", { ...linePath(deal.id, lineId), body: { reason: reason.trim() || null } })),
    "Product line deleted",
    afterDealChange(deal.id),
  );
}

/** §1.2: the line that needs its exact catalogue item (or a quantity) before the quote can be priced. */
export interface LineProblem {
  reason: "line_not_matched" | "line_no_quantity";
  lineId: string | null;
  candidates: string[];
}

export function lineProblemOf(error: ApiError | null): LineProblem | null {
  if (!error || (error.reason !== "line_not_matched" && error.reason !== "line_no_quantity")) return null;
  const { requirement_id: lineId, candidates } = error.details;
  return { reason: error.reason, lineId: typeof lineId === "string" ? lineId : null, candidates: Array.isArray(candidates) ? candidates.map(String) : [] };
}

/** What a line's spec says about the item's units and shipping cartons (the AI's own record, §1.1). */
/**
 * #282 / #284 (16 Dec): a unit is the item's ERP pack ("1 unit = 1,000 pcs"); a carton is only the shipping carton,
 * holding N units. What the line's spec says about both, and (17 Dec) a printing request saved before the first
 * quote (`spec.printing`, the buyer's own words: the quote is then a Pricing needed task).
 */
export function lineExtras(line: DealLine): { units: string | null; cartons: string | null; printing: string | null } {
  const spec = line.spec ?? {};
  const units = spec.erp_units ? `${spec.erp_units} units of the item's packing` : null;
  const perCarton = spec.carton_units ? `${spec.carton_units} units${spec.carton_pcs ? ` (${Number(spec.carton_pcs).toLocaleString("en-AE")} pcs)` : ""}` : spec.carton_pcs ? `${spec.carton_pcs} pcs` : null;
  const cartons = spec.cartons ? `${spec.cartons} shipping cartons${perCarton ? ` of ${perCarton}` : ""}${spec.carton_plan ? ` · ${spec.carton_plan}` : ""}` : null;
  const printing = typeof spec.printing === "string" && spec.printing.trim() ? spec.printing.trim() : null;
  return { units, cartons, printing };
}
