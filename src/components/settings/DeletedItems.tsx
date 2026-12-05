"use client";

import { useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { type DeletedItem, type DeletedKind, KIND_LABEL, restoreDeleted, useDeletedHistory, useDeletedItems } from "@/lib/api/deleted";
import { formatDateTime, humanize } from "@/lib/format";
import { type Column, DataTable } from "@/components/DataTable";
import { Button, ErrorState, LoadingState, SegmentedControl } from "@/components/ui";

const FILTERS: { id: DeletedKind | "all"; label: string }[] = [{ id: "all", label: "All" }, ...(Object.keys(KIND_LABEL) as DeletedKind[]).map((kind) => ({ id: kind, label: KIND_LABEL[kind] }))];

const kindLabel = (kind: string) => KIND_LABEL[kind as DeletedKind] ?? humanize(kind);
/** The person, or how a system job deleted it. */
const deletedBy = (item: DeletedItem) => item.deleted_by_name ?? humanize(item.how ?? "system");

/** Every delete and restore of the opened item (the audit trail). */
function ItemHistory({ item, onClose }: { item: DeletedItem; onClose: () => void }) {
  const { data: entries } = useDeletedHistory(item);
  return (
    <div className="animate-enter space-y-3 rounded-3xl border border-neutral-200 bg-white/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <p className="text-sm font-semibold">History · {item.label}</p>
        <button type="button" onClick={onClose} className="press rounded-full px-3 py-1 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
          Close
        </button>
      </div>
      {!entries ? (
        <div className="h-12 animate-pulse rounded-2xl bg-neutral-100" />
      ) : (
        <ul className="divide-y divide-dashed divide-neutral-200 text-sm">
          {entries.map((entry) => (
            <li key={`${entry.action}-${entry.at}`} className="flex flex-wrap justify-between gap-2 py-2">
              <span>
                <span className="font-medium">{humanize(entry.action)}</span> by {entry.actor}
                {typeof entry.after?.reason === "string" && <span className="text-neutral-500"> · “{entry.after.reason}”</span>}
              </span>
              <span className="text-xs text-neutral-500">{formatDateTime(entry.at)}</span>
            </li>
          ))}
          {entries.length === 0 && <li className="py-2 text-neutral-500">No history recorded.</li>}
        </ul>
      )}
    </div>
  );
}

/**
 * 4 Dec (Bug_Fix_1 §1.4), manager and MD: everything deleted (always soft), who deleted it, when and why, with
 * Restore (MFA). The legal erase of a buyer's data is irreversible and is not listed here.
 */
export function DeletedItems() {
  const [kind, setKind] = useState<DeletedKind | "all">("all");
  const [openKey, setOpenKey] = useState<string | null>(null);
  const { data: items, error } = useDeletedItems(kind === "all" ? null : kind, true);
  const hasMfa = hasMfaSession();
  const keyOf = (item: DeletedItem) => `${item.kind}:${item.id}`;
  const openItem = items?.find((item) => keyOf(item) === openKey) ?? null;

  const restoreButton = (item: DeletedItem) => (
    <Button
      variant="secondary"
      className="h-8 px-3 text-xs"
      disabled={!hasMfa}
      title={hasMfa ? undefined : "Needs the authenticator app sign-in"}
      onClick={(event) => {
        event.stopPropagation();
        void restoreDeleted(item);
      }}
    >
      Restore
    </Button>
  );
  const columns: Column<DeletedItem>[] = [
    { label: "What", cell: (item) => item.label, sub: (item) => kindLabel(item.kind) },
    { label: "Deleted by", cell: deletedBy, width: "18%" },
    { label: "When", cell: (item) => formatDateTime(item.deleted_at), width: "18%" },
    { label: "Reason", cell: (item) => item.reason ?? "—", width: "22%" },
    { label: "", cell: restoreButton, width: "8.5rem" },
  ];

  return (
    <div className="space-y-4">
      <div className="scroll-thin -mx-1 flex overflow-x-auto px-1">
        <SegmentedControl options={FILTERS} value={kind} onChange={setKind} label="Type" />
      </div>
      {!hasMfa && <p className="px-1 text-xs font-medium">Restoring needs the authenticator app sign-in.</p>}
      {openItem && <ItemHistory item={openItem} onClose={() => setOpenKey(null)} />}
      {error && !items ? (
        <ErrorState message={error.message} />
      ) : items ? (
        <DataTable
          rows={items}
          columns={columns}
          rowKey={keyOf}
          activeKey={openKey}
          onRowClick={(item) => setOpenKey(keyOf(item))}
          minWidth={820}
          emptyText="Nothing has been deleted"
          cardHasButtons
          mobileCard={(item) => (
            <div className="flex items-start gap-3">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold">{item.label}</p>
                <p className="text-xs text-neutral-500">
                  {kindLabel(item.kind)} · {deletedBy(item)} · {formatDateTime(item.deleted_at)}
                </p>
                {item.reason && <p className="mt-1 text-xs text-neutral-600">“{item.reason}”</p>}
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                {restoreButton(item)}
                <button type="button" onClick={() => setOpenKey(keyOf(item))} className="press rounded-full px-3 py-1 text-xs text-neutral-500 hover:bg-black/5 hover:text-black">
                  History
                </button>
              </div>
            </div>
          )}
        />
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
