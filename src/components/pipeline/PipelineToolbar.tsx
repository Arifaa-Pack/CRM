"use client";

import { Columns3, List, SlidersHorizontal, UsersRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { STAGES } from "@/config/stages";
import type { DealStage } from "@/lib/api/client";
import { type PipelineFilters, hasActiveFilters } from "@/lib/pipeline-cards";
import { SegmentedControl } from "@/components/ui";
import { DatePicker } from "@/components/DatePicker";
import { Dropdown } from "@/components/Dropdown";
import { SearchBox } from "@/components/DataTable";
import { ExportIconMenu } from "@/components/ExportButtons";

/** #180: by buyer (the default), the stage board, or the table. */
export type PipelineView = "BUYERS" | "BOARD" | "TABLE";

const VIEWS = [
  { id: "BUYERS", label: "By buyer", icon: UsersRound },
  { id: "BOARD", label: "Board", icon: Columns3 },
  { id: "TABLE", label: "Table", icon: List },
] as const;

/** Usability review (18 Dec): each view has only the filters the team asked for. */
const VIEW_FILTERS: Record<PipelineView, (keyof PipelineFilters)[]> = {
  TABLE: ["productId", "buyerId", "from", "to"],
  BOARD: ["dealId", "stage", "buyerId", "from", "to"],
  BUYERS: ["from", "to"],
};

/** The filters a view doesn't have, cleared when switching to it, so nothing hidden keeps filtering. */
export const keepViewFilters = (filters: PipelineFilters, view: PipelineView): PipelineFilters =>
  Object.fromEntries(Object.entries(filters).map(([key, value]) => [key, ["search", "ownerId", ...VIEW_FILTERS[view]].includes(key) ? value : ""])) as unknown as PipelineFilters;

// Filter controls read like the search box's placeholder: semibold, slightly spaced, dark grey (usability review, 18 Dec).
export const CONTROL = "glass h-10 rounded-full text-sm font-semibold tracking-wide text-neutral-600 shadow-sm transition-[background-color,box-shadow,border-color] outline-none hover-white hover:shadow-md focus:border-black";
/** Phone / tablet (team, 23 Dec): the filters behind the icon sit in one line of equal boxes, three to a row. */
export const PHONE_FILTER_GRID = "max-lg:grid max-lg:grid-cols-3 max-lg:gap-2";
/** A filter box in that line: full cell width, a little tighter so its words fit. */
export const PHONE_FILTER = "max-lg:w-full max-lg:gap-1 max-lg:px-2.5 max-lg:text-[13px] max-lg:tracking-normal";
const PICKER = `${CONTROL} min-w-0 flex-1 px-4 sm:flex-none ${PHONE_FILTER}`;

type Option = { id: string; name: string };

/** "Filters (2)": opens the page's filters; black while any is set. Shared by Leads and Inventory. */
export function FiltersButton({ isOpen, count, onToggle }: { isOpen: boolean; count: number; onToggle: () => void }) {
  return (
    <button
      type="button"
      aria-expanded={isOpen}
      onClick={onToggle}
      aria-label="Filters"
      // Phone and tablet (team review, 22 Dec): only the three-line icon; black while a filter is set.
      className={`press flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm transition-colors max-lg:w-10 max-lg:justify-center max-lg:px-0 ${count ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}
    >
      <SlidersHorizontal className="size-4" />
      <span className="max-lg:hidden">Filters{count ? ` (${count})` : ""}</span>
    </button>
  );
}

/** "× Clear" beside the filters, shown while any is set. */
export function ClearFiltersButton({ onClear }: { onClear: () => void }) {
  return (
    <button onClick={onClear} className="press flex h-10 items-center gap-1 rounded-full px-4 text-sm text-neutral-500 transition-colors hover-white hover:text-black">
      <X className="size-3.5" /> Clear
    </button>
  );
}

interface PipelineToolbarProps {
  view: PipelineView;
  /** Whether the extra filters are shown (owned by the page, so it survives a reload). */
  areFiltersOpen: boolean;
  onToggleFilters: () => void;
  filters: PipelineFilters;
  /** Salespeople to filter by; empty hides the filter. */
  owners: Option[];
  products: Option[];
  buyers: Option[];
  deals: Option[];
  onFiltersChange: (filters: PipelineFilters) => void;
  onClear: () => void;
}

/**
 * Search and owner stay in view; the view's own filters sit behind one "Filters" button with a count, so the board
 * starts right under the toolbar, also on a phone.
 */
export function PipelineToolbar({ view, areFiltersOpen, onToggleFilters, filters, owners, products, buyers, deals, onFiltersChange, onClear }: PipelineToolbarProps) {
  const update = (patch: Partial<PipelineFilters>) => onFiltersChange({ ...filters, ...patch });
  const hiddenCount = VIEW_FILTERS[view].filter((key) => filters[key]).length;
  const has = (key: keyof PipelineFilters) => VIEW_FILTERS[view].includes(key);
  const picker = (key: "productId" | "buyerId" | "dealId", label: string, allLabel: string, options: Option[]) =>
    has(key) && (
      <Dropdown
        label={label}
        value={filters[key]}
        options={[{ value: "", label: allLabel }, ...options.map((option) => ({ value: option.id, label: option.name }))]}
        onChange={(next) => update({ [key]: next })}
        // Deals and buyers are long lists: type to find one (usability review, 18 Dec).
        searchable={key !== "productId"}
        className={`${PICKER} ${filters[key] ? "text-black" : ""}`}
      />
    );

  const ownerPicker = (
    <Dropdown
      label="Owner"
      value={filters.ownerId}
      options={[{ value: "", label: "All owners" }, ...owners.map((owner) => ({ value: owner.id, label: owner.name }))]}
      onChange={(next) => update({ ownerId: next })}
      className={`${CONTROL} min-w-0 flex-1 px-4 sm:flex-none ${PHONE_FILTER} ${filters.ownerId ? "border-black text-black" : ""}`}
    />
  );

  // The bar stays at the top while the cards scroll under it (usability review, 18 Dec). Only then does it get the
  // page's grey and a shadow, so the cards' text never shows through; at rest it has no background of its own.
  const marker = useRef<HTMLDivElement>(null);
  const [isStuck, setIsStuck] = useState(false);
  useEffect(() => {
    const element = marker.current;
    if (!element) return;
    const watcher = new IntersectionObserver(([entry]) => setIsStuck(!entry.isIntersecting));
    watcher.observe(element);
    return () => watcher.disconnect();
  }, []);
  return (
    <>
    <div ref={marker} aria-hidden className="h-px" />
    <div className={`animate-enter sticky top-0 z-20 -mx-1 mb-4 flex flex-wrap items-center gap-2 rounded-b-3xl px-1 py-2.5 transition-[background-color,box-shadow] duration-300 md:-mx-4 md:px-4 ${isStuck ? "bg-background/95 shadow-[0_12px_24px_-18px_rgb(0_0_0/0.35)] backdrop-blur-md" : ""}`}>
      <SearchBox value={filters.search} onChange={(search) => update({ search })} placeholder="Search" />
      {/* Team (24 Dec): the page's own search on a phone or tablet too, beside the Filters and download icons. */}
      <div className="min-w-0 flex-1 lg:hidden">
        <SearchBox value={filters.search} onChange={(search) => update({ search })} placeholder="Search" small keepOnPhone />
      </div>

      {/* From a laptop up the owner stays in view; on a phone or tablet it is the first filter behind the icon. */}
      {owners.length > 0 && <div className="max-lg:hidden">{ownerPicker}</div>}

      <FiltersButton isOpen={areFiltersOpen} count={hiddenCount} onToggle={onToggleFilters} />
      {hasActiveFilters(filters) && <ClearFiltersButton onClear={onClear} />}
      {/* Phone and tablet (team review, 22 Dec): the download icon right beside the Filters icon. */}
      <div className="lg:hidden">
        <ExportIconMenu entity="deals" />
      </div>

      {areFiltersOpen && (
        <div className={`animate-enter flex w-full flex-wrap items-center gap-2 ${PHONE_FILTER_GRID}`}>
          {owners.length > 0 && <div className="lg:hidden">{ownerPicker}</div>}
          {picker("productId", "Product", "All products", products)}
          {picker("dealId", "Deal", "All deals", deals)}
          {has("stage") && (
            <Dropdown
              label="Stage"
              value={filters.stage}
              options={[{ value: "", label: "All stages" }, ...STAGES.map((stage) => ({ value: stage.id, label: stage.label }))]}
              onChange={(next) => update({ stage: next as DealStage | "" })}
              className={`${PICKER} ${filters.stage ? "text-black" : ""}`}
            />
          )}
          {picker("buyerId", "Buyer", "All buyers", buyers)}
          {has("from") && <DatePicker label="From" placeholder="From Date" value={filters.from} max={filters.to || undefined} onChange={(from) => update({ from })} className={`${PICKER} lg:w-44`} />}
          {has("to") && <DatePicker label="To" placeholder="To Date" value={filters.to} min={filters.from || undefined} onChange={(to) => update({ to })} className={`${PICKER} lg:w-44`} />}
        </div>
      )}
    </div>
    </>
  );
}

export function ViewToggle({ view, onViewChange }: { view: PipelineView; onViewChange: (view: PipelineView) => void }) {
  return <SegmentedControl options={VIEWS} value={view} onChange={onViewChange} label="View" phoneChips />;
}
