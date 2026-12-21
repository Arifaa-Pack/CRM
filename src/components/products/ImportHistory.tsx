"use client";

import { type ImportRun, useImportHistory } from "@/lib/api/catalogue";
import { formatDateTime } from "@/lib/format";
import { type Column, DataTable } from "@/components/DataTable";
import { ErrorState, LoadingState } from "@/components/ui";

const KIND_LABEL: Record<string, string> = { erp: "ERP stock list", workbook: "Product workbook", price_list: "Price list" };
const count = (value: number | null) => (value === null ? "—" : value.toLocaleString("en-AE"));

const COLUMNS: Column<ImportRun>[] = [
  { label: "When", cell: (run) => formatDateTime(run.at), sub: (run) => run.by_name ?? "—", width: "18%" },
  { label: "What", cell: (run) => KIND_LABEL[run.kind] ?? run.kind, sub: (run) => run.file_name ?? "File name not sent", width: "28%" },
  { label: "Rows", cell: (run) => count(run.rows), width: "10%", alignRight: true },
  { label: "Created", cell: (run) => count(run.created), width: "11%", alignRight: true },
  { label: "Updated", cell: (run) => count(run.updated), width: "11%", alignRight: true },
  { label: "Errors", cell: (run) => count(run.errors), width: "10%", alignRight: true },
  { label: "CMS drafts", cell: (run) => count(run.cms_drafts), width: "12%", alignRight: true },
];

/** #288 (16 Dec): every ERP import, product workbook upload and price-list upload, newest first: when, who, the file. */
export function ImportHistory({ onClose }: { onClose: () => void }) {
  const { data: runs, error } = useImportHistory(true);
  return (
    <section className="animate-enter panel space-y-4 p-5 md:p-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-lg font-medium tracking-tight">Import history</h2>
          <p className="text-xs text-neutral-500">Every ERP import and Excel upload: when, who, the file, and what it changed.</p>
        </div>
        <button onClick={onClose} className="press rounded-full px-3 py-1.5 text-xs text-neutral-500 hover-white hover:text-black">
          Close
        </button>
      </div>
      {error && !runs ? (
        <ErrorState message={error.message} status={error.status} />
      ) : runs ? (
        <DataTable
          rows={runs}
          columns={COLUMNS}
          rowKey={(run) => `${run.kind}-${run.at}`}
          minWidth={760}
          emptyText="No imports yet"
          mobileCard={(run) => (
            <>
              <p className="text-sm font-semibold">{KIND_LABEL[run.kind] ?? run.kind}</p>
              <p className="text-xs text-neutral-500">{[formatDateTime(run.at), run.by_name, run.file_name].filter(Boolean).join(" · ")}</p>
              <p className="mt-1 text-xs text-neutral-600">
                {count(run.rows)} rows · {count(run.created)} created · {count(run.updated)} updated · {count(run.errors)} errors
              </p>
            </>
          )}
        />
      ) : (
        <LoadingState />
      )}
    </section>
  );
}
