"use client";

/** §20.7 catalogue and price list, §20.8 stock. Price changes are manager steps and every change is logged (§3). */
import { showToast } from "@/components/Toaster";
import { ApiError, api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { saveFile } from "./records";
import { revalidate, useApi } from "./use-api";

export type Product = Schemas["ProductRow"];
export type ProductEdit = Schemas["ProductEditIn"];
export type PriceTier = Schemas["PriceTierOut"];
export type PriceTierInput = Schemas["PriceTierIn"];
export type PriceTierPatch = Schemas["PriceTierPatch"];
export type Change = Schemas["kx__crm__api__screens__ChangeOut"];
export type WorkbookPreview = Schemas["PreviewOut"];
export type WorkbookApplied = Schemas["AppliedOut"];
export type WorkbookIssue = Schemas["IssueOut"];
export type FieldChange = Schemas["FieldChangeOut"];
export type TierChange = Schemas["TierChangeOut"];
export type ImportResult = Schemas["ImportOut"];
export type StockItem = Schemas["StockOut"];

const productPath = (id: string) => ({ params: { path: { product_id: id } } });
const tierPath = (id: string) => ({ params: { path: { tier_id: id } } });

export type ErpImportResult = Schemas["ErpImportOut"];
/** #288 (16 Dec): one ERP import, product workbook upload or price-list upload. */
export type ImportRun = Schemas["ImportRunOut"];
export type WebsiteVariant = Schemas["VariantOut"];
export interface ProductFilters {
  category?: string;
  quotable?: boolean;
}

export const useProducts = () => useApi("products", async () => unwrap(await api.GET("/v1/products")));

/** One product, loaded when it is opened (null skips the call). Under "products", so a save or link reloads it too. */
export const useProduct = (id: string | null) => useApi(id ? `products:one:${id}` : null, async () => unwrap(await api.GET("/v1/products/{product_id}", productPath(id!))));

/** The catalogue filtered by the backend (category, quotable only); without filters it is useProducts. */
export function useFilteredProducts(filters: ProductFilters) {
  const query = { category: filters.category || undefined, quotable: filters.quotable || undefined };
  const isFiltered = query.category !== undefined || query.quotable !== undefined;
  return useApi(isFiltered ? `products:filtered:${JSON.stringify(query)}` : "products", async () => unwrap(await api.GET("/v1/products", { params: { query } })));
}

/** The sellable variants of a website product, as the AI describes them (no amounts). */
export const useWebsiteVariants = (cmsProductId: string | null) =>
  useApi(cmsProductId ? `products:variants:${cmsProductId}` : null, async () =>
    unwrap(await api.GET("/v1/catalogue/website-products/{cms_product_id}/variants", { params: { path: { cms_product_id: cmsProductId! } } })),
  );

/** Link an ERP item to its website product, or unlink it (null). */
export function setWebsiteLink(product: Product, cmsProductId: string | null) {
  return runAction(
    async () => {
      unwrap(await api.PUT("/v1/catalogue/products/{sku}/website-link", { params: { path: { sku: product.sku } }, body: { cms_product_id: cmsProductId } }));
      return true;
    },
    cmsProductId ? `${product.name} linked to its website product` : `${product.name} unlinked from the website`,
    ["products"],
  );
}

/**
 * D61: the ERP stock list (CSV or .xlsx with PartNo, Item Description, Brand, Unit, Quantity, Category, and CostPrice
 * for the manager and the MD). With `dryRun` nothing is saved: the answer shows what would change. Prices are never
 * touched. The file's name goes along for the import history (#288).
 */
export function importErp(file: File, dryRun: boolean) {
  const isCsv = file.name.toLowerCase().endsWith(".csv");
  return runAction(
    async () =>
      unwrap(
        await api.POST("/v1/catalogue/erp-import", {
          params: { query: { dry_run: dryRun, file_name: file.name } },
          body: file as never,
          bodySerializer: (body: unknown) => body as BodyInit,
          headers: { "Content-Type": isCsv ? "text/csv" : "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
        }),
      ),
    dryRun ? "ERP list checked: nothing saved yet" : "ERP list saved",
    dryRun ? [] : ["products", "stock", "imports"],
  );
}
/** CRM-14: the current and scheduled tiers; with history, the superseded ones too. */
export const usePriceTiers = (productId: string | null, withHistory = false) =>
  useApi(productId ? `products:${productId}:tiers${withHistory ? ":history" : ""}` : null, async () =>
    unwrap(await api.GET("/v1/products/{product_id}/price-tiers", { params: { path: { product_id: productId! }, query: withHistory ? { history: true } : {} } })),
  );
/** #126 (manager / MD; false skips the call): items with no current price or switched off for quoting. */
export const useUnpricedProducts = (canSee: boolean) => useApi(canSee ? "products:unpriced" : null, async () => unwrap(await api.GET("/v1/products/unpriced")));
export const useProductHistory = (productId: string | null) =>
  useApi(productId ? `products:${productId}:history` : null, async () => unwrap(await api.GET("/v1/products/{product_id}/history", { ...productPath(productId!), params: { ...productPath(productId!).params, query: { limit: 50 } } })));
/** Only while "Price changes" is open (false skips the call). */
export const usePriceListHistory = (isOpen: boolean) => useApi(isOpen ? "products:price-list-history" : null, async () => unwrap(await api.GET("/v1/price-list/history", { params: { query: { limit: 100 } } })));
export const useStock = () => useApi("stock", async () => unwrap(await api.GET("/v1/stock")));
/** #288 (16 Dec): every ERP import and product workbook / price-list upload, newest first (false skips the call). */
export const useImportHistory = (isOpen: boolean) => useApi(isOpen ? "imports" : null, async () => unwrap(await api.GET("/v1/catalogue/imports", { params: { query: { limit: 100 } } })));

/** #317 / #205 (16 Dec): a new product, one at a time, with the product workbook's columns. */
export type NewProduct = Schemas["ProductCreateIn"];

/**
 * Manager / MD with the two-step sign-in. Its website text goes to the CMS as a draft. The refusal comes back for the
 * form: 409 product_exists (the code exists: edit that product), 422 product_invalid with `errors` (field, error).
 */
export async function addProduct(product: NewProduct): Promise<ApiError | null> {
  try {
    unwrap(await api.POST("/v1/products", { body: product }));
  } catch (error) {
    return error instanceof ApiError ? error : new ApiError(0, "Can't reach the server");
  }
  showToast(`${product.name} added: its website text waits as a draft in the CMS`);
  revalidate("products");
  return null;
}

/** D22: only the CRM-owned fields (MOQ, carton, unit, delivery days, quotable / active); the CMS owns the rest. */
export function editProduct(product: Product, edit: ProductEdit) {
  return runAction(async () => unwrap(await api.PATCH("/v1/products/{product_id}", { ...productPath(product.id), body: edit })), `${product.name} saved`, ["products"]);
}

/** #212: a tier that overlaps another answers 422 tier_overlap with that tier's id (`onError` gets it to mark it). */
export function addPriceTier(product: Product, tier: PriceTierInput, onError?: (error: ApiError) => void) {
  return runAction(async () => unwrap(await api.POST("/v1/products/{product_id}/price-tiers", { ...productPath(product.id), body: tier })), "Price tier added", [`products:${product.id}`, "products:price-list-history", "products:unpriced"], onError);
}

export function editPriceTier(tier: PriceTier, patch: PriceTierPatch, onError?: (error: ApiError) => void) {
  return runAction(async () => unwrap(await api.PATCH("/v1/price-tiers/{tier_id}", { ...tierPath(tier.id), body: patch })), "Price tier saved", [`products:${tier.product_id}`, "products:price-list-history", "products:unpriced"], onError);
}

export function removePriceTier(tier: PriceTier) {
  return runAction(async () => unwrap(await api.DELETE("/v1/price-tiers/{tier_id}", tierPath(tier.id))), "Price tier removed", [`products:${tier.product_id}`, "products:price-list-history", "products:unpriced"]);
}

/** §10: the .xlsx itself is the body (its name goes along for the import history, #288). The answer, or the refusal. */
async function sendPriceList(file: File, query: { dry_run?: boolean; confirm?: boolean }): Promise<ImportResult | ApiError> {
  try {
    return unwrap(
      await api.POST("/v1/price-list/import", {
        params: { query: { ...query, file_name: file.name } },
        body: file as never,
        bodySerializer: (body: unknown) => body as BodyInit,
        headers: { "Content-Type": file.type || "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" },
      }),
    ) as ImportResult;
  } catch (error) {
    return error instanceof ApiError ? error : new ApiError(0, "Can't reach the server");
  }
}

/**
 * #210 / #212 (16 Dec), step 1: nothing is saved. Every tier with its old and new price and the move in %, the bad
 * rows, the open quotes that would expire (a negotiated one keeps its own end date), and `needs_confirm` when a
 * price moves more than the setting `pricing.big_change_pct` (30 %).
 */
export const previewPriceList = (file: File) => sendPriceList(file, { dry_run: true });

/** Step 2: the same file, with `confirm` when the preview needed it. Bad rows answer 422 price_list_rows. */
export async function applyPriceList(file: File, confirm: boolean): Promise<ImportResult | ApiError> {
  const answer = await sendPriceList(file, confirm ? { confirm: true } : {});
  if (!(answer instanceof ApiError)) {
    showToast(`Price list saved: ${answer.saved} rows`);
    revalidate("products", "imports");
  }
  return answer;
}

export function exportPriceList() {
  return runAction(
    async () => {
      const result = await api.GET("/v1/price-list/export", { parseAs: "stream" });
      unwrap(result);
      await saveFile(result.response, "price-list.xlsx");
      return true;
    },
    "Price list downloaded",
    [],
  );
}

// ---------- Product workbook (§5.1): one Excel for products, prices and website details ----------

const XLSX_TYPE = "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet";
const fileBody = (file: File) => ({ body: file as never, bodySerializer: (body: unknown) => body as BodyInit, headers: { "Content-Type": XLSX_TYPE } });

export function downloadWorkbook() {
  return runAction(
    async () => {
      const result = await api.GET("/v1/catalogue/workbook", { parseAs: "stream" });
      unwrap(result);
      await saveFile(result.response, "product-workbook.xlsx");
      return true;
    },
    "Catalogue downloaded",
    [],
  );
}

/** Saves nothing: every change, error and warning, plus the token Apply needs. */
export function previewWorkbook(file: File) {
  return runAction(async () => unwrap(await api.POST("/v1/catalogue/workbook/preview", fileBody(file))), "File checked", []);
}

/** The same file as the preview. All or nothing; 409 = the catalogue changed since the preview. */
export function applyWorkbook(file: File, token: string) {
  return runAction(async () => unwrap(await api.POST("/v1/catalogue/workbook/apply", { ...fileBody(file), params: { query: { token, file_name: file.name } } })), "Catalogue saved", ["products", "stock", "imports"]);
}

export function setStock(item: Pick<StockItem, "product_id" | "material_code" | "unit">, quantity: string) {
  return runAction(async () => unwrap(await api.PUT("/v1/stock", { body: { product_id: item.product_id, material_code: item.material_code, quantity, unit: item.unit } })), "Stock saved", ["stock"]);
}
