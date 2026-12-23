"use client";

import { FileUp } from "lucide-react";
import { useRef, useState } from "react";
import { type ErpImportResult, importErp } from "@/lib/api/catalogue";
import { showToast } from "@/components/Toaster";
import { COUNT_ITEM, COUNT_LIST, LAPTOP_ONLY, PHONE_NOTE, TOOL_BUTTONS } from "@/components/products/ProductToolsMenu";
import { PhoneOpenList } from "@/components/PhoneAccordion";
import { Button } from "@/components/ui";

const MAX_BYTES = 10 * 1024 * 1024;

const COUNTS: [keyof ErpImportResult, string][] = [
  ["rows", "Rows"],
  ["created", "New items"],
  ["updated", "Updated"],
  ["for_sale", "For sale"],
  ["not_for_sale", "Not for sale"],
  ["linked_to_website", "Linked to website"],
  ["costs_changed", "Costs changed"],
];

/**
 * D61 the ERP stock list: every row is kept (packing and raw material marked not for sale), closing stock is saved,
 * new sellable items are linked to their website product where safe. Check first (nothing saved), then Save.
 */
export function ErpImport({ onClose }: { onClose: () => void }) {
  const fileInput = useRef<HTMLInputElement>(null);
  // The file stays in memory between the check and the save.
  const [file, setFile] = useState<File | null>(null);
  const [result, setResult] = useState<ErpImportResult | null>(null);
  const [isBusy, setIsBusy] = useState(false);

  const check = async (picked: File | undefined) => {
    if (fileInput.current) fileInput.current.value = "";
    if (!picked) return;
    if (picked.size > MAX_BYTES) return showToast("The file must be 10 MB or smaller");
    setIsBusy(true);
    const answer = await importErp(picked, true);
    setFile(answer ? picked : null);
    setResult(answer ?? null);
    setIsBusy(false);
  };

  const save = async () => {
    if (!file) return;
    setIsBusy(true);
    const answer = await importErp(file, false);
    if (answer) setResult(answer);
    setFile(null);
    setIsBusy(false);
  };

  return (
    <section className="animate-enter panel space-y-5 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">ERP import</h2>
          <p className={`text-xs text-neutral-500 ${LAPTOP_ONLY}`}>The ERP stock list (CSV or Excel): PartNo, Item Description, Brand, Unit, Quantity, Category, and CostPrice (seen by the manager and the MD only). Prices are never changed.</p>
        </div>
        <button onClick={onClose} className={`press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover-white hover:text-black ${LAPTOP_ONLY}`}>
          Close
        </button>
      </div>

      <div className={TOOL_BUTTONS}>
        <input ref={fileInput} type="file" accept=".csv,.xlsx" hidden onChange={(event) => void check(event.target.files?.[0])} />
        <Button variant="secondary" disabled={isBusy} onClick={() => fileInput.current?.click()}>
          <FileUp className="size-4" /> 1. Upload to check
        </Button>
        <Button disabled={!file || isBusy || (result?.errors.length ?? 0) > 0} onClick={() => void save()}>
          2. Save
        </Button>
        <Button variant="secondary" onClick={onClose} className="lg:hidden">
          Close
        </Button>
      </div>

      {result && (
        <div className="space-y-3">
          <p className="text-sm font-semibold">{result.saved ? "Saved" : `Checked ${file?.name ?? ""}: nothing saved yet`}</p>
          <ul className={`grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7 ${COUNT_LIST}`}>
            {COUNTS.map(([key, label]) => (
              <li key={key} className={`rounded-2xl bg-white px-4 py-3 ring-1 ring-black/5 ${COUNT_ITEM}`}>
                <p className="text-xl font-semibold tabular-nums">{String(result[key])}</p>
                <p className="text-xs text-neutral-500">{label}</p>
              </li>
            ))}
          </ul>
          {/* 4 Dec (§1.5): a saved import also sends the new packings to the CMS as drafts. */}
          {result.saved && result.cms_products_updated > 0 && (
            <p className={`rounded-2xl bg-black px-4 py-3 text-sm text-white ${PHONE_NOTE}`}>
              The CMS has {result.cms_products_updated} product {result.cms_products_updated === 1 ? "draft" : "drafts"} with the new packings: publish them in the CMS.
            </p>
          )}
          {/* The import names every for-sale item with no website link and every link to confirm (WP-D12). */}
          {result.unlinked.length > 0 && <p className={`text-xs text-neutral-500 ${PHONE_NOTE}`}>For sale with no website link: {result.unlinked.map((item) => item.sku).join(", ")}</p>}
          {result.link_warnings.length > 0 && (
            <ul className={`space-y-1 text-xs text-neutral-500 ${PHONE_NOTE}`}>
              {result.link_warnings.map((warning) => (
                <li key={warning}>Link to check: {warning}</li>
              ))}
            </ul>
          )}
          {/* #173 (16 Dec): for-sale items with no website page go to the CMS as draft products */}
          {result.cms_new_products > 0 && (
            <p className={`rounded-2xl bg-black px-4 py-3 text-sm text-white ${PHONE_NOTE}`}>
              {result.cms_new_products} for-sale {result.cms_new_products === 1 ? "item has" : "items have"} no website page: {result.saved ? "sent" : "they go"} to the CMS as draft products for the manager to check and publish.
            </p>
          )}
          {/* Phone (team, 23 Dec): the two long lists as tap-to-open rows, like every list. */}
          <PhoneOpenList
            items={[
              ...(result.website_not_in_erp.length ? [{ title: `${result.website_not_in_erp.length} published website products are not in the ERP list`, label: "Codes", values: result.website_not_in_erp }] : []),
              ...(result.no_category > 0 ? [{ title: `${result.no_category} rows have no Category`, label: "Rows", values: result.no_category_rows }] : []),
            ]}
            keyOf={(list) => list.label}
            summary={(list) => <p className="text-sm font-medium">{list.title}</p>}
            details={(list) => ({ facts: [[list.label, list.values.join(", ")]] })}
          />
          {/* #173: the website and the ERP must match */}
          {result.website_not_in_erp.length > 0 && (
            <details className="rounded-2xl border border-black px-4 py-3 text-sm max-lg:hidden">
              <summary className="cursor-pointer font-medium">{result.website_not_in_erp.length} published website products are not in the ERP list</summary>
              <p className="mt-2 text-xs text-neutral-600">{result.website_not_in_erp.join(", ")}</p>
            </details>
          )}
          {/* #287 (16 Dec): rows with an empty Category (the first 100 are named) */}
          {result.no_category > 0 && (
            <details className="rounded-2xl border border-neutral-300 px-4 py-3 text-sm max-lg:hidden">
              <summary className="cursor-pointer font-medium">{result.no_category} rows have no Category</summary>
              <ul className="mt-2 space-y-0.5 text-xs text-neutral-600">
                {result.no_category_rows.map((row) => (
                  <li key={row}>{row}</li>
                ))}
              </ul>
            </details>
          )}
          {result.errors.length > 0 && (
            <ul className="space-y-1 rounded-2xl bg-black/[0.03] p-4 text-sm">
              {result.errors.map((error) => (
                <li key={error}>{error}</li>
              ))}
            </ul>
          )}
        </div>
      )}
    </section>
  );
}
