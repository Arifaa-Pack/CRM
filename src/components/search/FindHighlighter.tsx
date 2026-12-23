"use client";

import { useSearchParams } from "next/navigation";
import { useEffect } from "react";

const WAIT_STEP_MS = 100;
const MAX_WAIT_STEPS = 40;
const FLASH_MS = 2400;

/**
 * Team review (23 Dec): a global search result opens its page with ?find=<mark>; once the marked spot
 * ([data-find]) has loaded, it scrolls to the middle of the screen and is outlined for a moment. The mark then leaves
 * the address, so a refresh or the back button does not flash it again.
 */
export function FindHighlighter() {
  const find = useSearchParams().get("find");
  useEffect(() => {
    if (!find) return;
    let steps = 0;
    const timer = window.setInterval(() => {
      const target = document.querySelector<HTMLElement>(`[data-find="${CSS.escape(find)}"]`);
      if (!target && ++steps < MAX_WAIT_STEPS) return;
      window.clearInterval(timer);
      if (target) {
        target.scrollIntoView({ block: "center", behavior: "smooth" });
        target.classList.add("find-flash");
        window.setTimeout(() => target.classList.remove("find-flash"), FLASH_MS);
      }
      const url = new URL(window.location.href);
      url.searchParams.delete("find");
      window.history.replaceState(window.history.state, "", url);
    }, WAIT_STEP_MS);
    return () => window.clearInterval(timer);
  }, [find]);
  return null;
}
