"use client";

import { motion } from "motion/react";
import { EASE_SMOOTH, GROW_DURATION, STAGGER_STEP } from "@/config/motion";
import { enterDelay } from "@/components/ui";

interface BarListProps {
  title: string;
  /** label → number; drawn in the given order. */
  entries: [label: string, value: number][];
  format?: (value: number) => string;
  isDark?: boolean;
  index?: number;
  /** Opens the list behind a bar (team review, 18 Dec, item 80); each row becomes a button. */
  onPick?: (row: number) => void;
}

/** A titled card of horizontal bars (deals by country, pipeline by stage…), each value at the row's end. */
export function BarList({ title, entries, format = (value) => value.toLocaleString(), isDark = false, index = 0, onPick }: BarListProps) {
  const max = Math.max(1, ...entries.map(([, value]) => value));
  return (
    <section className={`animate-enter lift p-6 ${isDark ? "panel-dark" : "panel"}`} style={enterDelay(index)}>
      <h2 className="mb-5 text-lg font-medium tracking-tight">{title}</h2>
      {entries.length === 0 && <p className={`text-sm ${isDark ? "text-neutral-500" : "text-neutral-400"}`}>No data for this period</p>}
      <ul className="group/bars space-y-3">
        {entries.map(([label, value], row) => (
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
