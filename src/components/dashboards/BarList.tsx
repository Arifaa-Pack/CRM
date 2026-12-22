"use client";

import { motion } from "motion/react";
import { type ReactNode, useState } from "react";
import { EASE_SMOOTH, GROW_DURATION, STAGGER_STEP } from "@/config/motion";
import { enterDelay } from "@/components/ui";
import { SearchBox } from "@/components/DataTable";

interface BarListProps {
  title: string;
  /** label → number; drawn in the given order. */
  entries: [label: string, value: number][];
  format?: (value: number) => string;
  isDark?: boolean;
  index?: number;
  /** Opens the list behind a bar (team review, 18 Dec, item 80); each row becomes a button. */
  onPick?: (row: number) => void;
  /** A search box over the rows (team review, 19 Dec). */
  searchable?: boolean;
  /** Shown at the top right, beside the title (a picker). */
  action?: ReactNode;
  emptyText?: string;
}

/** A titled card of horizontal bars (deals by country, pipeline by stage…), each value at the row's end. */
export function BarList({ title, entries: allEntries, format = (value) => value.toLocaleString(), isDark = false, index = 0, onPick, searchable = false, action, emptyText = "No data for this period" }: BarListProps) {
  const [search, setSearch] = useState("");
  const needle = search.trim().toLowerCase();
  // Each row keeps its place in the full list, so a click still opens the right one while searching.
  const entries = allEntries.map((entry, row) => ({ entry, row })).filter(({ entry: [label] }) => !needle || label.toLowerCase().includes(needle));
  const max = Math.max(1, ...allEntries.map(([, value]) => value));
  return (
    <section className={`animate-enter lift p-6 ${isDark ? "panel-dark" : "panel"}`} style={enterDelay(index)}>
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <h2 className="text-lg font-medium tracking-tight">{title}</h2>
        {action}
        {/* Team review (19 Dec): the search at the top right, beside the title. */}
        {searchable && allEntries.length > 0 && <SearchBox value={search} onChange={setSearch} placeholder="Search" />}
      </div>
      {entries.length === 0 && <p className={`text-sm ${isDark ? "text-neutral-500" : "text-neutral-400"}`}>{allEntries.length && needle ? "Nothing matches your search" : emptyText}</p>}
      {/* A long list scrolls inside the card (team review, 19 Dec); a searchable one keeps the same height while it narrows (on a phone it is only as tall as its rows). */}
      <ul className={`group/bars scroll-thin space-y-3 overflow-y-auto pr-1 ${searchable && allEntries.length > 0 ? "max-h-64 sm:h-64" : "max-h-80"}`}>
        {entries.map(({ entry: [label, value], row }) => (
          <li
            key={label}
            role={onPick ? "button" : undefined}
            tabIndex={onPick ? 0 : undefined}
            title={onPick ? "Open the list" : undefined}
            onClick={onPick && (() => onPick(row))}
            onKeyDown={onPick && ((event) => event.key === "Enter" && onPick(row))}
            className={`group grid grid-cols-[minmax(0,6.5rem)_1fr] items-center gap-3 sm:grid-cols-[minmax(0,10rem)_1fr] ${onPick ? `-mx-2 cursor-pointer rounded-full px-2 py-1 transition-colors ${isDark ? "hover:bg-white/10" : "hover:bg-black/5"}` : ""}`}
          >
            <span className={`truncate text-xs ${isDark ? "text-neutral-400" : "text-neutral-500"}`}>{label}</span>
            {/* The bar takes the room the value leaves, so a long amount never runs out of the card on a phone (18 Dec). */}
            <div className="flex min-w-0 items-center gap-2">
              <div className="min-w-0 flex-1">
                {value > 0 && (
                  <motion.div
                    initial={{ scaleX: 0 }}
                    animate={{ scaleX: 1 }}
                    transition={{ duration: GROW_DURATION, delay: 0.15 + row * STAGGER_STEP, ease: EASE_SMOOTH }}
                    className={`h-2.5 origin-left rounded-full transition-opacity duration-500 group-hover/bars:opacity-35 group-hover:opacity-100! ${isDark ? "bg-white" : "bg-black"}`}
                    style={{ width: `${(value / max) * 100}%` }}
                  />
                )}
              </div>
              <span className="shrink-0 text-xs font-medium whitespace-nowrap tabular-nums">{format(value)}</span>
            </div>
          </li>
        ))}
      </ul>
    </section>
  );
}
