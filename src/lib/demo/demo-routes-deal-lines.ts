/** The sample backend's answers for a deal's product lines (4 Dec, Bug_Fix_1 §1.1): add, edit, delete. */
import { getRecords } from "./demo-records";
import { recordDeletion } from "./demo-routes-deleted";
import { type Body, type DealDetail, canSee, changeDeal, dealById, json, problem } from "./demo-store";
import type { Handler } from "./demo-routes";

type Line = DealDetail["requirements"][number];

const textOf = (value: unknown) => (typeof value === "string" && value.trim() ? value.trim() : null);
let nextLine = 1;

/** The catalogue item for a code (a website id or a reference is accepted too, like the backend). */
const productFor = (sku: unknown) => {
  const code = textOf(sku)?.toLowerCase();
  return code ? getRecords().products.find((product) => product.sku.toLowerCase() === code || product.sku.toLowerCase().includes(code)) : undefined;
};

/** Only the fields sent change; picking a catalogue item also clears the "website product only" mark. */
function applyLine(line: Line, body: Body) {
  if ("product_sku" in body && body.product_sku) {
    const product = productFor(body.product_sku);
    if (product) Object.assign(line, { product_id: product.id, product_text: product.name, spec: { ...line.spec, website_product: undefined } });
  }
  if ("product_text" in body && textOf(body.product_text)) line.product_text = textOf(body.product_text);
  if ("quantity" in body) line.quantity = body.quantity === null || body.quantity === "" ? null : String(body.quantity);
  if ("unit" in body && textOf(body.unit)) line.unit = textOf(body.unit)!;
  if ("delivery_country" in body) line.delivery_country = textOf(body.delivery_country);
  if ("delivery_city" in body) line.delivery_city = textOf(body.delivery_city);
  if ("needed_by" in body) line.needed_by = textOf(body.needed_by);
}

/** Deal and line from the path, refusing an unknown or hidden deal like the backend. */
function withLine(handle: (deal: DealDetail, line: Line, body: Body) => Response): Handler {
  return ([dealId, lineId], body) => {
    const deal = dealById(dealId);
    if (!canSee(deal)) return problem(404, "Deal not found");
    const line = deal.requirements.find((item) => item.id === lineId);
    return line ? handle(deal, line, body) : problem(404, "Line not found");
  };
}

export const DEAL_LINE_ROUTES: [string, RegExp, Handler][] = [
  ["POST", /^\/v1\/deals\/([^/]+)\/requirements$/, ([dealId], body) => {
    const deal = dealById(dealId);
    if (!canSee(deal)) return problem(404, "Deal not found");
    if (!productFor(body.product_sku) && !textOf(body.product_text)) return problem(422, "Give the product: a catalogue item or a description", { reason: "no_product" });
    const line: Line = { id: `${deal.id}-n${nextLine++}`, product_id: null, product_text: null, spec: {}, quantity: null, unit: "pcs", delivery_country: null, delivery_city: null, needed_by: null };
    applyLine(line, body);
    changeDeal(deal, { requirements: [...deal.requirements, line] }, `Added a product line: ${line.product_text}`);
    return json(deal, 201);
  }],
  ["PATCH", /^\/v1\/deals\/([^/]+)\/requirements\/([^/]+)$/, withLine((deal, line, body) => {
    applyLine(line, body);
    changeDeal(deal, {}, `Changed the product line: ${line.product_text}`);
    return json(deal);
  })],
  ["DELETE", /^\/v1\/deals\/([^/]+)\/requirements\/([^/]+)$/, withLine((deal, line, body) => {
    changeDeal(deal, { requirements: deal.requirements.filter((item) => item.id !== line.id) }, `Deleted the product line: ${line.product_text}${textOf(body.reason) ? ` (${textOf(body.reason)})` : ""}`);
    // Kept for the Deleted items page; restoring puts the line back on its deal.
    return recordDeletion("requirement", line.id, `Line “${line.product_text}” on ${deal.number}`, body, () => changeDeal(deal, { requirements: [...deal.requirements, line] }, `Restored the product line: ${line.product_text}`));
  })],
];
