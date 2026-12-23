"use client";

import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";

export const PAGE_SIZE = 20;
/** How many page numbers show at once (usability review, 18 Dec: "1 2 3" tabs). */
const VISIBLE_PAGES = 3;

/**
 * Splits a list into pages. Going back to page 1 when the list changes size (a search or a filter), so a
 * shorter list never opens on an empty page.
 */
export function usePaging<Item>(items: Item[], pageSize = PAGE_SIZE) {
  const [page, setPage] = useState(1);
  const [seenLength, setSeenLength] = useState(items.length);
  if (seenLength !== items.length) {
    setSeenLength(items.length);
    setPage(1);
  }
  // pageSize Infinity (a short list shown whole): one page. Its start must stay 0, as 0 × Infinity is not a number
  // and would cut every row.
  const isOnePage = !Number.isFinite(pageSize);
  const pageCount = isOnePage ? 1 : Math.max(1, Math.ceil(items.length / pageSize));
  const current = Math.min(page, pageCount);
  const start = isOnePage ? 0 : (current - 1) * pageSize;
  return {
    pageItems: items.slice(start, start + pageSize),
    page: current,
    pageCount,
    setPage,
    first: items.length === 0 ? 0 : start + 1,
    last: Math.min(start + pageSize, items.length),
    total: items.length,
  };
}

/**
 * Phone "Show more" (team review, 22 Dec): the first `step` items, and `step` more per click; back to the first `step`
 * when the list changes size (a search or a tab).
 */
export function useShowMore<Item>(items: Item[], step = PAGE_SIZE) {
  const [count, setCount] = useState(step);
  const [seenLength, setSeenLength] = useState(items.length);
  if (seenLength !== items.length) {
    setSeenLength(items.length);
    setCount(step);
  }
  return { shownItems: items.slice(0, count), hasMore: items.length > count, showMore: () => setCount(count + step) };
}

interface PaginationProps {
  page: number;
  pageCount: number;
  setPage: (page: number) => void;
  first: number;
  last: number;
  total: number;
}

const PAGE_BUTTON = "press grid size-9 place-items-center rounded-full text-sm font-semibold tabular-nums transition-colors disabled:pointer-events-none disabled:opacity-30";

/**
 * ‹ 1 2 3 › page tabs under a list, black and white. Hidden when everything fits on one page. No "21–40 of 132"
 * count line (team review, 21 Dec).
 */
export function Pagination({ page, pageCount, setPage }: PaginationProps) {
  if (pageCount <= 1) return null;
  const windowStart = Math.max(1, Math.min(page - 1, pageCount - VISIBLE_PAGES + 1));
  const pages = Array.from({ length: Math.min(VISIBLE_PAGES, pageCount) }, (_, index) => windowStart + index);
  return (
    <nav aria-label="Pages" className="mt-3 flex flex-wrap items-center justify-end gap-2 px-1">
      <div className="flex items-center gap-1">
        <button type="button" aria-label="Previous page" disabled={page === 1} onClick={() => setPage(page - 1)} className={`${PAGE_BUTTON} hover-white`}>
          <ChevronLeft className="size-4" />
        </button>
        {pages.map((number) => (
          <button
            key={number}
            type="button"
            aria-label={`Page ${number}`}
            aria-current={number === page ? "page" : undefined}
            onClick={() => setPage(number)}
            className={`${PAGE_BUTTON} ${number === page ? "bg-black text-white" : "hover-white"}`}
          >
            {number}
          </button>
        ))}
        <button type="button" aria-label="Next page" disabled={page === pageCount} onClick={() => setPage(page + 1)} className={`${PAGE_BUTTON} hover-white`}>
          <ChevronRight className="size-4" />
        </button>
      </div>
    </nav>
  );
}
