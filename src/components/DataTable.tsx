"use client";

import { type CSSProperties, Fragment, type ReactNode } from "react";
import { ArrowRight, Pencil, Search, SearchX } from "lucide-react";
import { AccordionRow, PhoneAction, type PhoneDetailsContent, useOpenRow } from "@/components/PhoneAccordion";
import { CAPS_LABEL } from "@/components/ui";
import { PAGE_SIZE, Pagination, usePaging } from "@/components/Pagination";
import { titleCase } from "@/lib/format";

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
  /** A second, grey line under emptyText, e.g. the backend's reason a role may not see this ("requires role manager"). */
  emptyDetail?: string;
  /** On a phone or tablet, one card per row instead of a table that scrolls sideways. */
  mobileCard?: (row: Row) => ReactNode;
  /** The card has its own buttons (e.g. Restore), so it is a plain box, not one big button. */
  cardHasButtons?: boolean;
  /** Rows per page; longer lists get ‹ 1 2 3 › page tabs under them. */
  pageSize?: number;
  /** Extra content opened under the active row (e.g. a buyer's deals), across the full width. */
  expanded?: (row: Row) => ReactNode;
  /** A title and filters drawn inside the card, above the headings; the card then fills its height and only the rows scroll. */
  header?: ReactNode;
  /** Drawn at the bottom, inside the card when there is a header (e.g. a "See all" link). */
  footer?: ReactNode;
  /**
   * Phone and tablet (team review, 23 Dec): the one way every list opens there: a tap opens these facts and actions
   * under the row (PhoneAccordion), a second tap closes it; onRowClick then belongs to an action (e.g. Open).
   */
  phoneDetails?: (row: Row) => PhoneDetailsContent;
  /**
   * The simple form of phoneDetails: the opened row lists the other columns (label and value), and the bottom right has
   * one button with this name ("Edit …" a pencil, else an arrow) that does what a row click does on a laptop.
   */
  phoneOpenLabel?: string;
  /** Columns the opened row leaves out because its summary already shows them (team, 23 Dec). */
  phoneSkip?: string[];
  /** Team (24 Dec): the page's own search, at the top inside the list's card on a phone or tablet (a laptop has it above). */
  phoneSearch?: { value: string; onChange: (value: string) => void };
}

/**
 * The one table look of the app (usability review, 18 Dec), shared by DataTable and the hand-built tables (price tiers,
 * quote lines, …): a white card, black bold capital headings, roomy rows with dashed lines and a white hover.
 */
// Usability review (18 Dec): a plain white card, so the headings (white too, to stay readable over scrolled rows)
// show no box or edge of their own.
export const TABLE_CARD = "panel [background:#fff] overflow-x-auto p-2";
/**
 * Usability review (18 Dec): a list table keeps its size however much it holds. Its columns are fixed (long text is
 * cut or wraps inside its column), and on a laptop / desktop it is at most 70% of the screen high: more rows scroll
 * inside it under headings that stay in place. Phones keep the page's own scroll.
 */
// 19 Dec: no top padding where it scrolls (the headings take that room instead), so rows never show above the headings.
export const TABLE_LIMITS = "scroll-thin lg:max-h-[70vh] lg:overflow-y-auto lg:pt-0 lg:[&_thead_th]:pt-5 [&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-white";
export const TABLE_HEAD_ROW = `text-left ${CAPS_LABEL}`;
export const TABLE_TH = "px-4 py-3";
/** A run of 16 or more characters with no space: an email, a link or a code, which may break anywhere to fit. */
const LONG_RUN = /\S{16,}/;
export const TABLE_TD = "px-4 py-3.5 align-middle";
export const TABLE_BODY = "divide-y divide-dashed divide-neutral-200";
const STICKY_HEADINGS = "[&_thead_th]:sticky [&_thead_th]:top-0 [&_thead_th]:z-10 [&_thead_th]:bg-white";

/** The list layout every records screen shares: fixed columns, a main line and a grey line per cell. */
export function DataTable<Row>({ rows, columns, rowKey, onRowClick, activeKey, minWidth = 720, emptyText = "Nothing here", emptyDetail, mobileCard, cardHasButtons = false, pageSize = PAGE_SIZE, expanded, header, footer, phoneDetails: customDetails, phoneOpenLabel, phoneSkip = [], phoneSearch }: DataTableProps<Row>) {
  const openRow = useOpenRow();
  const phoneDetails =
    customDetails ??
    (phoneOpenLabel === undefined
      ? undefined
      : (row: Row): PhoneDetailsContent => ({
          // The first column is the row's own name (the card shows it); a column with no heading holds buttons.
          facts: columns.slice(1).filter((column) => column.label && !phoneSkip.includes(column.label)).map((column) => [column.label, column.cell(row)]),
          actions: onRowClick && <PhoneAction icon={phoneOpenLabel.startsWith("Edit") ? Pencil : ArrowRight} label={phoneOpenLabel} onClick={() => onRowClick(row)} />,
        }));
  const paging = usePaging(rows, pageSize);
  // A list with no page limit on a laptop (it scrolls in its own box) still shows 20 at a time on a phone.
  // Team (24 Dec): page numbers on a phone too, like the CMS (no Show more).
  const cardRows = paging.pageItems;
  const empty = (
    <div className={`flex flex-col items-center text-center ${header ? "flex-1 justify-center py-10" : "animate-enter panel py-16"}`}>
      {!emptyDetail && <SearchX className="mb-3 size-6 text-neutral-400" />}
      <p className="font-medium">{emptyText}</p>
      {emptyDetail && <p className="mt-1 text-sm text-neutral-500">{emptyDetail}</p>}
    </div>
  );
  // With a phone search, a search that finds nothing keeps the card (and its box) on a phone.
  if (rows.length === 0 && !header && !(phoneSearch && mobileCard)) return empty;
  const tableClass = header ? `scroll-thin min-h-0 flex-1 overflow-auto ${STICKY_HEADINGS}` : `animate-enter lift ${TABLE_CARD} ${TABLE_LIMITS}`;
  const table = (
    <div className={`${tableClass} ${mobileCard ? "hidden lg:block" : ""}`}>
      {/* Below a laptop the columns fit their text (table-auto) and the table scrolls sideways, so names show in full
          instead of "Ramesh Ku…" (team review, 22 Dec). */}
      {/* Team (26 Dec, iPad Pro 1024 px): from a tablet's width up to a wide laptop the table fills its box and wraps long
          text in its columns, instead of running past the box's edge; a phone keeps its sideways scroll, a wide laptop its width. */}
      <table className="table-hover w-full min-w-(--table-min) table-fixed text-sm max-lg:table-auto lg:min-w-0 lg:table-auto" style={{ "--table-min": `${minWidth}px` } as CSSProperties}>
        <colgroup>
          {columns.map((column) => (
            <col key={column.label} style={{ width: column.width }} />
          ))}
        </colgroup>
        <thead>
          {/* Every table's headings in black bold capitals, like the reference (usability review, 18 Dec). */}
          <tr className={TABLE_HEAD_ROW}>
            {columns.map((column) => (
              <th key={column.label} scope="col" className={`${TABLE_TH} max-lg:whitespace-nowrap lg:wrap-normal ${column.alignRight ? "text-right" : ""}`}>
                {column.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className={TABLE_BODY}>
          {paging.pageItems.map((row) => {
            const key = rowKey(row);
            const opened = expanded && activeKey === key ? expanded(row) : null;
            return (
              <Fragment key={key}>
              <tr
                onClick={onRowClick && (() => onRowClick(row))}
                className={onRowClick ? "cursor-pointer" : undefined}
              >
                {columns.map((column) => {
                  // Text from the backend: every word starts with a capital, whatever was typed (team review, 19 Dec).
                  const raw = column.cell(row);
                  const value = typeof raw === "string" ? titleCase(raw) : raw;
                  const sub = column.sub?.(row);
                  // From a tablet up, laptops too (team, 26 Dec: nothing cut with "…"): a word stays whole; only a long run with no spaces (an email, a link) may break.
                  const fit = (text: unknown) => `lg:whitespace-normal ${typeof text === "string" && LONG_RUN.test(text) ? "lg:wrap-anywhere" : "lg:wrap-break-word"}`;
                  return (
                  <td
                    key={column.label}
                    className={`${TABLE_TD} ${activeKey === key ? "bg-white" : ""} ${column.alignRight ? "text-right" : ""}`}
                  >
                    {/* A text cut with "…" shows in full on hover. */}
                    <div className={`text-sm font-medium ${column.wrap ? "wrap-break-word" : `truncate ${fit(value)}`}`} title={!column.wrap && typeof value === "string" ? value : undefined}>
                      {value}
                    </div>
                    {column.sub && <div className={`mt-0.5 truncate text-xs text-neutral-500 ${fit(sub)}`}>{(typeof sub === "string" ? titleCase(sub) : sub) ?? " "}</div>}
                  </td>
                  );
                })}
              </tr>
              {opened && (
                <tr>
                  <td colSpan={columns.length} className="px-4 pt-1 pb-4">
                    {opened}
                  </td>
                </tr>
              )}
              </Fragment>
            );
          })}
        </tbody>
      </table>
    </div>
  );
  const pages = <Pagination {...paging} />;
  const rowList = mobileCard && (
      // Phone / tablet: one white card with a compact row per record (like a contact list), not a card per row.
      <ul className={`lg:hidden ${header || phoneSearch ? "p-0" : "animate-enter panel p-1.5"} ${TABLE_BODY}`}>
        {cardRows.map((row) => (
          <li key={rowKey(row)}>
            {/* A row that opens something is a button; one with its own buttons inside (e.g. Stock's Edit) is a plain box. */}
            {phoneDetails ? (
              <AccordionRow isOpen={openRow.openKey === rowKey(row)} onToggle={() => openRow.toggle(rowKey(row))} summary={mobileCard(row)} details={phoneDetails(row)} />
            ) : onRowClick && !cardHasButtons ? (
              <button type="button" onClick={() => onRowClick(row)} className={`press block w-full rounded-2xl px-3 py-3 text-left transition-colors hover-white ${activeKey === rowKey(row) ? "bg-white" : ""}`}>
                {mobileCard(row)}
              </button>
            ) : (
              <div className="px-3 py-3">{mobileCard(row)}</div>
            )}
            {expanded && activeKey === rowKey(row) && <div className="px-3 pb-3">{expanded(row)}</div>}
          </li>
        ))}
      </ul>
  );
  const mobileList = phoneSearch && !header && rowList ? (
    <div className="animate-enter panel p-1.5 lg:hidden">
      <div className="px-1.5 pt-1.5 pb-1">
        <SearchBox value={phoneSearch.value} onChange={phoneSearch.onChange} placeholder="Search" small keepOnPhone />
      </div>
      {rows.length === 0 ? <p className="px-3 py-6 text-center text-sm text-neutral-500">{emptyText}</p> : rowList}
    </div>
  ) : rowList;
  if (rows.length === 0 && mobileList && !header) {
    return (
      <>
        {mobileList}
        <div className="hidden lg:block">{empty}</div>
      </>
    );
  }
  if (header) {
    // Team review (19 Dec): the title and filters sit inside the card, which keeps its height; the rows scroll under fixed headings.
    return (
      <section className="animate-enter lift panel flex h-full flex-col p-2 [background:#fff]">
        <div className="px-3 pt-3 pb-2">{header}</div>
        {rows.length === 0 ? empty : (
          <>
            {mobileList}
            {table}
          </>
        )}
        {pages}
        {footer}
      </section>
    );
  }
  if (!mobileList) return <>{table}{pages}{footer}</>;
  return (
    <>
      {mobileList}
      {table}
      {pages}
      {footer}
    </>
  );
}

/**
 * The one search box of the app (usability review, 18 Dec): exactly the top bar's search: 44 px high, a 32 px black
 * round icon that turns on hover, the full width on a phone and 320 px from a tablet up.
 */
/** `small`: the size and look of the filter dropdowns beside it, with the same black edge on click (Overview, team review 21 Dec). */
export function SearchBox({ value, onChange, placeholder, small = false, keepOnPhone = false }: { value: string; onChange: (value: string) => void; placeholder: string; small?: boolean; keepOnPhone?: boolean }) {
  return (
    // Phone and tablet (team review, 22 Dec): only the top bar's Global Search; a page's own box shows from a laptop up
    // (keepOnPhone: the Overview lists and the bell keep theirs).
    <label className={`group relative w-full sm:w-80 ${keepOnPhone ? "block" : "hidden lg:block"}`}>
      {/* Above the input (z-10): the input's glass background is drawn later and would cover the black icon. */}
      <span className={`pointer-events-none absolute top-1/2 z-10 grid ${small ? "left-1 size-7" : "left-1.5 size-8"} -translate-y-1/2 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90`}>
        <Search className="size-3.5" />
      </span>
      <input
        type="search"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        placeholder={placeholder}
        aria-label={placeholder}
        className={`glass w-full rounded-full pr-4 shadow-sm outline-none transition-all hover-white ${small ? "h-9 pl-10 text-xs font-semibold tracking-wide placeholder:text-neutral-600 focus:border-black" : "h-11 pl-12 text-sm focus:bg-white focus:shadow-md"}`}
      />
    </label>
  );
}

export type Fact = [label: string, value: ReactNode];

/**
 * Label / value facts as a table (usability review, 18 Dec): DETAIL / VALUE headings, one row per fact, long values
 * wrapping. Empty values are skipped. Used by the catalogue drawer and the deal's quote.
 */
export function FactTable({ facts, labelWidth = "45%" }: { facts: Fact[]; labelWidth?: string }) {
  const rows = facts.filter(([, value]) => value !== undefined && value !== null && value !== false && value !== "");
  const columns: Column<Fact>[] = [
    { label: "Detail", cell: ([label]) => label, width: labelWidth },
    { label: "Value", cell: ([, value]) => value, wrap: true },
  ];
  return <DataTable rows={rows} columns={columns} rowKey={([label]) => label} minWidth={300} emptyText="No details yet" pageSize={Infinity} />;
}
