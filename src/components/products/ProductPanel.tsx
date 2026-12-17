"use client";

import { Pencil, X } from "lucide-react";
import { type ReactNode, useRef, useState } from "react";
import { can } from "@/config/roles";
import { type Product, type ProductEdit, editProduct, setWebsiteLink, useProductHistory, useWebsiteVariants } from "@/lib/api/catalogue";
import { formatCount, formatDateTime, humanize } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { DeleteRecord } from "@/components/DeleteRecord";
import { TextInput } from "@/components/forms";
import { ChangeHistory } from "@/components/products/ChangeHistory";
import { PriceTiers } from "@/components/products/PriceTiers";
import { Button, DetailList, SegmentedControl } from "@/components/ui";

const TABS = [
  { id: "quoting", label: "Quoting" },
  { id: "prices", label: "Prices" },
  { id: "website", label: "Website" },
  { id: "changes", label: "Changes" },
] as const;

type Tab = (typeof TABS)[number]["id"];

const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));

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
        <DetailList
          items={[
            ["MOQ", product.moq?.toLocaleString()],
            ["Pieces per unit", form.pieces_per_unit && `1 unit = ${Number(form.pieces_per_unit).toLocaleString("en-AE")} ${product.unit}`],
            ["Units per shipping carton", form.units_per_carton && `${form.units_per_carton} units`],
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

/**
 * D61: which website product this ERP item (a variant) belongs to: link or unlink it when the automatic match was
 * unsure or wrong; and the website product's sellable variants as the AI describes them (no amounts).
 */
function WebsiteLink({ product, canLink }: { product: Product; canLink: boolean }) {
  const [cmsProductId, setCmsProductId] = useState(product.cms_product_id ?? "");
  const { data: variants } = useWebsiteVariants(product.cms_product_id);
  const isChanged = cmsProductId.trim() !== (product.cms_product_id ?? "");

  return (
    <div className="space-y-4">
      <DetailList
        items={[
          ["Website product", product.cms_product_id ? "Linked" : "Not linked"],
          ["On the website", product.cms_published ? "Published" : "Hidden"],
        ]}
      />
      {canLink && (
        <div className="flex flex-wrap items-end gap-2">
          <TextInput label="Website product id" className="min-w-0 flex-1" value={cmsProductId} onChange={(event) => setCmsProductId(event.target.value)} placeholder="From the CMS" />
          <Button variant="secondary" disabled={!isChanged || !cmsProductId.trim()} onClick={() => void setWebsiteLink(product, cmsProductId.trim())}>
            Link
          </Button>
          {product.cms_product_id && (
            <Button variant="secondary" onClick={() => void setWebsiteLink(product, null).then((done) => done && setCmsProductId(""))}>
              Unlink
            </Button>
          )}
        </div>
      )}
      {variants && variants.length > 0 && (
        <div className="overflow-x-auto">
          <table className="w-full min-w-[520px] text-left text-sm">
            <thead className="text-xs text-neutral-500">
              <tr>
                {["Variant", "Packing", "Availability", "MOQ", "Better price from", "Quotable"].map((label) => (
                  <th key={label} className="px-2 py-2 font-medium">
                    {label}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody className="divide-y divide-dashed divide-neutral-200">
              {variants.map((variant) => (
                <tr key={variant.sku}>
                  <td className="px-2 py-2">
                    {variant.description}
                    <span className="block text-xs text-neutral-400">
                      {variant.sku} · {variant.unit}
                    </span>
                  </td>
                  <td className="px-2 py-2">{variant.packing ?? "—"}</td>
                  <td className="px-2 py-2">{humanize(variant.availability)}</td>
                  <td className="px-2 py-2 tabular-nums">{variant.moq?.toLocaleString() ?? "—"}</td>
                  <td className="px-2 py-2 tabular-nums">{variant.quantity_breaks.map((quantity) => formatCount(String(quantity))).join(" · ") || "—"}</td>
                  <td className="px-2 py-2">{variant.quotable ? "Yes" : "No"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

/** One product in tabs: quoting fields and specification, price tiers, the website link and variants, its history. */
export function ProductPanel({ product, onClose }: { product: Product; onClose: () => void }) {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  const [tab, setTab] = useState<Tab>("quoting");
  // Each tab loads its own data when it is opened.
  const { data: history } = useProductHistory(tab === "changes" ? product.id : null);
  const specEntries = Object.entries(product.spec).map(([key, value]): [string, string] => [humanize(key), String(value)]);

  return (
    <section className="space-y-6">
      <header className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-2xl font-light tracking-tight">{product.name}</h2>
          <p className="mt-1 text-sm text-neutral-500">
            {product.sku} · {humanize(product.category_code)}
            {product.custom_printing && " · custom printing available"}
          </p>
          {product.cms_synced_at && <p className="text-xs text-neutral-400">Details from the CMS, {formatDateTime(product.cms_synced_at)}</p>}
        </div>
        <button onClick={onClose} aria-label="Close" className="press grid size-9 shrink-0 place-items-center rounded-full hover:bg-black/5">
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
              <h3 className="mb-3 text-sm font-semibold">Specification</h3>
              <DetailList items={specEntries} />
            </div>
          )}
        </div>
      )}
      {tab === "prices" && <PriceTiers product={product} canEdit={can(role, "EDIT_PRICES")} />}
      {tab === "website" && <WebsiteLink key={`${product.id}-${product.cms_product_id}`} product={product} canLink={can(role, "USE_WORKBOOK")} />}
      {tab === "changes" && <ChangeHistory changes={history} nameOf={(id) => nameOf(id)} showProduct={false} />}
      {/* 4 Dec (§1.4): manager / MD, soft; a deleted product is also switched off for quoting. */}
      {can(role, "DELETE_RECORDS") && (
        <div className="border-t border-dashed border-neutral-200 pt-3">
          <DeleteRecord kind="product" id={product.id} label="Product" warning="It is also switched off for quoting." onDeleted={onClose} />
        </div>
      )}
    </section>
  );
}
