"use client";

import { FileDown, FileUp, Plus } from "lucide-react";
import { useRef, useState } from "react";
import { can } from "@/config/roles";
import { type ImportResult, type Product, applyPriceList, exportPriceList, previewPriceList, useFilteredProducts, usePriceListHistory, useProduct, useProducts, useStock } from "@/lib/api/catalogue";
import { ApiError } from "@/lib/api/client";
import { useErpItems } from "@/lib/api/erp";
import { formatCount, formatMoney, tidyCategory } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox, TABLE_HEAD_ROW } from "@/components/DataTable";
import { ExportButtons, ExportIconMenu } from "@/components/ExportButtons";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";
import { ChangeHistory } from "@/components/products/ChangeHistory";
import { ProductDrawer, ProductPanel } from "@/components/products/ProductPanel";
import { PhoneOpenList } from "@/components/PhoneAccordion";
import { LAPTOP_ONLY, PRODUCT_TOOLS, TOOL_BUTTONS, type ProductTool, ProductToolsMenu } from "@/components/products/ProductToolsMenu";
import { ProductWorkbook } from "@/components/products/ProductWorkbook";
import { AddProductForm } from "@/components/products/AddProductForm";
import { ErpImport } from "@/components/products/ErpImport";
import { ImportHistory } from "@/components/products/ImportHistory";
import { OutdatedQuotes } from "@/components/products/OutdatedQuotes";
import { UnpricedProducts } from "@/components/products/UnpricedProducts";
import { ErpCosts } from "@/components/products/ErpCosts";
import { ErpItems } from "@/components/products/ErpItems";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { Dropdown } from "@/components/Dropdown";
import { useUrlTab } from "@/hooks/useRemembered";
import { useSearchParams } from "next/navigation";

import { InlineLoading } from "@/components/PageSpinner";
/** Bug 6: the Inventory page's On hand, in the item's unit. */
type StockOnHand = { onHand: number; unit: string };

/** Team rule: the MOQ is the first number of the Inventory unit ("1*500 PCS" → 1); the product's own MOQ when the unit has none. */
const moqOf = (product: Product, stock: StockOnHand | undefined) => {
  const firstNumber = stock?.unit.match(/^\s*(\d+)\s*\*/)?.[1];
  return firstNumber ? Number(firstNumber) : product.moq;
};

const columnsFor = (stockOf: (productId: string) => StockOnHand | undefined, categoryOf: (product: Product) => string): Column<Product>[] => [
  // Usability review (18 Dec): the name alone (no SKU line under it), and no Delivery column.
  { label: "Catalog", cell: (product) => product.name, width: "32%" },
  // A long category wraps to a second line instead of "Contain…" (usability review, 18 Dec).
  { label: "Category", cell: categoryOf, width: "22%", wrap: true },
  // Usability review (18 Dec): the MOQ number only, no "1 unit = 500 pcs" line under it.
  { label: "MOQ", cell: (product) => moqOf(product, stockOf(product.id))?.toLocaleString() ?? "—", width: "14%" },
  { label: "In stock", cell: (product) => stockText(stockOf(product.id)), width: "16%" },
  { label: "Price", cell: (product) => (product.is_quotable ? "Quotable" : "Not quotable"), sub: (product) => (product.is_active ? undefined : "Inactive"), width: "16%" },
];

/** Only the on-hand count (team request): no unit, no label. */
const stockText = (stock: StockOnHand | undefined) => (stock ? formatCount(String(stock.onHand)) : "—");

type RowError = ImportResult["errors"][number];

/** The bad rows of a check or of a refused save (422 price_list_rows carries them as `errors`). */
function RowErrors({ errors }: { errors: RowError[] }) {
  return (
    <div className="animate-enter space-y-1 rounded-3xl border border-neutral-200 p-5 text-sm">
      <p className="font-semibold">Nothing saved: {errors.length} {errors.length === 1 ? "row" : "rows"} to fix</p>
      {errors.map((error) => (
        <p key={`${error.row}-${error.field}`} className="text-neutral-600">
          Row {error.row} · {error.field}: {error.error}
        </p>
      ))}
    </div>
  );
}

/**
 * #210 / #212 (16 Dec): what the file would change, before anything is saved: each tier with its old and new price
 * (a big move marked), the open quotes that would expire, and the extra confirm a big move needs.
 */
function PriceListPreview({ preview, confirmed, onConfirm }: { preview: ImportResult; confirmed: boolean; onConfirm: (value: boolean) => void }) {
  const money = (value: string | null) => (value === null ? "—" : formatMoney(value));
  // Team review (18 Dec): the product's name as the title, its code small and grey under it.
  const { data: products } = useProducts();
  const nameOfSku = (sku: string) => products?.find((product) => product.sku === sku)?.name;
  const moveOf = (tier: ImportResult["tiers"][number]) => `${tier.move_pct === null ? "new" : `${Number(tier.move_pct) > 0 ? "+" : ""}${tier.move_pct}%`}${tier.big ? " · big" : ""}`;
  return (
    <div className="animate-enter space-y-4 rounded-3xl border border-neutral-200 p-5 text-sm">
      <p className="font-semibold">Check: {preview.tiers.length} price {preview.tiers.length === 1 ? "tier" : "tiers"} in the file. Nothing is saved yet.</p>
      {/* Phone (team, 23 Dec): a tap-to-open row per tier: the product and its move, then quantity and prices. */}
      <PhoneOpenList
        items={preview.tiers}
        keyOf={(tier) => `${tier.row}-${tier.sku}-${tier.min_qty}`}
        summary={(tier) => (
          <p className={`flex justify-between gap-3 text-sm ${tier.big ? "font-semibold" : "font-medium"}`}>
            <span className="min-w-0 truncate">{nameOfSku(tier.sku) ?? tier.sku}</span>
            <span className="shrink-0 tabular-nums">{moveOf(tier)}</span>
          </p>
        )}
        details={(tier) => ({
          facts: [
            ["Quantity", `${formatCount(tier.min_qty)} – ${tier.max_qty ? formatCount(tier.max_qty) : "and up"}`],
            ["Minimum", `${money(tier.old_min_price)} → ${money(tier.new_min_price)}`],
            ["Maximum", `${money(tier.old_price)} → ${money(tier.new_price)}`],
          ],
        })}
      />
      <div className="overflow-x-auto max-lg:hidden">
        <table className="table-hover w-full min-w-[640px] text-sm">
          <thead>
            <tr className={TABLE_HEAD_ROW}>
              <th className="py-1.5 pr-3">Product</th>
              <th className="py-1.5 pr-3">Quantity</th>
              <th className="py-1.5 pr-3 text-right">Minimum</th>
              <th className="py-1.5 pr-3 text-right">Maximum</th>
              <th className="py-1.5 text-right">Move</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-dashed divide-neutral-200">
            {preview.tiers.map((tier) => (
              <tr key={`${tier.row}-${tier.sku}-${tier.min_qty}`} className={tier.big ? "font-semibold" : ""}>
                <td className="py-1.5 pr-3">
                  {nameOfSku(tier.sku) ?? tier.sku}
                  {nameOfSku(tier.sku) && <span className="block text-xs font-normal text-neutral-400">{tier.sku}</span>}
                </td>
                <td className="py-1.5 pr-3 tabular-nums">
                  {formatCount(tier.min_qty)} – {tier.max_qty ? formatCount(tier.max_qty) : "and up"}
                </td>
                {/* Minimum = the floor price, Maximum = the list price, as on the price tiers. */}
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {money(tier.old_min_price)} → {money(tier.new_min_price)}
                </td>
                <td className="py-1.5 pr-3 text-right tabular-nums">
                  {money(tier.old_price)} → {money(tier.new_price)}
                </td>
                <td className="py-1.5 text-right tabular-nums">{moveOf(tier)}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {preview.expiring_quotes.length > 0 && (
        <div className="space-y-1">
          <p className="font-medium">These open quotations would expire (a negotiated one keeps its own end date):</p>
          {preview.expiring_quotes.map((quote) => (
            <p key={quote.version_id} className="text-neutral-600">
              {quote.deal_number}, quote version {quote.version_no}: {quote.changed_lines.join(", ")} · price goes {quote.direction}
              {quote.negotiated ? " · negotiated: keeps its end date" : ""}
            </p>
          ))}
        </div>
      )}
      {preview.needs_confirm && (
        <label className="flex items-start gap-2 font-medium">
          <input type="checkbox" className="mt-1 accent-black" checked={confirmed} onChange={(event) => onConfirm(event.target.checked)} />
          <span>Some prices move more than {preview.big_change_pct ?? "30"}% (in bold). I checked them: save them as they are.</span>
        </label>
      )}
    </div>
  );
}

/**
 * §5 / §10 the price list as Excel, like the product workbook: download it, change prices, upload it. The upload
 * is checked first and shown (#210 / #212); Apply saves it. Any bad row saves nothing and the rows to fix are listed.
 * Uploading is for those who edit prices.
 */
function PriceListPanel({ canImport, onClose }: { canImport: boolean; onClose: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  const [file, setFile] = useState<File | null>(null);
  const [preview, setPreview] = useState<ImportResult | null>(null);
  const [saved, setSaved] = useState<ImportResult | null>(null);
  const [problem, setProblem] = useState<ApiError | null>(null);
  const [confirmed, setConfirmed] = useState(false);
  const [isBusy, setIsBusy] = useState(false);

  const check = async (picked: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!picked) return;
    setIsBusy(true);
    setFile(picked);
    setPreview(null);
    setSaved(null);
    setProblem(null);
    setConfirmed(false);
    const answer = await previewPriceList(picked);
    if (answer instanceof ApiError) setProblem(answer);
    else setPreview(answer);
    setIsBusy(false);
  };

  const apply = async () => {
    if (!file || !preview) return;
    setIsBusy(true);
    const answer = await applyPriceList(file, preview.needs_confirm && confirmed);
    setIsBusy(false);
    if (answer instanceof ApiError) return setProblem(answer);
    setSaved(answer);
    setPreview(null);
    setFile(null);
  };

  const refusedRows = (problem?.details.errors as RowError[] | undefined) ?? [];
  const canApply = preview !== null && preview.errors.length === 0 && preview.tiers.length > 0 && (!preview.needs_confirm || confirmed);

  return (
    <section className="animate-enter panel space-y-5 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Price list</h2>
          <p className={`text-xs text-neutral-500 ${LAPTOP_ONLY}`}>Keep the column headings of the downloaded file as they are: sku (product code), min_qty and max_qty (from and to quantity), list_price (maximum), min_price (minimum) and currency. Every row is checked first: if one row has an error, nothing is saved.</p>
        </div>
        <button onClick={onClose} className={`press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover-white hover:text-black ${LAPTOP_ONLY}`}>
          Close
        </button>
      </div>

      <div className={TOOL_BUTTONS}>
        <Button variant="secondary" onClick={() => void exportPriceList()}>
          <FileDown className="size-4" /> 1. Download price list
        </Button>
        {canImport && (
          <>
            <input ref={fileInput} type="file" accept=".xlsx" hidden onChange={(event) => void check(event.target.files?.[0])} />
            <Button variant={preview ? "secondary" : "primary"} disabled={isBusy} onClick={() => fileInput.current?.click()}>
              <FileUp className="size-4" /> {isBusy && !preview ? "Checking…" : "2. Upload and check"}
            </Button>
            {preview && (
              <Button disabled={isBusy || !canApply} onClick={() => void apply()}>
                {isBusy ? "Saving…" : "3. Apply"}
              </Button>
            )}
          </>
        )}
        <Button variant="secondary" onClick={onClose} className="lg:hidden">
          Close
        </Button>
      </div>

      {preview && (preview.errors.length ? <RowErrors errors={preview.errors} /> : <PriceListPreview preview={preview} confirmed={confirmed} onConfirm={setConfirmed} />)}
      {problem && (
        <div role="alert" className="animate-enter space-y-2">
          {refusedRows.length > 0 ? <RowErrors errors={refusedRows} /> : <p className="rounded-3xl border border-black p-5 text-sm font-medium">{problem.message}</p>}
        </div>
      )}
      {saved && <div className="animate-enter rounded-3xl bg-black p-5 text-sm text-white">Saved: {saved.saved} rows.</div>}
    </section>
  );
}

/** §20.7 the product catalogue, its price list (Excel in and out) and the price list's change history. */
export function ProductsScreen() {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  // Bug 4: the Arifaa category from the ERP file (#287), matched by SKU; the ERP list is open to the manager, MD and admin only.
  const { data: erpItems } = useErpItems("all", can(role, "SEE_ERP_ITEMS"));
  const categoryOf = (product: Product) => {
    const erpCategory = erpItems?.find((item) => item.sku === product.sku)?.category;
    return tidyCategory(erpCategory ?? product.category_code);
  };
  // The full catalogue gives the category list; the table shows the backend's filtered list.
  const { data: allProducts } = useProducts();
  const [category, setCategory] = useState("");
  const [isQuotableOnly, setIsQuotableOnly] = useState(false);
  const { data: products, error } = useFilteredProducts({ category, quotable: isQuotableOnly });
  const categories = [...new Set((allProducts ?? []).map((product) => product.category_code))].sort();
  const [search, setSearch] = useState("");
  // ?product=<id> (from the search) opens one product.
  const searchParams = useSearchParams();
  const [openId, setOpenId] = useState<string | null>(searchParams.get("product"));
  // One catalogue tool open at a time, chosen from the Import / export menu.
  // A global search result can open a tool by its address (?tool=priceList, team review 23 Dec).
  const [tool, setTool] = useState<ProductTool | null>(() => (PRODUCT_TOOLS as readonly string[]).includes(searchParams.get("tool") ?? "") ? (searchParams.get("tool") as ProductTool) : null);
  const { data: history } = usePriceListHistory(tool === "history");
  const { data: stock } = useStock();
  const canEditPrices = can(role, "EDIT_PRICES");
  const canUseWorkbook = can(role, "USE_WORKBOOK");
  const closeTool = () => {
    setTool(null);
    // Closed for good: a refresh does not open it again from the address.
    const url = new URL(window.location.href);
    if (!url.searchParams.has("tool")) return;
    url.searchParams.delete("tool");
    window.history.replaceState(window.history.state, "", url);
  };
  // #317 / #205 (16 Dec): one product at a time (manager / MD)
  const [isAdding, setIsAdding] = useState(false);
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
  // WP-D12 / #112: the ERP items (manager, admin, MD) and their costs (manager, MD) beside the catalogue.
  const [view, setView] = useUrlTab<"PRODUCTS" | "ERP_ITEMS" | "ERP_COSTS" | "REPRICE">("view", "PRODUCTS", ["PRODUCTS", "ERP_ITEMS", "ERP_COSTS", "REPRICE"]);
  // The Import / export tools belong to the catalogue: picked from ERP items, ERP costs or Reprice, they open on it.
  const openTool = (next: ProductTool) => (setView("PRODUCTS"), setTool(next));
  const views = [
    { id: "PRODUCTS" as const, label: "Catalog" },
    ...(can(role, "SEE_ERP_ITEMS") ? [{ id: "ERP_ITEMS" as const, label: "ERP items" }] : []),
    ...(can(role, "SEE_ERP_COSTS") ? [{ id: "ERP_COSTS" as const, label: "ERP costs" }] : []),
    // Team review (22 Dec): the quotes to re-price and the products that can't be quoted, on their own tab.
    ...(can(role, "REPRICE_QUOTES") || can(role, "SEE_UNPRICED") ? [{ id: "REPRICE" as const, label: "Reprice" }] : []),
  ];

  const needle = search.trim().toLowerCase();
  const visible = products?.filter((product) => !needle || `${product.name} ${product.sku} ${product.category_code}`.toLowerCase().includes(needle)) ?? [];
  // An opened product is loaded on its own (GET /v1/products/{id}), so the panel shows it as it is now.
  const openProduct = useProduct(openId);
  const stockOf = (productId: string): StockOnHand | undefined => {
    const item = stock?.find((entry) => entry.product_id === productId);
    return item ? { onHand: Number(item.quantity), unit: item.unit } : undefined;
  };

  const canAdd = can(role, "EDIT_PRODUCTS") && !isAdding;
  const catalogFilters = (
    <>
      <Dropdown
        label="Category"
        value={category}
        options={[{ value: "", label: "All categories" }, ...categories.map((code) => ({ value: code, label: tidyCategory(code) }))]}
        onChange={setCategory}
        // The same type as the search placeholder and the Leads filters: semibold, slightly spaced, dark grey.
        className={`glass h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm outline-none hover-white ${category ? "text-black" : "text-neutral-600"}`}
      />
      <button
        type="button"
        aria-pressed={isQuotableOnly}
        onClick={() => setIsQuotableOnly((only) => !only)}
        className={`press h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm transition-colors ${isQuotableOnly ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}
      >
        Quotable only
      </button>
    </>
  );
  return (
    <>
      <PageHeader title="Catalog">
        <div className="hidden flex-wrap gap-2 lg:flex">
          <ProductToolsMenu canUseWorkbook={canUseWorkbook} onOpen={openTool} />
          <ExportButtons entity="products" />
          {canAdd && (
            <Button onClick={() => setIsAdding(true)}>
              <Plus className="size-4" /> Add product
            </Button>
          )}
        </div>
      </PageHeader>
      {isAdding && (
        <div className="mb-4">
          <AddProductForm categories={categories} onClose={() => setIsAdding(false)} />
        </div>
      )}

      {views.length > 1 && (
        <div className="mb-4 hidden lg:flex">
          <SegmentedControl options={views} value={view} onChange={setView} label="Catalogue view" />
        </div>
      )}
      {/* Phone and tablet (team review, 22 Dec): filter, download and + icons in the right corner; a tap on the filter
          icon shows Import / export, the Catalog / ERP / Reprice picker and, on the catalogue, its filters. */}
      <div className="mb-4 lg:hidden">
        {/* Above the open filters (z-30) too, so the download menu opens over them, not behind them (team, 26 Dec). */}
        <div className="relative z-40 flex items-center justify-end gap-2">
          <FiltersButton isOpen={areFiltersOpen} count={(category ? 1 : 0) + (isQuotableOnly ? 1 : 0)} onToggle={() => setAreFiltersOpen((open) => !open)} />
          <ExportIconMenu entity="products" alignRight />
          {canAdd && (
            <Button aria-label="Add product" onClick={() => setIsAdding(true)} className="size-10 px-0!">
              <Plus className="size-4" />
            </Button>
          )}
        </div>
        {areFiltersOpen && (
          // Above the list under it (its cards are layers of their own), so the Import / export menu can be picked.
          <div className="animate-enter relative z-30 mt-2 flex flex-wrap items-center gap-2">
            <div className="flex w-full items-center gap-2">
              <ProductToolsMenu canUseWorkbook={canUseWorkbook} onOpen={openTool} />
              {views.length > 1 && (
                <div className="min-w-0 flex-1">
                  <SegmentedControl options={views} value={view} onChange={setView} label="Catalogue view" />
                </div>
              )}
            </div>
            {/* Category and Quotable only: two equal boxes in one line. */}
            {view === "PRODUCTS" && <div className="grid w-full grid-cols-2 gap-2 *:min-w-0 [&>*>button]:w-full [&>button]:w-full">{catalogFilters}</div>}
          </div>
        )}
      </div>
      {view === "ERP_ITEMS" ? (
        <ErpItems />
      ) : view === "ERP_COSTS" ? (
        <ErpCosts />
      ) : view === "REPRICE" ? (
        <>
          {/* D64: after a price-list change, the sent quotes to re-price (manager / MD). */}
          <OutdatedQuotes showEmpty />
          <UnpricedProducts onOpen={setOpenId} />
        </>
      ) : (
        <>

          <div className="mb-4 hidden flex-wrap items-center gap-2 lg:flex">
            <SearchBox value={search} onChange={setSearch} placeholder="Search" />
            {catalogFilters}
          </div>

          {tool && (
            <div data-find="catalog-tool" className="mb-4">
              {tool === "erp" && <ErpImport onClose={closeTool} />}
              {tool === "imports" && <ImportHistory onClose={closeTool} />}
              {tool === "workbook" && <ProductWorkbook onClose={closeTool} />}
              {tool === "priceList" && <PriceListPanel canImport={canEditPrices} onClose={closeTool} />}
              {tool === "history" && (
                <div className="animate-enter space-y-3">
                  {/* The table has its own frame, so just a heading above it (no box in a box). */}
                  <div className="flex items-center justify-between px-1">
                    <h2 className="text-lg font-medium tracking-tight">Price list changes</h2>
                    <button onClick={closeTool} className="press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover-white hover:text-black">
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
            <DataTable phoneSearch={{ value: search, onChange: setSearch }}
              rows={visible}
              columns={columnsFor(stockOf, categoryOf)}
              rowKey={(product) => product.id}
              activeKey={openId}
              onRowClick={(product) => setOpenId(product.id)}
              emptyText="No products found"
              phoneOpenLabel="Open product"
              // Phone and tablet (team review, 22 Dec): the product name and its category; a tap opens it as before.
              // Real data (24 Dec): a long name wraps to two lines on a phone, not cut to "…" (as in every phone list).
              mobileCard={(product) => (
                <>
                  <p className="line-clamp-2 wrap-break-word text-sm font-semibold">{product.name}</p>
                  <p className="mt-0.5 truncate text-xs text-neutral-600">{categoryOf(product)}</p>
                </>
              )}
            />
          ) : (
            <LoadingState />
          )}
        </>
      )}
      {openId && (view === "PRODUCTS" || view === "REPRICE") && (
        <ProductDrawer onClose={() => setOpenId(null)}>
          {openProduct.data?.id === openId ? (
            <ProductPanel product={openProduct.data} onClose={() => setOpenId(null)} />
          ) : openProduct.error ? (
            <ErrorState message={openProduct.error.message} />
          ) : (
            <InlineLoading />
          )}
        </ProductDrawer>
      )}
    </>
  );
}
