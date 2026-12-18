"use client";

import { Pencil, X } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { can } from "@/config/roles";
import type { Schemas } from "@/lib/api/client";
import { type Product, type ProductEdit, editProduct, useProductHistory } from "@/lib/api/catalogue";
import { formatDateTime, humanize, tidyCategory } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";
import { TextInput } from "@/components/forms";
import { ChangeHistory } from "@/components/products/ChangeHistory";
import { PriceTiers } from "@/components/products/PriceTiers";
import { type Column, DataTable } from "@/components/DataTable";
import { Button, CAPS_LABEL, SegmentedControl } from "@/components/ui";

const TABS = [
  { id: "quoting", label: "Quoting" },
  { id: "prices", label: "Prices" },
  { id: "history", label: "History" },
] as const;

type Tab = (typeof TABS)[number]["id"];

type PackingItem = Schemas["PackingItemOut"];

const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));

type Fact = [label: string, value: ReactNode];

/**
 * Usability review (18 Dec): the Quoting tab in the same table format as History: DETAIL / VALUE headings, one row
 * per fact. Empty values are skipped.
 */
function FactTable({ facts }: { facts: Fact[] }) {
  const rows = facts.filter(([, value]) => value !== undefined && value !== null && value !== false && value !== "");
  const columns: Column<Fact>[] = [
    { label: "Detail", cell: ([label]) => label, width: "45%" },
    { label: "Value", cell: ([, value]) => value },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={([label]) => label} minWidth={360} emptyText="No details yet" />;
}

/** 2.9 (#288): the ERP packing items, as a table. */
const PACKING_COLUMNS: Column<PackingItem>[] = [
  { label: "Item", cell: (item) => item.description, width: "34%" },
  { label: "SKU", cell: (item) => item.sku, width: "20%" },
  { label: "Brand", cell: (item) => item.brand ?? "—", width: "16%" },
  { label: "Packing", cell: (item) => item.packing ?? "—", width: "15%" },
  { label: "Category", cell: (item) => (item.category ? tidyCategory(item.category) : "—"), width: "15%" },
];

/** The product opens beside the list (never off-screen above it); a click outside or Escape closes it. */
export function ProductDrawer({ children, onClose }: { children: ReactNode; onClose: () => void }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismiss(panelRef, true, onClose);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div ref={panelRef} role="dialog" aria-label="Product" className="animate-enter scroll-thin h-full w-full max-w-2xl overflow-y-auto bg-neutral-50 p-5 shadow-2xl md:rounded-l-[2rem] md:p-7">
        {children}
      </div>
    </div>
  );
}

/** D22: the fields the CRM owns. Shown as values; the manager / MD changes them with Edit → Save. */
function CrmFields({ product, canEdit }: { product: Product; canEdit: boolean }) {
  const initial = {
    moq: product.moq?.toString() ?? "",
    // #282 / #284 (16 Dec): a unit is the ERP pack; a carton is only the shipping carton (N units)
    pieces_per_unit: (product.pieces_per_unit ?? product.carton_qty)?.toString() ?? "",
    units_per_carton: product.units_per_carton?.toString() ?? "",
    unit: product.unit,
    lead_min: product.default_lead_days_min?.toString() ?? "",
    lead_max: product.default_lead_days_max?.toString() ?? "",
    is_quotable: product.is_quotable,
    is_active: product.is_active,
  };
  const [form, setForm] = useState(initial);
  const [isEditing, setIsEditing] = useState(false);
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const isChanged = JSON.stringify(form) !== JSON.stringify(initial);

  if (!isEditing) {
    return (
      <div className="space-y-4">
        <FactTable
          facts={[
            ["MOQ", product.moq?.toLocaleString()],
            // Usability review (18 Dec): plain numbers, like MOQ ("500", not "1 unit = 500 pcs").
            ["Pieces per unit", form.pieces_per_unit && Number(form.pieces_per_unit).toLocaleString("en-AE")],
            ["Units per shipping carton", form.units_per_carton && Number(form.units_per_carton).toLocaleString("en-AE")],
            ["Delivery", product.default_lead_days_min !== null && `${product.default_lead_days_min}–${product.default_lead_days_max} days`],
            ["Quotable", product.is_quotable ? "Yes" : "No"],
            ["Active", product.is_active ? "Yes" : "No"],
          ]}
        />
        {canEdit && (
          <Button variant="secondary" onClick={() => (setForm(initial), setIsEditing(true))}>
            <Pencil className="size-4" /> Edit
          </Button>
        )}
      </div>
    );
  }

  const save = async () => {
    const edit: ProductEdit = {
      moq: toNumber(form.moq),
      pieces_per_unit: toNumber(form.pieces_per_unit),
      units_per_carton: toNumber(form.units_per_carton),
      unit: form.unit.trim() || null,
      default_lead_days_min: toNumber(form.lead_min),
      default_lead_days_max: toNumber(form.lead_max),
      is_quotable: form.is_quotable,
      is_active: form.is_active,
    };
    if (await editProduct(product, edit)) setIsEditing(false);
  };

  const toggle = (key: "is_quotable" | "is_active", label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={form[key]} onChange={(event) => update({ [key]: event.target.checked })} className="size-4 accent-black" />
      {label}
    </label>
  );

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        void save();
      }}
    >
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <TextInput label="MOQ" type="number" min="1" value={form.moq} onChange={(event) => update({ moq: event.target.value })} />
        <TextInput label="Pieces per unit" type="number" min="1" value={form.pieces_per_unit} onChange={(event) => update({ pieces_per_unit: event.target.value })} />
        <TextInput label="Units per shipping carton" type="number" min="1" value={form.units_per_carton} onChange={(event) => update({ units_per_carton: event.target.value })} />
        <TextInput label="Unit" value={form.unit} onChange={(event) => update({ unit: event.target.value })} maxLength={16} />
        <TextInput label="Delivery days from" type="number" min="0" max="365" value={form.lead_min} onChange={(event) => update({ lead_min: event.target.value })} />
        <TextInput label="Delivery days to" type="number" min="0" max="365" value={form.lead_max} onChange={(event) => update({ lead_max: event.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-5">
        {toggle("is_quotable", "Quotable")}
        {toggle("is_active", "Active")}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Button type="submit" disabled={!isChanged}>
          Save
        </Button>
        <Button type="button" variant="secondary" onClick={() => setIsEditing(false)}>
          Cancel
        </Button>
        {isChanged && <span className="text-xs font-medium text-neutral-500">Unsaved changes</span>}
      </div>
    </form>
  );
}

/** One product in tabs: quoting fields and specification, price tiers, its history. */
// The panel gets the product as GET /v1/products/{id} answers it, which adds the ERP file's category (#287).
export function ProductPanel({ product, onClose }: { product: Product & { erp_category?: string | null; packing_items?: PackingItem[] }; onClose: () => void }) {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  const [tab, setTab] = useState<Tab>("quoting");
  // Each tab loads its own data when it is opened.
  const { data: history } = useProductHistory(tab === "history" ? product.id : null);
  const specEntries = Object.entries(product.spec).map(([key, value]): [string, string] => [humanize(key), String(value)]);

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-light tracking-tight">{product.name}</h2>
          <p className="mt-1 text-sm text-neutral-500">
            {product.sku} · {product.erp_category ? tidyCategory(product.erp_category) : humanize(product.category_code)}
            {product.custom_printing && " · custom printing available"}
          </p>
          {product.cms_synced_at && <p className="text-xs text-neutral-500">Details from the CMS, {formatDateTime(product.cms_synced_at)}</p>}
        </div>
        <button onClick={onClose} aria-label="Close" className="press grid size-9 shrink-0 place-items-center rounded-full hover-white">
          <X className="size-4" />
        </button>
      </header>

      <div className="overflow-x-auto">
        <SegmentedControl options={TABS} value={tab} onChange={setTab} label="Product section" />
      </div>

      {tab === "quoting" && (
        <div className="space-y-6">
          <CrmFields key={product.id} product={product} canEdit={can(role, "EDIT_PRODUCTS")} />
          {specEntries.length > 0 && (
            <div>
              <h3 className={`mb-3 px-1 ${CAPS_LABEL}`}>Specification</h3>
              <FactTable facts={specEntries} />
            </div>
          )}
          {/* 2.9 (#288): the ERP packing items that name this product's model (outer cartons, lids). */}
          {(product.packing_items ?? []).length > 0 && (
            <div>
              <h3 className={`mb-3 px-1 ${CAPS_LABEL}`}>Packing items</h3>
              <DataTable
                rows={product.packing_items!}
                columns={PACKING_COLUMNS}
                rowKey={(item) => item.sku}
                minWidth={520}
                mobileCard={(item) => (
                  <>
                    <p className="text-sm font-semibold">{item.description}</p>
                    <p className="truncate text-xs font-medium text-neutral-600">{[item.sku, item.brand, item.packing].filter(Boolean).join(" · ")}</p>
                  </>
                )}
              />
            </div>
          )}
        </div>
      )}
      {tab === "prices" && <PriceTiers product={product} canEdit={can(role, "EDIT_PRICES")} />}
      {tab === "history" && <ChangeHistory changes={history} nameOf={(id) => nameOf(id)} showProduct={false} />}
      {/* 4 Dec (§1.4): manager / MD, soft; a deleted product is also switched off for quoting. */}
      {can(role, "DELETE_RECORDS") && (
        <div className="border-t border-dashed border-neutral-200 pt-3">
          <DeleteRecord kind="product" id={product.id} label="Product" warning="It is also switched off for quoting." onDeleted={onClose} />
        </div>
      )}
    </section>
  );
}
