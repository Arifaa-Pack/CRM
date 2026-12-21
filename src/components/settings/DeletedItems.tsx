"use client";

import { useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { type DeletedItem, type DeletedKind, KIND_LABEL, restoreDeleted, useDeletedDetail, useDeletedItems } from "@/lib/api/deleted";
import { fieldLabel, formatDateTime, humanize, isInternalField, localIsoDate, valueText } from "@/lib/format";
import { type Column, DataTable, SearchBox } from "@/components/DataTable";
import { DateInput } from "@/components/forms";
import { Button, ErrorState, LoadingState, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";
import { CsvButton } from "@/components/ExportButtons";

const FILTERS: { id: DeletedKind | "all"; label: string }[] = [{ id: "all", label: "All" }, ...(Object.keys(KIND_LABEL) as DeletedKind[]).map((kind) => ({ id: kind, label: KIND_LABEL[kind] }))];

const kindLabel = (kind: string) => KIND_LABEL[kind as DeletedKind] ?? humanize(kind);
/** The person, or how a system job deleted it. */
const deletedBy = (item: DeletedItem) => item.deleted_by_name ?? (item.how ? humanize(item.how) : "Unknown user");
/** A person's name; a bare user id (no name known) reads "Unknown user" (team review, 18 Dec). */
const actorName = (name: string | null | undefined, actor: string | null | undefined) => name ?? (!actor || /^[0-9a-f-]{32,36}$/i.test(actor) ? "Unknown user" : humanize(actor));

/** A stored value as text: dates and numbers as they are, an object or a list as compact JSON. */
const shown = (value: unknown) => (value === null || value === undefined || value === "" ? "—" : valueText(value));
/** "stage: QUALIFIED → LOST" for each field an entry changed. */
const changesOf = (before: Record<string, unknown> | null | undefined, after: Record<string, unknown> | null | undefined) =>
  [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])].filter((key) => key !== "reason" && !isInternalField(key)).map((key) => `${fieldLabel(key)}: ${shown(before?.[key])} → ${shown(after?.[key])}`);

/** #317 (16 Dec): the opened record in full (every field), who deleted it, when and why, and its whole history. */
function ItemDetails({ item, onClose }: { item: DeletedItem; onClose: () => void }) {
  const { data: detail, error } = useDeletedDetail(item);
  // Only what a person can read: no ids, links to other records or empty values (team review, 18 Dec).
  const fields = Object.entries(detail?.details ?? {}).filter(([key, value]) => !isInternalField(key) && value !== null && value !== "" && !(Array.isArray(value) && value.length === 0));
  return (
    <div className="animate-enter space-y-4 rounded-3xl border border-neutral-200 bg-white/60 p-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-sm font-semibold">
            {kindLabel(item.kind)} · {item.label}
          </p>
          <p className="text-xs text-neutral-500">
            Deleted by {deletedBy(item)}, {formatDateTime(item.deleted_at)}
            {item.reason && ` · “${item.reason}”`}
          </p>
        </div>
        <button type="button" onClick={onClose} className="press rounded-full px-3 py-1 text-xs text-neutral-500 hover-white hover:text-black">
          Close
        </button>
      </div>
      {error && !detail ? (
        <p className="text-sm">{error.message}</p>
      ) : !detail ? (
        <div className="h-12 animate-pulse rounded-2xl bg-neutral-100" />
      ) : (
        <>
          <details className="rounded-2xl bg-black/[0.03] px-4 py-3">
            <summary className="cursor-pointer text-sm font-medium">The record ({fields.length} details)</summary>
            <dl className="mt-2 grid grid-cols-1 gap-x-6 gap-y-1 text-xs sm:grid-cols-[12rem_1fr]">
              {fields.map(([key, value]) => (
                <div key={key} className="contents">
                  <dt className="text-neutral-500">{fieldLabel(key)}</dt>
                  <dd className="break-words">{shown(value)}</dd>
                </div>
              ))}
            </dl>
          </details>
          <ol className="divide-y divide-dashed divide-neutral-200 text-sm">
            {detail.history.map((entry, index) => (
              <li key={`${entry.action}-${entry.at}-${index}`} className="space-y-0.5 py-2">
                <p className="flex flex-wrap justify-between gap-2">
                  <span>
                    <span className="font-medium">{humanize(entry.action)}</span> by {actorName(entry.actor_name, entry.actor)}
                    {typeof entry.after?.reason === "string" && <span className="text-neutral-500"> · “{entry.after.reason}”</span>}
                  </span>
                  <span className="text-xs text-neutral-500">{formatDateTime(entry.at)}</span>
                </p>
                {changesOf(entry.before, entry.after).map((change) => (
                  <p key={change} className="text-xs break-words text-neutral-500">
                    {change}
                  </p>
                ))}
              </li>
            ))}
            {detail.history.length === 0 && <li className="py-2 text-neutral-500">No history recorded.</li>}
          </ol>
          <div>
            <RestoreButton item={item} />
          </div>
        </>
      )}
    </div>
  );
}

/** Restore needs the two-step sign-in (MFA); the button says so instead of failing on click. */
function RestoreButton({ item }: { item: DeletedItem }) {
  const hasMfa = hasMfaSession();
  return (
    <Button
      variant="secondary"
      className="h-8 px-3 text-xs"
      disabled={!hasMfa}
      title={hasMfa ? undefined : "Needs the two-step sign-in"}
      onClick={(event) => {
        event.stopPropagation();
        void restoreDeleted(item);
      }}
    >
      Restore
    </Button>
  );
}

/**
 * 4 Dec (Bug_Fix_1 §1.4), manager and MD: everything deleted (always soft), who deleted it, when and why, with
 * Restore (MFA). The legal erase of a buyer's data is irreversible and is not listed here.
 */
export function DeletedItems() {
  const [kind, setKind] = useUrlTab<DeletedKind | "all">("kind", "all", FILTERS.map((filter) => filter.id));
  const [openKey, setOpenKey] = useState<string | null>(null);
  // Team review (18 Dec, item 79): find a deleted item by its name, reason or who deleted it, and between two dates.
  const [search, setSearch] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const { data: items, error } = useDeletedItems(kind === "all" ? null : kind, true);
  const hasMfa = hasMfaSession();
  const keyOf = (item: DeletedItem) => `${item.kind}:${item.id}`;
  const openItem = items?.find((item) => keyOf(item) === openKey) ?? null;

  const needle = search.trim().toLowerCase();
  const dayOf = (item: DeletedItem) => localIsoDate(new Date(item.deleted_at).getTime());
  const shownItems = (items ?? [])
    .filter((item) => (!from || dayOf(item) >= from) && (!to || dayOf(item) <= to))
    .filter((item) => !needle || `${item.label} ${item.reason ?? ""} ${deletedBy(item)} ${kindLabel(item.kind)}`.toLowerCase().includes(needle));
  const restoreButton = (item: DeletedItem) => <RestoreButton item={item} />;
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
      <div className="flex flex-wrap items-end gap-2">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <DateInput label="From" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={from} max={to || undefined} onChange={setFrom} />
        <DateInput label="To" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={to} min={from || undefined} onChange={setTo} />
        {(from || to) && (
          <button type="button" onClick={() => (setFrom(""), setTo(""))} className="press h-10 rounded-full px-4 text-sm font-medium text-neutral-500 hover-white hover:text-black">
            Clear dates
          </button>
        )}
        <CsvButton
          fileName="deleted-items"
          rows={shownItems}
          columns={[["What", (item) => item.label], ["Type", (item) => kindLabel(item.kind)], ["Deleted by", deletedBy], ["When", (item) => formatDateTime(item.deleted_at)], ["Reason", (item) => item.reason]]}
        />
      </div>
      {!hasMfa && <p className="px-1 text-xs font-medium">Restoring needs the two-step sign-in (the authenticator app or the emailed code).</p>}
      {openItem && <ItemDetails item={openItem} onClose={() => setOpenKey(null)} />}
      {error && !items ? (
        <ErrorState message={error.message} status={error.status} />
      ) : items ? (
        <DataTable
          rows={shownItems}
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
                <button type="button" onClick={() => setOpenKey(keyOf(item))} className="press rounded-full px-3 py-1 text-xs text-neutral-500 hover-white hover:text-black">
                  Details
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
