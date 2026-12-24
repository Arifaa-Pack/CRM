"use client";

import { useState } from "react";
import { can } from "@/config/roles";
import { hasMfaSession } from "@/lib/api/client";
import { type ErpCost, useErpCosts } from "@/lib/api/erp";
import { formatCount, formatDateTime, formatMoney } from "@/lib/format";
import { useStaffNames } from "@/hooks/useStaffNames";
import { useSession } from "@/store/session";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { ErrorState, LoadingState, StatCard } from "@/components/ui";

const money = (amount: string | null) => (amount === null ? "—" : formatMoney(amount));

/** #112 (manager / MD with MFA): ERP cost per pack and per piece, stock value, and the lowest price-list minimum. */
export function ErpCosts() {
  const { role } = useSession();
  const { nameOf } = useStaffNames();
  const [isBelowCostOnly, setIsBelowCostOnly] = useState(false);
  const [search, setSearch] = useState("");
  const hasMfa = hasMfaSession();
  const { data: costs, error } = useErpCosts(isBelowCostOnly, can(role, "SEE_ERP_COSTS") && hasMfa);

  if (!hasMfa) return <p className="animate-enter glass rounded-full px-5 py-3 text-sm shadow-sm">ERP costs need the two-step sign-in (authenticator app or emailed code).</p>;
  if (error && !costs) return <ErrorState message={error.message} />;
  if (!costs) return <LoadingState />;

  const columns: Column<ErpCost>[] = [
    { label: "Item", cell: (item) => item.description },
    { label: "Cost per pack", cell: (item) => money(item.cost_per_pack), width: "13%" },
    { label: "Cost per piece", cell: (item) => money(item.cost_per_unit), width: "13%" },
    { label: "Stock", cell: (item) => `${formatCount(item.stock)} ${item.unit}`, sub: (item) => money(item.stock_value), width: "15%" },
    {
      label: "Lowest minimum",
      cell: (item) => (item.below_cost ? <span className="font-semibold">{money(item.lowest_minimum)} · below cost</span> : money(item.lowest_minimum)),
      width: "19%",
    },
  ];
  const latest = costs.items[0];
  // Team review (19 Dec): find an item by name, code, brand or packing.
  const needle = search.trim().toLowerCase();
  const shown = costs.items.filter((item) => !needle || [item.description, item.sku, item.brand, item.packing].join(" ").toLowerCase().includes(needle));

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-2 gap-3 lg:grid-cols-3">
        {/* Whole dirhams, so the total fits on a phone. */}
        <StatCard index={0} label="Stock value" value={`AED ${formatCount(Math.round(Number(costs.stock_value)))}`} />
        <StatCard index={1} label="Below cost" value={String(costs.below_cost)} />
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex flex-wrap items-center gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <button
          type="button"
          aria-pressed={isBelowCostOnly}
          onClick={() => setIsBelowCostOnly((only) => !only)}
          className={`press h-10 rounded-full px-4 text-sm shadow-sm transition-colors ${isBelowCostOnly ? "bg-black font-medium text-white" : "glass text-neutral-600 hover-white"}`}
        >
          Below cost only
        </button>
        </div>
        {latest && (
          <p className="text-xs text-neutral-500">
            From the ERP list imported {formatDateTime(latest.imported_at)} by {nameOf(latest.imported_by)}
          </p>
        )}
      </div>
      <DataTable phoneSearch={{ value: search, onChange: setSearch }}
        rows={shown}
        columns={columns}
        rowKey={(item) => item.sku}
        minWidth={860}
        // Phone and tablet (team, 23 Dec): the one list format of the CRM; the item and its pack cost, the rest when opened.
        mobileCard={(item) => (
          <>
            <p className="line-clamp-2 wrap-break-word text-sm font-semibold">{item.description}</p>
            <p className="mt-0.5 text-xs text-neutral-600">{money(item.cost_per_pack)} per pack{item.below_cost ? " · below cost" : ""}</p>
          </>
        )}
        phoneOpenLabel=""
        emptyText={needle ? "Nothing matches your search" : isBelowCostOnly ? "Nothing is priced below cost" : "No ERP costs yet"}
      />
    </div>
  );
}
