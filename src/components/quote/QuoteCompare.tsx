import { X } from "lucide-react";
import type { QuoteVersion } from "@/lib/api/crm";
import { formatCount, formatDate, formatMoney, humanize } from "@/lib/format";
import { decisionText, sentText } from "@/components/quote/quoteStatus";
import { TABLE_HEAD_ROW } from "@/components/DataTable";
import { CAPS_LABEL } from "@/components/ui";

/** The rows compared; a value that changed from the version before it gets a small black dot. */
function rowsOf(version: QuoteVersion): [label: string, value: string][] {
  return [
    ["Status", humanize(version.status)],
    ...version.lines.map((line): [string, string] => [line.description, `${formatCount(line.quantity)} ${line.unit} × ${formatMoney(line.unit_price, version.currency)}`]),
    ["Total", formatMoney(version.total, version.currency)],
    ["Incoterm", version.incoterm],
    ["Delivery", [version.delivery_time_text, version.delivery_place].filter(Boolean).join(" · ") || "—"],
    ["Valid until", version.valid_until ? formatDate(version.valid_until) : "—"],
    // #218 (16 Dec): the approval result with the approver's name, and when and where it was sent
    ["Approval", decisionText(version) ?? "—"],
    ["Sent", sentText(version) ?? "Not sent"],
  ];
}

const NOT_COMPARED = new Set(["Status", "Approval", "Sent"]);

/** Team review (18 Dec): one plain line on what changed from the first version to the newest (worked out here, not AI). */
function summaryOf(versions: QuoteVersion[], rows: Map<string, string>[], labels: string[]): string {
  const first = versions[0];
  const last = versions[versions.length - 1];
  const parts: string[] = [];
  if (first.currency === last.currency && Number(first.total) > 0) {
    const change = ((Number(last.total) - Number(first.total)) / Number(first.total)) * 100;
    const direction = Math.abs(change) < 0.05 ? "stayed at" : change < 0 ? `went down ${Math.abs(change).toFixed(1)}% to` : `went up ${change.toFixed(1)}% to`;
    parts.push(`Total ${direction} ${formatMoney(last.total, last.currency)} (v${first.version_no} → v${last.version_no})`);
  }
  const changed = labels.filter((label) => !NOT_COMPARED.has(label) && label !== "Total" && new Set(rows.map((row) => row.get(label) ?? "—")).size > 1);
  parts.push(changed.length ? `Changed: ${changed.join(", ")}` : "Nothing else changed");
  return parts.join(". ") + ".";
}

/** Quote versions side by side (§20.4), oldest on the left and the newest on the right. */
export function QuoteCompare({ versions, onClose }: { versions: QuoteVersion[]; onClose: () => void }) {
  const rows = versions.map((version) => new Map(rowsOf(version)));
  const labels = [...new Set(rows.flatMap((row) => [...row.keys()]))];

  return (
    <div className="animate-enter overflow-x-auto rounded-3xl border border-neutral-200 bg-white/60 p-3">
      <div className="flex items-center justify-between px-3 pb-2">
        <p className={CAPS_LABEL}>Compare versions</p>
        <button onClick={onClose} aria-label="Close comparison" className="press grid size-8 place-items-center rounded-full hover-white">
          <X className="size-4" />
        </button>
      </div>
      {versions.length > 1 && <p className="px-3 pb-3 text-sm font-medium">{summaryOf(versions, rows, labels)}</p>}
      <table className="table-hover w-full table-fixed text-sm" style={{ minWidth: 160 + versions.length * 180 }}>
        <thead>
          <tr className={TABLE_HEAD_ROW}>
            <th className="w-40 px-3 py-2" />
            {versions.map((version) => (
              <th key={version.id} className="px-3 py-3 text-left">Version {version.version_no}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-dashed divide-neutral-200">
          {labels.map((label) => (
            <tr key={label}>
              {/* Team review (19 Dec): one look for every row: the labels like the quote table's, every value the same black
                  and weight; a change is marked with a dot, not with bold or grey. */}
              <td className={`truncate px-3 py-2.5 ${CAPS_LABEL}`} title={label}>
                {label}
              </td>
              {rows.map((row, index) => {
                const value = row.get(label) ?? "—";
                const isChanged = index > 0 && value !== (rows[index - 1].get(label) ?? "—");
                return (
                  <td key={versions[index].id} className="px-3 py-2.5 font-medium">
                    <span className="inline-flex items-center gap-2">
                      {value}
                      {isChanged && <span className="size-1.5 shrink-0 rounded-full bg-black" title="Changed from the version before" aria-label="changed" />}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
