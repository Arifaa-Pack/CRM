"use client";

import { useQuoteCosts } from "@/lib/api/deal-work";
import { type Column, DataTable } from "@/components/DataTable";

type LineCost = NonNullable<ReturnType<typeof useQuoteCosts>["data"]>[number];

const percent = (value: string) => `${Number(value)}%`;
const COLUMNS: Column<LineCost>[] = [
  { label: "Line", cell: (line) => line.line_no, width: "10%" },
  { label: "Material rate", cell: (line) => line.material_rate, width: "20%" },
  { label: "Yield", cell: (line) => percent(line.yield_pct), width: "15%" },
  { label: "Unit cost", cell: (line) => line.unit_cost, width: "18%" },
  { label: "Margin", cell: (line) => percent(line.markup_pct), sub: (line) => `Allowed ${percent(line.markup_min_pct)} – ${percent(line.markup_max_pct)}`, width: "37%" },
];

/** T3 (team review, 18 Dec): how each line's price is built, for the MD only; the caller shows it only to the MD. */
export function QuoteCosts({ versionId }: { versionId: string }) {
  const { data: costs, error } = useQuoteCosts(versionId);
  return (
    <div className="mt-5 space-y-2">
      <p className="px-1 text-xs font-bold tracking-wide uppercase">Cost and margin · MD only</p>
      {error && !costs ? (
        <p className="px-1 text-sm text-neutral-500">{error.message}</p>
      ) : !costs ? (
        <div className="h-16 animate-pulse rounded-2xl bg-neutral-100" />
      ) : (
        <DataTable rows={costs} columns={COLUMNS} rowKey={(line) => String(line.line_no)} minWidth={560} emptyText="No cost details for this quote" />
      )}
    </div>
  );
}
