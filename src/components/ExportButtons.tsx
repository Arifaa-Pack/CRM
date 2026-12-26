"use client";

import { Download } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useDismiss } from "@/hooks/useDismiss";
import { type ExportEntity, type ExportFormat, exportList } from "@/lib/api/records";
import { type CsvColumn, downloadCsv } from "@/lib/csv";
import { showToast } from "@/components/Toaster";

/** The menu's width (w-36) and the space it keeps from the screen's edge. */
const MENU_WIDTH = 144;
const EDGE_GAP = 8;

const FORMATS: { id: ExportFormat; label: string }[] = [
  { id: "csv", label: "CSV" },
  { id: "xlsx", label: "Excel" },
];

/**
 * Phone and tablet (team review, 22 Dec, Leads): one round download icon; a tap shows CSV and Excel under it.
 */
export function ExportIconMenu({ entity, alignRight = false }: { entity: ExportEntity; alignRight?: boolean }) {
  const [isOpen, setIsOpen] = useState(false);
  // Team (26 Dec): the menu opens to the side that has room, so it never runs off the screen on a small phone.
  const [opensLeft, setOpensLeft] = useState(alignRight);
  const boxRef = useRef<HTMLDivElement>(null);
  useDismiss(boxRef, isOpen, useCallback(() => setIsOpen(false), []));
  const toggle = () => {
    const box = boxRef.current?.getBoundingClientRect();
    if (box) setOpensLeft(alignRight || box.left + MENU_WIDTH > window.innerWidth - EDGE_GAP);
    setIsOpen((open) => !open);
  };
  return (
    <div ref={boxRef} className="relative">
      <button type="button" onClick={toggle} aria-label="Download" aria-expanded={isOpen} className="press glass grid size-10 place-items-center rounded-full text-neutral-600 shadow-sm hover-white hover:text-black">
        <Download className="size-4" />
      </button>
      {isOpen && (
        <div className={`animate-enter absolute top-full ${opensLeft ? "right-0" : "left-0"} z-30 mt-2 w-36 rounded-2xl bg-white p-1.5 shadow-2xl ring-1 ring-black/5`}>
          {FORMATS.map((format) => (
            <button key={format.id} type="button" onClick={() => (setIsOpen(false), void exportList(entity, format.id))} className="press block w-full rounded-xl px-3 py-2 text-left text-sm font-medium hover-white">
              {format.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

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
// iconOnPhone (team review, 22 Dec): below a laptop only the round download icon, like the other pages.
export function CsvButton<T>({ fileName, rows, columns, iconOnPhone = false }: { fileName: string; rows: T[]; columns: CsvColumn<T>[]; iconOnPhone?: boolean }) {
  return (
    <button
      type="button"
      // Team (24 Dec): every button that does something says so in a toast.
      onClick={() => (downloadCsv(fileName, rows, columns), showToast(`${fileName}.csv downloaded`))}
      disabled={rows.length === 0}
      aria-label="Download CSV"
      className={`press flex h-10 items-center gap-2 rounded-full bg-black/5 px-4 text-xs font-medium text-neutral-600 hover-white hover:text-black disabled:opacity-40 ${iconOnPhone ? "max-lg:glass max-lg:w-10 max-lg:justify-center max-lg:px-0 max-lg:shadow-sm" : ""}`}
    >
      <Download className={iconOnPhone ? "size-4 lg:size-3.5" : "size-3.5"} /> <span className={iconOnPhone ? "max-lg:hidden" : ""}>CSV</span>
    </button>
  );
}
