"use client";

import { type ReactNode, useSyncExternalStore } from "react";
import { createPortal } from "react-dom";

/** The id of the top bar's empty left side, where the page's title is drawn. */
export const PAGE_TITLE_SLOT = "page-title";

// The top bar sits in its own <Suspense> (it reads the URL), so it can hydrate after the page. The title waits until
// the bar has mounted: drawn earlier, it would sit in the bar's server HTML and break its hydration (19 Dec).
let isSlotReady = false;
const listeners = new Set<() => void>();
const subscribe = (listener: () => void) => (listeners.add(listener), () => void listeners.delete(listener));
const findSlot = () => (isSlotReady ? document.getElementById(PAGE_TITLE_SLOT) : null);

/** Called once by the top bar after it has mounted; the waiting titles are drawn then. */
export function markTitleSlotReady() {
  if (isSlotReady) return;
  isSlotReady = true;
  listeners.forEach((listener) => listener());
}

/**
 * The page's title, shown in the top bar instead of a row of its own (usability review, 18 Dec): the bar's left side
 * was empty once the date left it, and the page's content now starts higher.
 */
export function PageTitle({ children }: { children: ReactNode }) {
  const slot = useSyncExternalStore(subscribe, findSlot, () => null);
  if (!slot) return null;
  return createPortal(<h1 className="animate-enter line-clamp-2 text-xl leading-tight font-light tracking-tight sm:truncate sm:text-3xl md:text-4xl">{children}</h1>, slot);
}
