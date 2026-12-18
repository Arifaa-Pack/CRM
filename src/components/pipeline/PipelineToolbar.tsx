"use client";

import { Columns3, List, SlidersHorizontal, UsersRound, X } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { type PipelineFilters, type PipelineSort, hasActiveFilters } from "@/lib/pipeline-cards";
import { SegmentedControl } from "@/components/ui";
import { Dropdown } from "@/components/Dropdown";
import { SearchBox } from "@/components/DataTable";

/** #180: by buyer (the default), the stage board, or the table. */
export type PipelineView = "BUYERS" | "BOARD" | "TABLE";

const SORT_LABEL: Record<PipelineSort, string> = {
  DEFAULT: "Sort: Default",
  DUE: "Sort: Due soonest",
  UPDATED: "Sort: Recently updated",
};

const VIEWS = [
  { id: "BUYERS", label: "By buyer", icon: UsersRound },
  { id: "BOARD", label: "Board", icon: Columns3 },
  { id: "TABLE", label: "Table", icon: List },
] as const;

// Filter controls read like the search box's placeholder: semibold, slightly spaced, dark grey (usability review, 18 Dec).
const CONTROL = "glass h-10 rounded-full text-sm font-semibold tracking-wide text-neutral-600 shadow-sm transition-[background-color,box-shadow,border-color] outline-none hover-white hover:shadow-md focus:border-black";

/** Filters the backend applies (§20.3 / §7A.3): country, product, value range, and the team board's flags. */
export interface ServerFilters {
  country: string;
  productId: string;
  minValue: string;
  maxValue: string;
  unassigned: boolean;
  escalated: boolean;
  optedOut: boolean;
}

export const EMPTY_SERVER_FILTERS: ServerFilters = { country: "", productId: "", minValue: "", maxValue: "", unassigned: false, escalated: false, optedOut: false };
export const hasServerFilters = (filters: ServerFilters) => Object.entries(filters).some(([, value]) => Boolean(value));

interface PipelineToolbarProps {
  /** Whether the extra filters are shown (owned by the page, so it survives a reload). */
  areFiltersOpen: boolean;
  onToggleFilters: () => void;
  filters: PipelineFilters;
  serverFilters: ServerFilters;
  /** Salespeople to filter by; empty hides the filter. */
  owners: { id: string; name: string }[];
  products: { id: string; name: string }[];
  /** Unassigned and escalated are the team board's filters (manager, MD). */
  canSeeTeamFlags: boolean;
  onFiltersChange: (filters: PipelineFilters) => void;
  onServerFiltersChange: (filters: ServerFilters) => void;
  onClear: () => void;
}

function Toggle({ label, checked, onChange }: { label: string; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <button type="button" aria-pressed={checked} onClick={() => onChange(!checked)} className={`press h-10 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm transition-colors ${checked ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}>
      {label}
    </button>
  );
}

/**
 * Search and owner stay in view; everything else (sort, country, product, value range, team flags) sits behind one
 * "Filters" button with a count, so the board starts right under the toolbar, also on a phone.
 */
export function PipelineToolbar({ areFiltersOpen, onToggleFilters, filters, serverFilters, owners, products, canSeeTeamFlags, onFiltersChange, onServerFiltersChange, onClear }: PipelineToolbarProps) {
  const update = (patch: Partial<PipelineFilters>) => onFiltersChange({ ...filters, ...patch });
  const updateServer = (patch: Partial<ServerFilters>) => onServerFiltersChange({ ...serverFilters, ...patch });
  const hiddenCount = Object.values(serverFilters).filter(Boolean).length + (filters.sort === "DEFAULT" ? 0 : 1);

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
      <SearchBox value={filters.search} onChange={(search) => update({ search })} placeholder="Search Deals" />

      {owners.length > 0 && (
        <Dropdown
          label="Owner"
          value={filters.ownerId}
          options={[{ value: "", label: "All owners" }, ...owners.map((owner) => ({ value: owner.id, label: owner.name }))]}
          onChange={(next) => update({ ownerId: next })}
          className={`${CONTROL} min-w-0 flex-1 px-4 sm:flex-none ${filters.ownerId ? "border-black text-black" : ""}`}
        />
      )}

      <button
        type="button"
        aria-expanded={areFiltersOpen}
        onClick={onToggleFilters}
        className={`press flex h-10 shrink-0 items-center gap-2 rounded-full px-4 text-sm font-semibold tracking-wide shadow-sm transition-colors ${hiddenCount ? "bg-black text-white" : "glass text-neutral-600 hover-white"}`}
      >
        <SlidersHorizontal className="size-4" /> Filters{hiddenCount ? ` (${hiddenCount})` : ""}
      </button>

      {(hasActiveFilters(filters) || hasServerFilters(serverFilters)) && (
        <button onClick={onClear} className="press flex h-10 items-center gap-1 rounded-full px-4 text-sm text-neutral-500 transition-colors hover-white hover:text-black">
          <X className="size-3.5" /> Clear
        </button>
      )}

      {areFiltersOpen && (
        <div className="animate-enter flex w-full flex-wrap items-center gap-2">
          <Dropdown
            label="Sort deals"
            value={filters.sort}
            options={Object.entries(SORT_LABEL).map(([sort, label]) => ({ value: sort, label }))}
            onChange={(next) => update({ sort: next as PipelineSort })}
            className={`${CONTROL} min-w-0 flex-1 px-4 text-neutral-600 sm:flex-none`}
          />
          <input
            value={serverFilters.country}
            onChange={(event) => updateServer({ country: event.target.value.toUpperCase().replace(/[^A-Z]/g, "").slice(0, 2) })}
            placeholder="Country (e.g. AE)"
            aria-label="Country code, 2 letters (e.g. AE)"
            className={`${CONTROL} w-40 px-4 placeholder:font-semibold placeholder:tracking-wide placeholder:text-neutral-600`}
          />
          {products.length > 0 && (
            <Dropdown
              label="Product"
              value={serverFilters.productId}
              options={[{ value: "", label: "All products" }, ...products.map((product) => ({ value: product.id, label: product.name }))]}
              onChange={(next) => updateServer({ productId: next })}
              className={`${CONTROL} min-w-0 flex-1 px-4 sm:flex-none ${serverFilters.productId ? "text-black" : ""}`}
            />
          )}
          <input type="number" min="0" value={serverFilters.minValue} onChange={(event) => updateServer({ minValue: event.target.value })} placeholder="Min AED" aria-label="Minimum value in AED" className={`${CONTROL} w-32 px-4 placeholder:font-semibold placeholder:tracking-wide placeholder:text-neutral-600`} />
          <input type="number" min="0" value={serverFilters.maxValue} onChange={(event) => updateServer({ maxValue: event.target.value })} placeholder="Max AED" aria-label="Maximum value in AED" className={`${CONTROL} w-32 px-4 placeholder:font-semibold placeholder:tracking-wide placeholder:text-neutral-600`} />
          {canSeeTeamFlags && <Toggle label="Unassigned" checked={serverFilters.unassigned} onChange={(unassigned) => updateServer({ unassigned })} />}
          {canSeeTeamFlags && <Toggle label="Escalated" checked={serverFilters.escalated} onChange={(escalated) => updateServer({ escalated })} />}
          <Toggle label="Opted out" checked={serverFilters.optedOut} onChange={(optedOut) => updateServer({ optedOut })} />
        </div>
      )}
    </div>
    </>
  );
}

export function ViewToggle({ view, onViewChange }: { view: PipelineView; onViewChange: (view: PipelineView) => void }) {
  return <SegmentedControl options={VIEWS} value={view} onChange={onViewChange} label="View" />;
}
