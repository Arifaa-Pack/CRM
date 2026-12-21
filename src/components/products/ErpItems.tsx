"use client";

import { can } from "@/config/roles";
import { type ErpFilter, type ErpItem, setForSale, useErpItems } from "@/lib/api/erp";
import { formatCount } from "@/lib/format";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { useState } from "react";
import { ErrorState, LoadingState, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";

const FILTERS: { id: ErpFilter; label: string }[] = [
  { id: "all", label: "All" },
  { id: "for_sale", label: "For sale" },
  { id: "not_for_sale", label: "Not for sale" },
  { id: "unlinked", label: "No website link" },
  { id: "warnings", label: "Links to check" },
];

const stockText = (item: ErpItem) => (item.stock === null ? "—" : `${formatCount(item.stock)} ${item.unit}`);
const websiteText = (item: ErpItem) => (item.link_warning ? `Check: ${item.link_warning}` : item.cms_product_id ? (item.link_manual ? "Linked by hand" : "Linked") : "No website link");
/** Whether the state is the import's rule or the manager's switch (which survives later imports). */
const saleSource = (item: ErpItem) => (item.for_sale_override === null ? "Import rule" : "Set by the manager");

/** #80: the manager's switch; "Use rule" drops the override so the import decides again. */
function ForSaleSwitch({ item }: { item: ErpItem }) {
  return (
    <span className="flex items-center gap-2">
      <button
        type="button"
        role="switch"
        aria-checked={item.for_sale}
        aria-label={`${item.sku} for sale`}
        onClick={() => void setForSale(item, !item.for_sale)}
        className={`relative h-6 w-11 shrink-0 rounded-full transition-colors duration-300 ${item.for_sale ? "bg-black" : "bg-neutral-300"}`}
      >
        <span className={`absolute top-0.5 left-0.5 size-5 rounded-full bg-white shadow transition-transform duration-300 ${item.for_sale ? "translate-x-5" : ""}`} />
      </button>
      {item.for_sale_override !== null && (
        <button type="button" onClick={() => void setForSale(item, null)} className="press rounded-full px-2 py-1 text-[11px] text-neutral-500 hover-white hover:text-black">
          Use rule
        </button>
      )}
    </span>
  );
}

/** WP-D12: every ERP item with its website link, for-sale state and stock in the ERP unit (no cost here). */
export function ErpItems() {
  const { role } = useSession();
  const [filter, setFilter] = useUrlTab<ErpFilter>("show", "all", FILTERS.map((item) => item.id));
  const { data: items, error } = useErpItems(filter, can(role, "SEE_ERP_ITEMS"));
  const canSwitch = can(role, "SET_FOR_SALE");
  // Team review (19 Dec): find an item by name, code, brand, category or any of the file's columns.
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  const shown = (items ?? []).filter((item) => !needle || [item.description, item.sku, item.part_no, item.brand, item.category, item.packing, ...Object.values(item.excel ?? {})].join(" ").toLowerCase().includes(needle));

  // #287 (16 Dec): the ERP's own columns, named and filled exactly as the file has them (PartNo, Item Description,
  // Brand, Unit, Quantity, Category); items imported before then have none, so the CRM's own columns show instead
  const fileHeaders = [...new Set((items ?? []).flatMap((item) => Object.keys(item.excel ?? {})))];
  const crmColumns: Column<ErpItem>[] = [
    { label: "Website", cell: websiteText, width: "18%" },
    { label: "For sale", cell: (item) => (canSwitch ? <ForSaleSwitch item={item} /> : item.for_sale ? "Yes" : "No"), sub: saleSource, width: "14%" },
  ];
  const columns: Column<ErpItem>[] = fileHeaders.length
    ? [
        ...fileHeaders.map(
          (header): Column<ErpItem> => ({
            label: header,
            cell: (item) => item.excel?.[header] || "—",
            sub: header === fileHeaders[0] ? (item) => item.sku : undefined,
            // Usability review (18 Dec): the full category name ("Plastic container…" was cut off), on two lines if needed.
            wrap: /categor/i.test(header),
          }),
        ),
        ...crmColumns,
      ]
    : [
        { label: "Item", cell: (item) => item.description },
        { label: "Packing", cell: (item) => item.packing ?? "—", width: "14%" },
        { label: "Category", cell: (item) => item.category ?? "—", width: "14%", wrap: true },
        { label: "Stock", cell: stockText, width: "14%" },
        ...crmColumns,
      ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <div className="scroll-thin -mx-1 flex overflow-x-auto px-1">
          <SegmentedControl options={FILTERS} value={filter} onChange={setFilter} label="Show" />
        </div>
      </div>
      {error && !items ? (
        <ErrorState message={error.message} status={error.status} />
      ) : items ? (
        <DataTable
          rows={shown}
          columns={columns}
          rowKey={(item) => item.sku}
          minWidth={fileHeaders.length ? 1100 : 960}
          emptyText={needle ? "Nothing matches your search" : "No ERP items here"}
          mobileCard={(item) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{item.description}</p>
                <p className="mt-2 text-xs text-neutral-600">
                  {stockText(item)} · {websiteText(item)}
                </p>
                <p className="text-xs text-neutral-400">
                  {item.for_sale ? "For sale" : "Not for sale"} · {saleSource(item)}
                </p>
              </div>
              {canSwitch && <ForSaleSwitch item={item} />}
            </div>
          )}
        />
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
