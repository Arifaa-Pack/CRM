"use client";

import { Check, X } from "lucide-react";
import { useState } from "react";
import { can } from "@/config/roles";
import { type StockItem, setStock, useProducts, useStock } from "@/lib/api/catalogue";
import { formatCount, humanize, tidyCategory } from "@/lib/format";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { Dropdown } from "@/components/Dropdown";
import { INPUT } from "@/components/forms";
import { CONTROL, ClearFiltersButton, FiltersButton } from "@/components/pipeline/PipelineToolbar";
import { CAPS_LABEL, ErrorState, LoadingState, PageHeader, SegmentedControl } from "@/components/ui";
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
    // Team review (19 Dec): the same box as every other form field, not highlighted when Edit opens it, and nothing
    // written inside it (the Unit column already says the unit).
    <span className="block w-full max-w-36">
      <input
        type="number"
        min="0"
        step="any"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        onKeyDown={(event) => event.key === "Enter" && onEnter()}
        aria-label={`Quantity on hand (${item.unit})`}
        className={`${INPUT} h-9 tabular-nums`}
      />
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
        {/* Team review (19 Dec): shaped like a form's text box; on hover or click the whole edge turns black, all round.
            No grow-on-hover: inside the table cell (which cuts off what spills out) only part of the edge showed. */}
        <button type="button" onClick={() => setDraft({ id: item.id, value: item.quantity })} className="h-9 shrink-0 cursor-pointer rounded-full border border-neutral-300 bg-neutral-50 px-5 text-sm font-medium outline-none! transition-colors hover:border-black hover:bg-white focus:border-black focus:bg-white">
          Edit
        </button>
      </span>
    );

  const onHand = (item: StockItem) => (isEditing(item) && draft ? <QuantityInput item={item} value={draft.value} onChange={(value) => setDraft({ id: item.id, value })} onEnter={() => save(item)} /> : formatCount(item.quantity));

  // Team review (19 Dec): even spacing across the card: Item a little wider, then Unit, On hand, Available and Edit in
  // equal columns, so Edit sits one even step after Available instead of far off at the right edge.
  const columns: Column<StockItem>[] = [
    { label: "Item", cell: (item) => nameOf(item), width: "30%" },
    // Team review (21 Dec): the type (Finished…) in its own column, headed Status.
    { label: "Status", cell: (item) => humanize(item.item_type), width: "12%" },
    // Its own column (team request), so the numbers are plain counts in this unit.
    { label: "Unit", cell: (item) => item.unit, width: "15%" },
    { label: "On hand", cell: onHand, width: "15%" },
    { label: "Available", cell: (item) => <span className="font-semibold">{formatCount(availableOf(item))}</span>, width: "14%" },
    { label: "", cell: actions, width: "14%" },
  ];

  const needle = search.trim().toLowerCase();
  const ofKind = stock?.filter((item) => kind === "all" || item.item_type === kind) ?? [];
  const shown = ofKind.filter(
    (item) => (!itemName || nameOf(item) === itemName) && (!unit || item.unit === unit) && (!needle || `${nameOf(item)} ${item.material_code ?? ""}`.toLowerCase().includes(needle)),
  );
  // The filters list what this tab holds, A to Z.
  const sortedSet = (values: string[]) => [...new Set(values)].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: "base" }));
  const itemOptions = sortedSet(ofKind.map(nameOf)).map((name) => ({ value: name, label: name }));
  const unitOptions = sortedSet(ofKind.map((item) => item.unit)).map((value) => ({ value, label: value }));
  const filterCount = Number(Boolean(itemName)) + Number(Boolean(unit));
  const picker = "min-w-0 flex-1 px-4 sm:flex-none";
  const tabs = (Object.keys(KIND_LABEL) as Kind[]).map((id) => ({ id, label: `${KIND_LABEL[id]} (${stock?.filter((item) => id === "all" || item.item_type === id).length ?? 0})` }));

  return (
    <>
      <PageHeader title="Inventory">
        {/* Phone and tablet (team review, 22 Dec): the tab bar, full width under the title. */}
        {stock && (
          <div className="w-full lg:w-auto">
            <SegmentedControl options={tabs} value={kind} onChange={(next) => (setKind(next), setItemName(""))} label="Kind" phoneChips />
          </div>
        )}
      </PageHeader>
      {/* Phone and tablet (team review, 22 Dec): the filter and download icons in the right corner. */}
      <div className="mb-4 flex flex-wrap items-center gap-2 max-lg:justify-end">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <FiltersButton isOpen={areFiltersOpen} count={filterCount} onToggle={() => setFiltersOpen((open) => !open)} />
        {filterCount > 0 && <ClearFiltersButton onClear={() => (setItemName(""), setUnit(""))} />}
        <CsvButton
          iconOnPhone
          fileName="inventory"
          rows={shown}
          columns={[["Item", nameOf], ["Kind", (item) => humanize(item.item_type)], ["Unit", (item) => item.unit], ["On hand", (item) => item.quantity], ["Available", availableOf]]}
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
        <DataTable
          rows={shown}
          columns={columns}
          rowKey={(item) => item.id}
          minWidth={900}
          emptyText="No stock yet"
          // Phone and tablet (team review, 22 Dec): the item name only; a tap opens its numbers and Edit under it.
          mobileCard={(item) => (
            <>
              <p className="truncate text-sm font-semibold">{nameOf(item)}</p>
              {/* Team review (22 Dec): one important fact, what can still be promised. */}
              <p className="mt-0.5 text-xs text-neutral-600">
                Available {formatCount(availableOf(item))} of {formatCount(item.quantity)}
              </p>
            </>
          )}
          phoneExpanded={(item) => (
            <div className="rounded-2xl bg-white p-4 shadow-sm ring-1 ring-black/5">
              <dl className="grid grid-cols-[5.5rem_1fr] items-center gap-x-3 gap-y-2.5 text-sm">
                {(
                  [
                    ["Status", humanize(item.item_type)],
                    ["Unit", item.unit],
                    ["On hand", onHand(item)],
                    ["Available", <span key="available" className="font-semibold">{formatCount(availableOf(item))}</span>],
                  ] as const
                ).map(([label, value]) => (
                  <div key={label} className="contents">
                    <dt className={CAPS_LABEL}>{label}</dt>
                    <dd className="min-w-0 wrap-break-word">{value}</dd>
                  </div>
                ))}
              </dl>
              {canEdit && <div className="mt-4">{actions(item)}</div>}
            </div>
          )}
          showMoreOnPhone
        />
      ) : (
        <LoadingState />
      )}
    </>
  );
}
