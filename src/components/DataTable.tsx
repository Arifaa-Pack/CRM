"use client";

import type { ReactNode } from "react";
import { Search, SearchX } from "lucide-react";
import { CAPS_LABEL } from "@/components/ui";

export interface Column<Row> {
  label: string;
  /** Main line, then an optional small grey line under it. */
  cell: (row: Row) => ReactNode;
  sub?: (row: Row) => ReactNode;
  width?: string;
  alignRight?: boolean;
  /** A long value (e.g. an ERP category) wraps onto a second line instead of being cut with "…". */
  wrap?: boolean;
}

interface DataTableProps<Row> {
  rows: Row[];
  columns: Column<Row>[];
  rowKey: (row: Row) => string;
  onRowClick?: (row: Row) => void;
  /** The row whose details are open, shown highlighted. */
  activeKey?: string | null;
  minWidth?: number;
  emptyText?: string;
  /** On a phone or tablet, one card per row instead of a table that scrolls sideways. */
  mobileCard?: (row: Row) => ReactNode;
  /** The card has its own buttons (e.g. Restore), so it is a plain box, not one big button. */
  cardHasButtons?: boolean;
}

/**
 * The one table look of the app (usability review, 18 Dec), shared by DataTable and the hand-built tables (price tiers,
 * quote lines, …): a white card, black bold capital headings, roomy rows with dashed lines and a white hover.
 */
export const TABLE_CARD = "panel overflow-x-auto p-2";
export const TABLE_HEAD_ROW = `text-left ${CAPS_LABEL}`;
export const TABLE_TH = "px-4 py-3";
export const TABLE_TD = "px-4 py-3.5 align-middle";
export const TABLE_BODY = "divide-y divide-dashed divide-neutral-200";

/** The list layout every records screen shares: fixed columns, a main line and a grey line per cell. */
export function DataTable<Row>({ rows, columns, rowKey, onRowClick, activeKey, minWidth = 720, emptyText = "Nothing here", mobileCard, cardHasButtons = false }: DataTableProps<Row>) {
  if (rows.length === 0) {
    return (
      <div className="animate-enter panel flex flex-col items-center py-16 text-center">
        <SearchX className="size-6 text-neutral-400" />
        <p className="mt-3 font-medium">{emptyText}</p>
      </div>
    );
  }
  const table = (
    <div className={`animate-enter lift ${TABLE_CARD} ${mobileCard ? "hidden lg:block" : ""}`}>
      <table className="table-hover w-full table-fixed text-sm" style={{ minWidth }}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          {/* Every table's headings in black bold capitals, like the reference (usability review, 18 Dec). */}
          <tr className={TABLE_HEAD_ROW}>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={`${TABLE_TH} ${column.alignRight ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={TABLE_BODY}>
          {rows.map((row) => {
            const key = rowKey(row);
            return (
              <tr
                key={key}
                onClick={onRowClick && (() => onRowClick(row))}
                className={onRowClick ? "cursor-pointer" : undefined}
              >
                {columns.map((column) => (
                  <td
                    key={column.label}
                    className={`${TABLE_TD} ${activeKey === key ? "bg-white" : ""} ${column.alignRight ? "text-right" : ""}`}
                  >
                    <div className={`text-sm font-medium ${column.wrap ? "wrap-break-word" : "truncate"}`}>{column.cell(row)}</div>
                    {column.sub && <div className="mt-0.5 truncate text-xs text-neutral-500">{column.sub(row) ?? " "}</div>}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  if (!mobileCard) return table;
  return (
    <>
      {/* Phone / tablet: one white card with a compact row per record (like a contact list), not a card per row. */}
      <ul className={`animate-enter panel p-1.5 lg:hidden ${TABLE_BODY}`}>
        {rows.map((row) => (
          <li key={rowKey(row)}>
            {/* A row that opens something is a button; one with its own buttons inside (e.g. Stock's Edit) is a plain box. */}
            {onRowClick && !cardHasButtons ? (
              <button type="button" onClick={() => onRowClick(row)} className={`press block w-full rounded-2xl px-3 py-3 text-left transition-colors hover-white ${activeKey === rowKey(row) ? "bg-white" : ""}`}>
                {mobileCard(row)}
              </button>
            ) : (
              <div className="px-3 py-3">{mobileCard(row)}</div>
            )}
          </li>
        ))}
      </ul>
      {table}
    </>
  );
}

/**
 * The one search box of the app (usability review, 18 Dec): exactly the top bar's search: 44 px high, a 32 px black
 * round icon that turns on hover, the full width on a phone and 320 px from a tablet up.
 */
export function SearchBox({ value, onChange, placeholder }: { value: string; onChange: (value: string) => void; placeholder: string }) {
  return (
    <label className="group relative block w-full sm:w-80">
      {/* Above the input (z-10): the input's glass background is drawn later and would cover the black icon. */}
      <span className="pointer-events-none absolute top-1/2 left-1.5 z-10 grid size-8 -translate-y-1/2 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90">
        <Search className="size-3.5" />
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className="glass h-11 w-full rounded-full pr-4 pl-12 text-sm shadow-sm outline-none transition-all hover-white focus:bg-white focus:shadow-md"
      />
    </label>
  );
}
