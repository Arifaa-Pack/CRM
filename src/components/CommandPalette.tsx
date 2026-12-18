"use client";

import { ArrowRight, CornerDownLeft, Search } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import { useRouter } from "next/navigation";
import { useEffect, useState, useSyncExternalStore, type KeyboardEvent } from "react";
import { stageLabel } from "@/config/stages";
import { useDeals } from "@/lib/api/crm";
import { FADE, POPOVER_SPRING } from "@/config/motion";

const DEAL_RESULT_LIMIT = 8;

interface SearchResult {
  key: string;
  title: string;
  subtitle: string;
  /** Shown on the right, beside the arrow (the deal's stage). */
  trailing: string;
  href: string;
}

let isPaletteOpen = false;
const listeners = new Set<() => void>();

function setPaletteOpen(open: boolean) {
  isPaletteOpen = open;
  listeners.forEach((notify) => notify());
}

export const openCommandPalette = () => setPaletteOpen(true);

function subscribe(notify: () => void) {
  listeners.add(notify);
  return () => {
    listeners.delete(notify);
  };
}

function PaletteDialog() {
  const { data: deals } = useDeals();
  const router = useRouter();
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);

  const needle = query.trim().toLowerCase();
  // Deals only (the pages are already in the side menu), by number or by the buyer's name (#180).
  const results: SearchResult[] = (deals ?? [])
    .filter((deal) => `${deal.number} ${deal.buyer_name ?? ""}`.toLowerCase().includes(needle))
    .slice(0, DEAL_RESULT_LIMIT)
    .map((deal) => ({ key: deal.id, title: deal.number, subtitle: deal.buyer_name ?? "", trailing: deal.stage === "READY_TO_CLOSE" ? "Ready" : stageLabel(deal.stage), href: `/deals/${deal.id}` }));
  const selectedIndex = Math.min(activeIndex, results.length - 1);

  const openResult = (result: SearchResult | undefined) => {
    if (!result) return;
    router.push(result.href);
    setPaletteOpen(false);
  };

  const handleKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "ArrowDown") setActiveIndex((selectedIndex + 1) % results.length);
    else if (event.key === "ArrowUp") setActiveIndex((selectedIndex - 1 + results.length) % results.length);
    else if (event.key === "Enter") openResult(results[selectedIndex]);
    else if (event.key === "Escape") setPaletteOpen(false);
    else return;
    event.preventDefault();
  };

  return (
    <motion.div
      className="fixed inset-0 z-50 flex items-start justify-center bg-black/20 px-4 pt-[12vh] backdrop-blur-[2px]"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
      exit={{ opacity: 0 }}
      transition={FADE}
      onMouseDown={() => setPaletteOpen(false)}
    >
      <motion.div
        role="dialog"
        aria-label="Search"
        className="w-full max-w-xl overflow-hidden rounded-[1.75rem] bg-white shadow-2xl"
        initial={{ opacity: 0, y: -8, scale: 0.98 }}
        animate={{ opacity: 1, y: 0, scale: 1 }}
        exit={{ opacity: 0, y: -8, scale: 0.98 }}
        transition={POPOVER_SPRING}
        onMouseDown={(event) => event.stopPropagation()}
      >
        <label className="flex items-center gap-3 border-b border-neutral-100 pr-4 pl-3">
          <span className="grid size-8 place-items-center rounded-full bg-black text-white">
            <Search className="size-3.5" />
          </span>
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            onKeyDown={handleKeyDown}
            role="combobox"
            aria-label="Search deals"
            aria-controls="command-results"
            aria-expanded={results.length > 0}
            aria-activedescendant={results.length > 0 ? `command-result-${selectedIndex}` : undefined}
            placeholder="Search By Deal Number Or Buyer Name"
            // The popup is only this field, so the site-wide keyboard ring would just box the text; the caret shows focus.
            className="h-14 flex-1 bg-transparent text-[15px] outline-none! placeholder:text-neutral-400"
          />
        </label>

        {/* Search-box pattern: the field above moves through these results (arrows, Enter); a click opens one too. */}
        <ul id="command-results" className="max-h-[50vh] overflow-y-auto p-2" role="listbox" aria-label="Deals found">
          {results.map((result, index) => (
            <li
              key={result.key}
              id={`command-result-${index}`}
              role="option"
              aria-selected={index === selectedIndex}
              onMouseEnter={() => setActiveIndex(index)}
              onClick={() => openResult(result)}
              className={`flex w-full cursor-pointer items-center gap-3 rounded-2xl px-4 py-2.5 text-left transition-colors ${index === selectedIndex ? "bg-neutral-100" : ""}`}
            >
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{result.title}</p>
                <p className="truncate text-xs text-neutral-600">{result.subtitle}</p>
              </div>
              {/* Plain text in one fixed-width column, left-aligned, so every stage (New, Qualified, Quotation…) starts at the same place. */}
              <span className="w-[4.75rem] shrink-0 truncate text-left text-xs font-bold text-black">{result.trailing}</span>
              {index === selectedIndex ? <CornerDownLeft className="size-4 shrink-0 text-neutral-400" /> : <ArrowRight className="size-4 shrink-0 text-neutral-300" />}
            </li>
          ))}
          {results.length === 0 && (
            <li role="option" aria-selected={false} aria-disabled="true" className="px-3 py-8 text-center text-sm text-neutral-500">
              No results for “{query}”
            </li>
          )}
        </ul>
      </motion.div>
    </motion.div>
  );
}

/** Deal search, opened with Ctrl+K / ⌘K or the search box in the top bar. */
export function CommandPalette() {
  const isOpen = useSyncExternalStore(subscribe, () => isPaletteOpen, () => false);

  useEffect(() => {
    const handleShortcut = (event: globalThis.KeyboardEvent) => {
      if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "k") {
        event.preventDefault();
        setPaletteOpen(!isPaletteOpen);
      }
    };
    window.addEventListener("keydown", handleShortcut);
    return () => window.removeEventListener("keydown", handleShortcut);
  }, []);

  return <AnimatePresence>{isOpen && <PaletteDialog />}</AnimatePresence>;
}
