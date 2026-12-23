"use client";

import { useQuoteCosts } from "@/lib/api/deal-work";
import { type Column, DataTable } from "@/components/DataTable";
import { CAPS_LABEL } from "@/components/ui";

import { InlineLoading } from "@/components/PageSpinner";
type LineCost = NonNullable<ReturnType<typeof useQuoteCosts>["data"]>[number];

const percent = (value: string) => `${Number(value)}%`;

/** On a phone each line is a small block, not a table to scroll sideways. */
const CostCard = (line: LineCost) => (
  <>
    <p className="flex justify-between gap-3 text-sm font-semibold text-black">
      <span>Line {line.line_no}</span>
      <span>Margin {percent(line.markup_pct)}</span>
    </p>
    <p className="mt-0.5 text-xs text-neutral-500">
      Material rate {line.material_rate} · Yield {percent(line.yield_pct)} · Unit cost {line.unit_cost}
    </p>
    <p className="text-xs text-neutral-500">
      Allowed {percent(line.markup_min_pct)} – {percent(line.markup_max_pct)}
    </p>
  </>
);
const COLUMNS: Column<LineCost>[] = [
  { label: "Line", cell: (line) => line.line_no, width: "12%" },
  { label: "Material rate", cell: (line) => line.material_rate, width: "20%" },
  { label: "Yield", cell: (line) => percent(line.yield_pct), width: "15%" },
  { label: "Unit cost", cell: (line) => line.unit_cost, width: "18%" },
  { label: "Margin", cell: (line) => percent(line.markup_pct), sub: (line) => `Allowed ${percent(line.markup_min_pct)} – ${percent(line.markup_max_pct)}`, width: "35%" },
];

/** T3 (team review, 18 Dec): how each line's price is built, for the MD only; the caller shows it only to the MD. */
export function QuoteCosts({ versionId }: { versionId: string }) {
  const { data: costs, error } = useQuoteCosts(versionId);
  return (
    <div className="mt-5 space-y-2">
      <p className={`px-1 ${CAPS_LABEL}`}>Cost and margin · MD only</p>
      {error && !costs ? (
        <p className="px-1 text-sm text-neutral-500">{error.message}</p>
      ) : !costs ? (
        <InlineLoading />
      ) : costs.length === 0 ? (
        // Team review (21 Dec): one quiet line, not a large empty table.
        <p className="rounded-2xl bg-black/[0.03] px-4 py-3 text-sm text-neutral-600">No cost details for this quote</p>
      ) : (
        <DataTable rows={costs} columns={COLUMNS} rowKey={(line) => String(line.line_no)} minWidth={560} emptyText="No cost details for this quote" mobileCard={CostCard} />
      )}
    </div>
  );
}
