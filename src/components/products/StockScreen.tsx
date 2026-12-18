"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
import { type StockItem, setStock, useProducts, useStock } from "@/lib/api/catalogue";
import { formatCount, humanize, tidyCategory, unitLabel } from "@/lib/format";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { INPUT } from "@/components/forms";
import { Dropdown } from "@/components/Dropdown";
import { CONTROL, ClearFiltersButton, FiltersButton } from "@/components/pipeline/PipelineToolbar";
import { Button, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";
import { CsvButton } from "@/components/ExportButtons";

type Kind = "all" | "product" | "material";
const KIND_LABEL: Record<Kind, string> = { all: "All", product: "Products", material: "Materials" };

/** On hand minus reserved: what can still be promised (shown, never sent). */
const availableOf = (item: StockItem) => Math.max(0, Number(item.quantity) - Number(item.reserved_quantity));

/** The row being edited and the number typed so far. */
interface Draft {
  id: string;
  value: string;
}

/** The quantity box, typed in the item's unit (sent unchanged as StockIn.unit). */
function QuantityInput({ item, value, onChange, onEnter }: { item: StockItem; value: string; onChange: (value: string) => void; onEnter: () => void }) {
  return (
    // The wrapper sets the width: INPUT is w-full, so a width on the input itself is overridden.
    <span className="relative block w-full max-w-40">
      {/* No up/down arrows: they took the room the number needs. */}
      <input
        autoFocus
        type="number"
        min="0"
        step="any"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && onEnter()}
        aria-label={`Quantity on hand (${unitLabel(item.unit)})`}
        className={`${INPUT} h-9 pr-12 [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none [&::-webkit-outer-spin-button]:appearance-none`}
      />
      <span className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-xs text-neutral-400">{unitLabel(item.unit)}</span>
    </span>
  );
}

/** §20.8 stock table: quantity on hand per product or material; manager / admin edit it in place (every change is logged). */
export function StockScreen() {
  const { role } = useSession();
  const { data: stock, error } = useStock();
  const { data: products } = useProducts();
  const [kind, setKind] = useUrlTab<Kind>("tab", "all", ["all", "product", "material"]);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [search, setSearch] = useState("");
  // Usability review (18 Dec): filters beside the search, like Leads: by product (or material) and by unit.
  const [areFiltersOpen, setFiltersOpen] = useState(false);
  const [itemName, setItemName] = useState("");
  const [unit, setUnit] = useState("");
  const canEdit = can(role, "SET_STOCK");
  const nameOf = (item: StockItem) => products?.find((product) => product.id === item.product_id)?.name ?? (item.material_code ? tidyCategory(item.material_code) : "—");

  const isEditing = (item: StockItem) => draft?.id === item.id;
  const canSave = draft !== null && draft.value !== "" && Number(draft.value) >= 0;
  const save = (item: StockItem) => {
    if (!draft || !canSave) return;
    void setStock(item, draft.value).then((result) => result && setDraft(null));
  };

  /** Edit, or Save / Cancel while the row is being edited (icon buttons, so they fit Edit's narrow column). */
  const actions = (item: StockItem) =>
    !canEdit ? null : isEditing(item) ? (
      <span className="flex items-center gap-1">
        <button type="button" aria-label="Save" title="Save" disabled={!canSave} onClick={() => save(item)} className="press grid size-9 place-items-center rounded-full bg-black text-white hover:bg-neutral-800 disabled:bg-neutral-300">
          <Check className="size-4" />
        </button>
        <button type="button" aria-label="Cancel" title="Cancel" onClick={() => setDraft(null)} className="press grid size-9 place-items-center rounded-full text-neutral-500 hover-white hover:text-black">
          <X className="size-4" />
        </button>
      </span>
    ) : (
      <span className="flex">
        <Button variant="secondary" className="h-8 px-4 text-xs" onClick={() => setDraft({ id: item.id, value: item.quantity })}>
          Edit
        </Button>
      </span>
    );

  const onHand = (item: StockItem) => (isEditing(item) && draft ? <QuantityInput item={item} value={draft.value} onChange={(value) => setDraft({ id: item.id, value })} onEnter={() => save(item)} /> : formatCount(item.quantity));

  // A steady rhythm: the four figure columns the same width, all left-aligned, Edit one step after Available.
  // Item takes what is left; Edit's column is only as wide as the button, so it ends near the right edge.
  const columns: Column<StockItem>[] = [
    { label: "Item", cell: (item) => nameOf(item), sub: (item) => humanize(item.item_type) },
    // Its own column (team request), so the numbers are plain counts in this unit.
    { label: "Unit", cell: (item) => unitLabel(item.unit), width: "15%" },
    { label: "On hand", cell: onHand, width: "15%" },
    { label: "Available", cell: (item) => <span className="font-semibold">{formatCount(availableOf(item))}</span>, width: "15%" },
    { label: "", cell: actions, width: "6rem" },
  ];

  /** One item as a card on a phone, with the same edit box and buttons. */
  const card = (item: StockItem) => (
    <>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">{nameOf(item)}</p>
          <p className="text-xs text-neutral-500">{humanize(item.item_type)}</p>
        </div>
        {!isEditing(item) && actions(item)}
      </div>
      {isEditing(item) && draft ? (
        <div className="mt-3 flex items-center gap-2">
          <QuantityInput item={item} value={draft.value} onChange={(value) => setDraft({ id: item.id, value })} onEnter={() => save(item)} />
          {actions(item)}
        </div>
      ) : (
        <p className="mt-2 text-sm">
          On hand {formatCount(item.quantity)} · {unitLabel(item.unit)}
        </p>
      )}
      <p className="mt-0.5 text-xs text-neutral-500">
        <span className="font-semibold text-black">Available {formatCount(availableOf(item))}</span>
      </p>
    </>
  );

  const needle = search.trim().toLowerCase();
  const ofKind = stock?.filter((item) => kind === "all" || item.item_type === kind) ?? [];
  const shown = ofKind.filter(
    (item) => (!itemName || nameOf(item) === itemName) && (!unit || item.unit === unit) && (!needle || `${nameOf(item)} ${item.material_code ?? ""}`.toLowerCase().includes(needle)),
  );
  // The filters list what this tab holds, A to Z.
  const sortedSet = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  const itemOptions = sortedSet(ofKind.map(nameOf)).map((name) => ({ value: name, label: name }));
  const unitOptions = sortedSet(ofKind.map((item) => item.unit)).map((value) => ({ value, label: unitLabel(value) }));
  const filterCount = Number(Boolean(itemName)) + Number(Boolean(unit));
  const picker = "min-w-0 flex-1 px-4 sm:flex-none";
  const tabs = (Object.keys(KIND_LABEL) as Kind[]).map((id) => ({ id, label: `${KIND_LABEL[id]} (${stock?.filter((item) => id === "all" || item.item_type === id).length ?? 0})` }));

  return (
    <>
      <PageHeader title="Inventory">
        {stock && <SegmentedControl options={tabs} value={kind} onChange={(next) => (setKind(next), setItemName(""))} label="Kind" />}
      </PageHeader>
      <div className="mb-4 flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <FiltersButton isOpen={areFiltersOpen} count={filterCount} onToggle={() => setFiltersOpen((open) => !open)} />
        {filterCount > 0 && <ClearFiltersButton onClear={() => (setItemName(""), setUnit(""))} />}
        <CsvButton
          fileName="inventory"
          rows={shown}
          columns={[["Item", nameOf], ["Kind", (item) => humanize(item.item_type)], ["Unit", (item) => unitLabel(item.unit)], ["On hand", (item) => item.quantity], ["Available", availableOf]]}
        />
        {areFiltersOpen && (
          <div className="animate-enter flex w-full flex-wrap items-center gap-2">
            <Dropdown
              label="Product"
              value={itemName}
              options={[{ value: "", label: "All products" }, ...itemOptions]}
              onChange={setItemName}
              searchable
              className={`${CONTROL} ${picker} ${itemName ? "text-black" : ""}`}
            />
            <Dropdown label="Unit" value={unit} options={[{ value: "", label: "All units" }, ...unitOptions]} onChange={setUnit} className={`${CONTROL} ${picker} ${unit ? "text-black" : ""}`} />
          </div>
        )}
      </div>
      {error && !stock ? (
        <ErrorState message={error.message} />
      ) : stock ? (
        <DataTable rows={shown} columns={columns} rowKey={(item) => item.id} minWidth={900} emptyText="No stock yet" mobileCard={card} />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
