"use client";

import { FileText } from "lucide-react";
import { useState } from "react";
import { PhoneAction } from "@/components/PhoneAccordion";
import { hasMfaSession } from "@/lib/api/client";
import { type DeletedItem, type DeletedKind, KIND_LABEL, restoreDeleted, useDeletedDetail, useDeletedItems } from "@/lib/api/deleted";
import { fieldLabel, formatDateTime, humanize, isInternalField, localIsoDate, valueText } from "@/lib/format";
import { type Column, DataTable, SearchBox, TABLE_BODY, TABLE_HEAD_ROW } from "@/components/DataTable";
import { DateInput } from "@/components/forms";
import { Button, ErrorState, LoadingState, SegmentedControl } from "@/components/ui";
import { useUrlTab } from "@/hooks/useRemembered";
import { CsvButton } from "@/components/ExportButtons";
import { FiltersButton } from "@/components/pipeline/PipelineToolbar";

import { InlineLoading } from "@/components/PageSpinner";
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
        <InlineLoading />
      ) : (
        <>
          <details className="rounded-2xl bg-black/[0.03] px-4 py-3">
            <summary className="cursor-pointer text-sm font-semibold">The record ({fields.length} details)</summary>
            {/* Team review (22 Dec): the record as a white two-column table (field, value) with headings, in the body text size. */}
            <div className="mt-3 overflow-hidden rounded-2xl bg-white p-2 shadow-sm">
              <table className="w-full text-sm">
                <thead>
                  <tr className={TABLE_HEAD_ROW}>
                    <th scope="col" className="w-1/3 px-3 py-2">
                      Field
                    </th>
                    <th scope="col" className="px-3 py-2">
                      Value
                    </th>
                  </tr>
                </thead>
                <tbody className={TABLE_BODY}>
                  {fields.map(([key, value]) => (
                    <tr key={key}>
                      <th scope="row" className="px-3 py-2.5 text-left align-top font-semibold text-black">
                        {fieldLabel(key)}
                      </th>
                      <td className="px-3 py-2.5 text-black wrap-break-word">{shown(value)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
          {/* Team review (22 Dec): the history as a table (when, what happened, by whom, what changed); scrolls sideways on a phone. */}
          <div className="scroll-thin overflow-x-auto">
            <table className="w-full min-w-[40rem] text-sm">
              <thead>
                <tr className={TABLE_HEAD_ROW}>
                  {["When", "What happened", "By", "Changes"].map((heading) => (
                    <th key={heading} scope="col" className="px-2 py-2 whitespace-nowrap">
                      {heading}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody className={TABLE_BODY}>
                {detail.history.map((entry, index) => (
                  <tr key={`${entry.action}-${entry.at}-${index}`} className="align-top">
                    <td className="px-2 py-2 text-xs whitespace-nowrap text-neutral-500">{formatDateTime(entry.at)}</td>
                    <td className="px-2 py-2">
                      <p className="font-medium">{humanize(entry.action)}</p>
                      {typeof entry.after?.reason === "string" && <p className="text-xs text-neutral-500">“{entry.after.reason}”</p>}
                    </td>
                    <td className="px-2 py-2">{actorName(entry.actor_name, entry.actor)}</td>
                    <td className="px-2 py-2 text-xs text-neutral-600">
                      {changesOf(entry.before, entry.after).map((change) => (
                        <p key={change} className="wrap-break-word">
                          {change}
                        </p>
                      ))}
                    </td>
                  </tr>
                ))}
                {detail.history.length === 0 && (
                  <tr>
                    <td colSpan={4} className="px-2 py-2 text-neutral-500">
                      No history recorded.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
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
  const [areFiltersOpen, setAreFiltersOpen] = useState(false);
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
    { label: "What", cell: (item) => item.label, sub: (item) => kindLabel(item.kind), wrap: true },
    { label: "Deleted by", cell: deletedBy, width: "18%" },
    { label: "When", cell: (item) => formatDateTime(item.deleted_at), width: "18%" },
    { label: "Reason", cell: (item) => item.reason ?? "—", width: "22%" },
    { label: "", cell: restoreButton, width: "8.5rem" },
  ];

  return (
    <div className="space-y-4">
      <div className="scroll-thin -mx-1 hidden overflow-x-auto px-1 lg:flex">
        <SegmentedControl options={FILTERS} value={kind} onChange={setKind} label="Type" />
      </div>
      {/* Phone and tablet (team review, 22 Dec): the filter and download icons in the right corner; the type and the dates
          show on a tap of the filter icon. */}
      <div className="flex flex-wrap items-end gap-2 max-lg:items-center max-lg:justify-end">
        <SearchBox value={search} onChange={setSearch} placeholder="Search" />
        <div className="lg:hidden">
          <FiltersButton isOpen={areFiltersOpen} count={Number(kind !== "all") + Number(Boolean(from)) + Number(Boolean(to))} onToggle={() => setAreFiltersOpen((open) => !open)} />
        </div>
        <div className={`flex flex-wrap items-end gap-2 max-lg:order-last max-lg:w-full ${areFiltersOpen ? "" : "max-lg:hidden"}`}>
          <div className="w-full lg:hidden">
            <SegmentedControl options={FILTERS} value={kind} onChange={setKind} label="Type" />
          </div>
          <DateInput label="From" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={from} max={to || undefined} onChange={setFrom} />
          <DateInput label="To" className="min-w-36 flex-1 sm:w-44 sm:flex-none" value={to} min={from || undefined} onChange={setTo} />
          {(from || to) && (
            <button type="button" onClick={() => (setFrom(""), setTo(""))} className="press h-10 rounded-full px-4 text-sm font-medium text-neutral-500 hover-white hover:text-black">
              Clear dates
            </button>
          )}
        </div>
        <CsvButton
          iconOnPhone
          fileName="deleted-items"
          rows={shownItems}
          columns={[["What", (item) => item.label], ["Type", (item) => kindLabel(item.kind)], ["Deleted by", deletedBy], ["When", (item) => formatDateTime(item.deleted_at)], ["Reason", (item) => item.reason]]}
        />
      </div>
      {!hasMfa && <p className="px-1 text-xs font-medium">Restoring needs the two-step sign-in (the authenticator app or the emailed code).</p>}
      {openItem && <ItemDetails item={openItem} onClose={() => setOpenKey(null)} />}
      {error && !items ? (
        <ErrorState message={error.message} />
      ) : items ? (
        <DataTable phoneSearch={{ value: search, onChange: setSearch }}
          rows={shownItems}
          columns={columns}
          rowKey={keyOf}
          activeKey={openKey}
          onRowClick={(item) => setOpenKey(keyOf(item))}
          minWidth={820}
          emptyText="Nothing has been deleted"
          // Phone and tablet (team review, 23 Dec): what was deleted and its type; a tap opens who, when and why, with
          // Restore and the full record.
          mobileCard={(item) => (
            <>
              <p className="text-sm font-semibold wrap-break-word">{item.label}</p>
              <p className="mt-0.5 text-xs text-neutral-600">{kindLabel(item.kind)}</p>
            </>
          )}
          phoneDetails={(item) => ({
            facts: [
              ["Deleted by", deletedBy(item)],
              ["When", formatDateTime(item.deleted_at)],
              ["Reason", item.reason ?? "—"],
            ],
            actions: (
              <>
                {restoreButton(item)}
                <PhoneAction icon={FileText} label="Details" onClick={() => setOpenKey(keyOf(item))} />
              </>
            ),
          })}
        />
      ) : (
        <LoadingState />
      )}
    </div>
  );
}
