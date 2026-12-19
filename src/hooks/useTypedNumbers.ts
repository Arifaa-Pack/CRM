"use client";

import { useEffect } from "react";

const isNumberBox = (target: EventTarget | null): target is HTMLInputElement => target instanceof HTMLInputElement && target.type === "number";

/**
 * Team review (19 Dec): a number is only typed. The browser also changes a number box with the mouse wheel (while the
 * box is clicked into) and with the ↑ / ↓ keys; both are switched off for every number box in the CRM. The wheel then
 * scrolls the page as usual.
 */
export function useTypedNumbers() {
  useEffect(() => {
    const stopWheel = (event: WheelEvent) => {
      if (isNumberBox(event.target) && event.target === document.activeElement) event.target.blur();
    };
    const stopArrows = (event: KeyboardEvent) => {
      if (isNumberBox(event.target) && (event.key === "ArrowUp" || event.key === "ArrowDown")) event.preventDefault();
    };
    document.addEventListener("wheel", stopWheel, { passive: true });
    document.addEventListener("keydown", stopArrows);
    return () => {
      document.removeEventListener("wheel", stopWheel);
      document.removeEventListener("keydown", stopArrows);
    };
  }, []);
}
