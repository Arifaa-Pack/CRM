"use client";

import { FileDown, FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { can } from "@/config/roles";
import { type ImportResult, type Product, exportPriceList, importPriceList, useFilteredProducts, usePriceListHistory, useProduct, useProducts, useStock } from "@/lib/api/catalogue";
import { formatCount, humanize } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ExportButtons } from "@/components/ExportButtons";
import { ChangeHistory } from "@/components/products/ChangeHistory";
import { ProductDrawer, ProductPanel } from "@/components/products/ProductPanel";
import { type ProductTool, ProductToolsMenu } from "@/components/products/ProductToolsMenu";
import { ProductWorkbook } from "@/components/products/ProductWorkbook";
import { ErpImport } from "@/components/products/ErpImport";
import { OutdatedQuotes } from "@/components/products/OutdatedQuotes";
import { UnpricedProducts } from "@/components/products/UnpricedProducts";
import { ErpCosts } from "@/components/products/ErpCosts";
import { ErpItems } from "@/components/products/ErpItems";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";

/** Bug 6: the Inventory page's On hand, in the item's unit. */
type StockOnHand = { onHand: number; unit: string };

/** Team rule: the MOQ is the first number of the Inventory unit ("1*500 PCS" → 1); the product's own MOQ when the unit has none. */
const moqOf = (product: Product, stock: StockOnHand | undefined) => {
  const firstNumber = stock?.unit.match(/^\s*(\d+)\s*\*/)?.[1];
  return firstNumber ? Number(firstNumber) : product.moq;
};

const columnsFor = (stockOf: (productId: string) => StockOnHand | undefined): Column<Product>[] => [
  { label: "Catalog", cell: (product) => product.name, sub: productNotes, width: "30%" },
  { label: "Category", cell: (product) => humanize(product.category_code), width: "16%" },
  { label: "MOQ", cell: (product) => moqOf(product, stockOf(product.id))?.toLocaleString() ?? "—", sub: (product) => product.carton_qty && `Carton ${product.carton_qty}`, width: "13%" },
  { label: "Delivery", cell: deliveryText, width: "13%" },
  { label: "In stock", cell: (product) => stockText(stockOf(product.id)), width: "14%" },
  { label: "Price", cell: (product) => (product.is_quotable ? "Quotable" : "Not quotable"), sub: (product) => (product.is_active ? undefined : "Inactive"), width: "14%" },
];

/** SKU, custom printing, and the website state only when it needs attention (hidden). */
const productNotes = (product: Product) => [product.sku, product.custom_printing && "custom printing", !product.cms_published && "hidden on website"].filter(Boolean).join(" · ");
const deliveryText = (product: Product) => (product.default_lead_days_min !== null ? `${product.default_lead_days_min}–${product.default_lead_days_max} days` : "—");
/** Only the on-hand count (team request): no unit, no label. */
const stockText = (stock: StockOnHand | undefined) => (stock ? formatCount(String(stock.onHand)) : "—");

/**
 * §5 / §10 the price list as Excel, like the product workbook: download it, change prices, upload it. Every row is
 * checked first; any error saves nothing and the rows to fix are listed. Uploading is for those who edit prices.
 */
function PriceListPanel({ canImport, onClose }: { canImport: boolean; onClose: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [result, setResult] = useState<ImportResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const upload = async (file: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!file) return;
    setIsBusy(true);
    setResult(null);
    setResult((await importPriceList(file)) ?? null);
    setIsBusy(false);
  };

  return (
    <section className="animate-enter panel space-y-5 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Price list</h2>
          <p className="text-xs text-neutral-500">Keep these column headings in the Excel file: sku, min_qty, max_qty, list_price, min_price, currency. Every row is checked first: if one row has an error, nothing is saved.</p>
        </div>
        <button onClick={onClose} className="press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
          Close
        </button>
      </div>

      <div className="flex flex-wrap gap-2">
        <Button variant="secondary" onClick={() => void exportPriceList()}>
          <FileDown className="size-4" /> 1. Download price list
        </Button>
        {canImport && (
          <>
            <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={(event) => void upload(event.target.files?.[0])} />
            <Button disabled={isBusy} onClick={() => fileInput.current?.click()}>
              <FileUp className="size-4" /> {isBusy ? "Checking…" : "2. Upload price list"}
            </Button>
          </>
        )}
      </div>

      {result &&
        (result.errors.length ? (
          <div className="animate-enter space-y-1 rounded-3xl border border-neutral-200 p-5 text-sm">
            <p className="font-semibold">Nothing saved: {result.errors.length} rows to fix</p>
            {result.errors.map((error) => (
              <p key={`${error.row}-${error.field}`} className="text-neutral-600">
                Row {error.row} · {error.field}: {error.error}
              </p>
            ))}
          </div>
        ) : (
          <div className="animate-enter rounded-3xl bg-black p-5 text-sm text-white">Saved: {result.saved} rows.</div>
        ))}
    </section>
  );
}

/** §20.7 the product catalogue, its price list (Excel in and out) and the price list's change history. */
export function ProductsScreen() {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  // The full catalogue gives the category list; the table shows the backend's filtered list.
  const { data: allProducts } = useProducts();
  const [category, setCategory] = useState("");
  const [isQuotableOnly, setIsQuotableOnly] = useState(false);
  const { data: products, error } = useFilteredProducts({ category, quotable: isQuotableOnly });
  const categories = [...new Set((allProducts ?? []).map((product) => product.category_code))].sort();
  const [search, setSearch] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  // One catalogue tool open at a time, chosen from the Import / export menu.
  const [tool, setTool] = useState<ProductTool | null>(null);
  const { data: history } = usePriceListHistory(tool === "history");
  const { data: stock } = useStock();
  const canEditPrices = can(role, "EDIT_PRICES");
  const canUseWorkbook = can(role, "USE_WORKBOOK");
  const closeTool = () => setTool(null);
  // WP-D12 / #112: the ERP items (manager, admin, MD) and their costs (manager, MD) beside the catalogue.
  const [view, setView] = useState<"PRODUCTS" | "ERP_ITEMS" | "ERP_COSTS">("PRODUCTS");
  const views = [
    { id: "PRODUCTS" as const, label: "Catalog" },
    ...(can(role, "SEE_ERP_ITEMS") ? [{ id: "ERP_ITEMS" as const, label: "ERP items" }] : []),
    ...(can(role, "SEE_ERP_COSTS") ? [{ id: "ERP_COSTS" as const, label: "ERP costs" }] : []),
  ];

  const needle = search.trim().toLowerCase();
  const visible = products?.filter((product) => !needle || `${product.name} ${product.sku} ${product.category_code}`.toLowerCase().includes(needle)) ?? [];
  // An opened product is loaded on its own (GET /v1/products/{id}), so the panel shows it as it is now.
  const openProduct = useProduct(openId);
  const stockOf = (productId: string): StockOnHand | undefined => {
    const item = stock?.find((entry) => entry.product_id === productId);
    return item ? { onHand: Number(item.quantity), unit: item.unit } : undefined;
  };

  return (
    <>
      <PageHeader title="Catalog" subtitle={products ? `${products.length} items` : undefined}>
        <div className="flex flex-wrap gap-2">
          <ProductToolsMenu canUseWorkbook={canUseWorkbook} onOpen={setTool} />
          <ExportButtons entity="products" />
        </div>
      </PageHeader>

      {views.length > 1 && (
        <div className="mb-4 flex">
          <SegmentedControl options={views} value={view} onChange={setView} label="Catalogue view" />
        </div>
      )}
      {view === "ERP_ITEMS" ? (
        <ErpItems />
      ) : view === "ERP_COSTS" ? (
        <ErpCosts />
      ) : (
        <>
          {/* D64: after a price-list change, the sent quotes to re-price (manager / MD; hidden when there are none). */}
          <OutdatedQuotes />
          <UnpricedProducts onOpen={setOpenId} />

          <div className="mb-4 flex flex-wrap items-center gap-2">
            <SearchBox value={search} onChange={setSearch} placeholder="Search name, SKU or category" />
            <select value={category} onChange={(event) => setCategory(event.target.value)} aria-label="Category" className="glass h-10 rounded-full px-4 text-sm shadow-sm outline-none hover:bg-white">
              <option value="">All categories</option>
              {categories.map((code) => (
                <option key={code} value={code}>
                  {humanize(code)}
                </option>
              ))}
            </select>
            <button
              type="button"
              aria-pressed={isQuotableOnly}
              onClick={() => setIsQuotableOnly((only) => !only)}
              className={`press h-10 rounded-full px-4 text-sm shadow-sm transition-colors ${isQuotableOnly ? "bg-black font-medium text-white" : "glass text-neutral-600 hover:bg-white"}`}
            >
              Quotable only
            </button>
          </div>

          {tool && (
            <div className="mb-4">
              {tool === "erp" && <ErpImport onClose={closeTool} />}
              {tool === "workbook" && <ProductWorkbook onClose={closeTool} />}
              {tool === "priceList" && <PriceListPanel canImport={canEditPrices} onClose={closeTool} />}
              {tool === "history" && (
                <div className="animate-enter space-y-3">
                  {/* The table has its own frame, so just a heading above it (no box in a box). */}
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-lg font-medium tracking-tight">Price list changes</h2>
                    <button onClick={closeTool} className="press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
                      Close
                    </button>
                  </div>
                  <ChangeHistory changes={history} nameOf={(id) => nameOf(id)} />
                </div>
              )}
            </div>
          )}

          {error && !products ? (
            <ErrorState message={error.message} />
          ) : products ? (
            <DataTable
              rows={visible}
              columns={columnsFor(stockOf)}
              rowKey={(product) => product.id}
              activeKey={openId}
              onRowClick={(product) => setOpenId(product.id)}
              emptyText="No products found"
              capsHeaders
              mobileCard={(product) => (
                <>
                  <p className="text-sm font-semibold">{product.name}</p>
                  <p className="text-xs text-neutral-500">{productNotes(product)}</p>
                  <p className="mt-2 text-xs text-neutral-600">
                    {[humanize(product.category_code), moqOf(product, stockOf(product.id)) && `MOQ ${moqOf(product, stockOf(product.id))?.toLocaleString()}`, deliveryText(product), stockOf(product.id) && `In stock ${stockText(stockOf(product.id))}`, !product.is_quotable && "Not quotable"].filter(Boolean).join(" · ")}
                  </p>
                </>
              )}
            />
          ) : (
            <LoadingState />
          )}

          {openId && (
            <ProductDrawer onClose={() => setOpenId(null)}>
              {openProduct.data?.id === openId ? (
                <ProductPanel product={openProduct.data} onClose={() => setOpenId(null)} />
              ) : openProduct.error ? (
                <ErrorState message={openProduct.error.message} />
              ) : (
                <div className="h-48 animate-pulse rounded-3xl bg-neutral-100" />
              )}
            </ProductDrawer>
          )}
        </>
      )}
    </>
  );
}
