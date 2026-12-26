"use client";

import { useState } from "react";
import { type NewProduct, addProduct } from "@/lib/api/catalogue";
import { tidyCategory } from "@/lib/format";
import { FormCard, Select, TextArea, TextInput } from "@/components/forms";

const NEW_CATEGORY = "__new__";
/** The website texts of the product workbook (they go to the CMS as a draft; never a price, #81). */
const WEBSITE_FIELDS: [keyof NewProduct, string][] = [
  ["material", "Material"],
  ["capacity", "Capacity"],
  ["dimensions", "Dimensions"],
  ["thickness", "Thickness"],
  ["colours", "Colours"],
  ["lidOptions", "Lid options"],
];

const toNumber = (value: string) => (value.trim() === "" ? null : Number(value));
const text = (value: string) => value.trim() || null;

/**
 * #317 / #205 (16 Dec): "Add product", one at a time, with the product workbook's columns. The manager or the MD
 * (two-step sign-in). A code that exists is refused (edit that product instead); a field the backend refuses (a price
 * in a website text, for example) is named under the form.
 */
export function AddProductForm({ categories, onClose }: { categories: string[]; onClose: () => void }) {
  const [form, setForm] = useState({
    code: "", name: "", category: categories.length ? "" : NEW_CATEGORY, categoryCode: "", categoryName: "", unit: "pcs", moq: "", piecesPerUnit: "", unitsPerCarton: "",
    leadMin: "", leadMax: "", customPrinting: false, active: true, website: true, shortDescription: "", descriptionText: "",
    material: "", capacity: "", dimensions: "", thickness: "", colours: "", lidOptions: "",
  });
  const update = (patch: Partial<typeof form>) => setForm((current) => ({ ...current, ...patch }));
  const [problem, setProblem] = useState<{ message: string; fields: { field: string; error: string }[] } | null>(null);
  const isNewCategory = form.category === NEW_CATEGORY;
  // Team (26 Dec): no category picked at first ("Select"), so the product can only be added once one is chosen.
  const canSave = form.code.trim() !== "" && form.name.trim() !== "" && form.category !== "" && (!isNewCategory || form.categoryCode.trim() !== "");

  const save = async () => {
    const product: NewProduct = {
      code: form.code.trim(),
      name: form.name.trim(),
      category_code: isNewCategory ? form.categoryCode.trim() : form.category,
      category_name: isNewCategory ? text(form.categoryName) : null,
      unit: text(form.unit),
      moq: toNumber(form.moq),
      carton_qty: toNumber(form.piecesPerUnit), // the pieces in one unit (#282)
      units_per_carton: toNumber(form.unitsPerCarton),
      lead_min: toNumber(form.leadMin),
      lead_max: toNumber(form.leadMax),
      custom_printing: form.customPrinting,
      active: form.active,
      website: form.website,
      shortDescription: text(form.shortDescription),
      descriptionText: text(form.descriptionText),
      ...Object.fromEntries(WEBSITE_FIELDS.map(([key]) => [key, text(form[key as keyof typeof form] as string)])),
    };
    const refused = await addProduct(product);
    if (!refused) return onClose();
    setProblem({ message: refused.message, fields: (refused.details.errors as { field: string; error: string }[] | undefined) ?? [] });
  };

  const check = (key: "customPrinting" | "active" | "website", label: string) => (
    <label className="flex cursor-pointer items-center gap-2 text-sm">
      <input type="checkbox" checked={form[key]} onChange={(event) => update({ [key]: event.target.checked })} className="size-4 accent-black" />
      {label}
    </label>
  );

  return (
    <FormCard title="Add product" submitLabel="Add product" canSubmit={canSave} onSubmit={() => void save()} onCancel={onClose}>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <TextInput label="Code (SKU)" value={form.code} onChange={(event) => update({ code: event.target.value })} maxLength={64} />
        <TextInput label="Name" className="sm:col-span-2" value={form.name} onChange={(event) => update({ name: event.target.value })} maxLength={200} />
        <Select
          label="Category"
          value={form.category}
          onChange={(event) => update({ category: event.target.value })}
          options={[{ value: "", label: "Select" }, ...categories.map((code) => ({ value: code, label: tidyCategory(code) })), { value: NEW_CATEGORY, label: "A new category…" }]}
        />
        {isNewCategory && (
          <>
            <TextInput label="New category code" value={form.categoryCode} onChange={(event) => update({ categoryCode: event.target.value })} maxLength={64} placeholder="e.g. paper_cups" />
            <TextInput label="New category name" value={form.categoryName} onChange={(event) => update({ categoryName: event.target.value })} maxLength={120} placeholder="e.g. Paper cups" />
          </>
        )}
        <TextInput label="Unit" value={form.unit} onChange={(event) => update({ unit: event.target.value })} maxLength={16} />
        <TextInput label="MOQ" type="number" min="1" value={form.moq} onChange={(event) => update({ moq: event.target.value })} />
        <TextInput label="Pieces per unit" type="number" min="1" value={form.piecesPerUnit} onChange={(event) => update({ piecesPerUnit: event.target.value })} />
        <TextInput label="Units per shipping carton" type="number" min="1" value={form.unitsPerCarton} onChange={(event) => update({ unitsPerCarton: event.target.value })} />
        <TextInput label="Delivery days from" type="number" min="0" max="365" value={form.leadMin} onChange={(event) => update({ leadMin: event.target.value })} />
        <TextInput label="Delivery days to" type="number" min="0" max="365" value={form.leadMax} onChange={(event) => update({ leadMax: event.target.value })} />
      </div>
      <div className="flex flex-wrap items-center gap-5">
        {check("active", "Active")}
        {check("customPrinting", "Custom printing")}
        {check("website", "On the website")}
      </div>
      <details className="rounded-3xl border border-neutral-200 p-4">
        <summary className="cursor-pointer text-xs font-bold tracking-wide text-black uppercase">Website text (goes to the CMS as a draft; never a price)</summary>
        <div className="mt-3 space-y-3">
          <TextInput label="Short description" value={form.shortDescription} onChange={(event) => update({ shortDescription: event.target.value })} maxLength={300} />
          <TextArea label="Description" value={form.descriptionText} onChange={(event) => update({ descriptionText: event.target.value })} maxLength={4000} rows={3} />
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            {WEBSITE_FIELDS.map(([key, label]) => (
              <TextInput key={key} label={label} value={form[key as keyof typeof form] as string} onChange={(event) => update({ [key]: event.target.value })} maxLength={200} />
            ))}
          </div>
        </div>
      </details>
      {problem && (
        <div role="alert" className="space-y-1 rounded-2xl border border-black p-4 text-sm">
          <p className="font-medium">{problem.message}</p>
          {problem.fields.map((field) => (
            <p key={field.field} className="text-neutral-600">
              {field.field}: {field.error}
            </p>
          ))}
        </div>
      )}
    </FormCard>
  );
}
