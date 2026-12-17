/** The sample backend's ERP items (WP-D12), the manager's for-sale switch (#80) and the ERP costs (#112). */
import type { Schemas } from "@/lib/api/client";
import { DEMO_STAFF } from "./demo-data";
import { getRecords } from "./demo-records";
import { json, nowIso, problem } from "./demo-store";
import type { Handler } from "./demo-routes";

type ErpItem = Schemas["ErpItemOut"];

/** ERP rows that are not products: packing and raw material are not for sale by the import's rule. */
const NOT_FOR_SALE: [sku: string, description: string, unit: string, stock: string][] = [
  ["PK-CTN-500", "Master carton for 500 pcs", "pcs", "12000"],
  ["RM-AL-8011", "Aluminium coil 8011, 38 micron", "kg", "4200"],
  ["RM-PP-GRAN", "PP granules, food grade", "kg", "9800"],
];

/** The manager's switches (sku → on / off); they survive later imports, so they live outside the item list. */
const overrides = new Map<string, boolean>();
const importedAt = nowIso();

/** The ERP file's own Category, as it writes it (bug 4: shown on the Catalog page). */
const ERP_CATEGORY: Record<string, string> = { foil_containers: "ALUMINIUM CONTAINER", plastic_containers: "PLASTIC CONTAINER", sauce_cups: "SAUCE CUP" };

function erpItems(): ErpItem[] {
  const { products, stock } = getRecords();
  const fromProducts = products.map((product): ErpItem => ({
    sku: product.sku, part_no: product.sku.replace("AP-", ""), description: product.name, brand: "Arifa", packing: `Carton ${product.carton_qty ?? 500}`, unit: "pcs",
    for_sale: true, for_sale_override: null, cms_product_id: product.cms_product_id ?? null,
    // One link to confirm, as the import names it (#110).
    link_warning: product.sku === "AP-AL-660" ? "matches two website products: confirm the link" : null, link_manual: false,
    stock: stock.find((item) => item.product_id === product.id)?.quantity ?? null, category: ERP_CATEGORY[product.category_code] ?? null, excel: {},
  }));
  const unlinked: ErpItem = {
    sku: "AC-9001", part_no: "9001", description: "Aluminium container 9001", brand: "Arifa", packing: "Carton 500", unit: "pcs", for_sale: true, for_sale_override: null,
    cms_product_id: null, link_warning: null, link_manual: false, stock: "15000", excel: {},
  };
  const others = NOT_FOR_SALE.map(([sku, description, unit, quantity]): ErpItem => ({
    sku, part_no: null, description, brand: null, packing: null, unit, for_sale: false, for_sale_override: null, cms_product_id: null, link_warning: null, link_manual: false, stock: quantity, excel: {},
  }));
  return [...fromProducts, unlinked, ...others].map((item) => (overrides.has(item.sku) ? { ...item, for_sale: overrides.get(item.sku)!, for_sale_override: overrides.get(item.sku)! } : item));
}

/** Cost per carton of 500 and per piece, the stock value, and the lowest price-list minimum (AED). */
function erpCosts(belowCostOnly: boolean) {
  const managerId = DEMO_STAFF.find((member) => member.role === "manager")!.id;
  const items = erpItems()
    .filter((item) => item.for_sale)
    .map((item, index) => {
      const perPiece = 0.22 + index * 0.04;
      // The sauce cup's lowest minimum is below its cost, so the manager sees one warning.
      const lowestMinimum = item.sku === "AP-PP-250C" ? perPiece - 0.02 : perPiece * 1.35;
      const stock = Number(item.stock ?? 0);
      return {
        sku: item.sku, part_no: item.part_no, description: item.description, brand: item.brand, packing: item.packing ?? "Carton 500", unit: item.unit,
        cost_per_pack: (perPiece * 500).toFixed(2), cost_per_unit: perPiece.toFixed(4), stock: String(stock), stock_value: (stock * perPiece).toFixed(2),
        lowest_minimum: lowestMinimum.toFixed(4), below_cost: lowestMinimum < perPiece, imported_at: importedAt, imported_by: managerId,
      };
    });
  const shown = belowCostOnly ? items.filter((item) => item.below_cost) : items;
  return { items: shown, stock_value: items.reduce((sum, item) => sum + Number(item.stock_value), 0).toFixed(2), below_cost: items.filter((item) => item.below_cost).length };
}

export const ERP_ROUTES: [string, RegExp, Handler][] = [
  ["GET", /^\/v1\/catalogue\/erp-items$/, (_, __, query) => {
    const forSale = query.get("for_sale");
    return json(
      erpItems().filter(
        (item) =>
          (forSale === null || String(item.for_sale) === forSale) &&
          (query.get("unlinked") !== "true" || (item.for_sale && !item.cms_product_id)) &&
          (query.get("warnings") !== "true" || item.link_warning !== null),
      ),
    );
  }],
  ["PUT", /^\/v1\/catalogue\/products\/([^/]+)\/for-sale$/, ([sku], body) => {
    if (!erpItems().some((item) => item.sku === decodeURIComponent(sku))) return problem(404, "No ERP item with this code");
    if (body.for_sale === null) overrides.delete(decodeURIComponent(sku));
    else overrides.set(decodeURIComponent(sku), Boolean(body.for_sale));
    return json(erpItems().find((item) => item.sku === decodeURIComponent(sku)));
  }],
  ["GET", /^\/v1\/catalogue\/erp-costs$/, (_, __, query) => json(erpCosts(query.get("below_cost_only") === "true"))],
];
