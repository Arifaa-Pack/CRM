"use client";

import { Download } from "lucide-react";
import { type ExportEntity, type ExportFormat, exportList } from "@/lib/api/records";
import { type CsvColumn, downloadCsv } from "@/lib/csv";

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: "csv", label: "CSV" },
  { id: "xlsx", label: "Excel" },
];

/** §20.12: download this list as CSV or Excel. */
export function ExportButtons({ entity }: { entity: ExportEntity }) {
  return (
    <div className="flex items-center gap-1 rounded-full bg-black/5 p-1" role="group" aria-label="Export">
      <Download className="mx-2 size-3.5 text-neutral-500" />
      {FORMATS.map((format) => (
        <button key={format.id} onClick={() => void exportList(entity, format.id)} className="press rounded-full px-3 py-1.5 text-xs font-medium text-neutral-600 hover-white hover:text-black hover:shadow-sm">
          {format.label}
        </button>
      ))}
    </div>
  );
}

/** Saves the rows on screen (after search and filters) as CSV, for lists the backend cannot export. */
export function CsvButton<T>({ fileName, rows, columns }: { fileName: string; rows: T[]; columns: CsvColumn<T>[] }) {
  return (
    <button
      type="button"
      onClick={() => downloadCsv(fileName, rows, columns)}
      disabled={rows.length === 0}
      className="press flex h-10 items-center gap-2 rounded-full bg-black/5 px-4 text-xs font-medium text-neutral-600 hover-white hover:text-black disabled:opacity-40"
    >
      <Download className="size-3.5" /> CSV
    </button>
  );
}
