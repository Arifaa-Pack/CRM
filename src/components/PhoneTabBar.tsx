"use client";

import type { LucideIcon } from "lucide-react";
import { useEffect, useRef } from "react";

export interface PhoneTab<T extends string> {
  id: T;
  label: string;
  /** Optional: Personal Information shows the names only (team review, 22 Dec). */
  icon?: LucideIcon;
}

/**
 * Phone and tablet (team review, 22 Dec): a page's sections as a tab bar, like the shared picture: an icon over a small
 * name, the chosen one black with a dot under it. It scrolls sideways; a tap brings the chosen tab to the middle.
 */
export function PhoneTabBar<T extends string>({ tabs, value, onChange, label }: { tabs: PhoneTab<T>[]; value: T; onChange: (tab: T) => void; label: string }) {
  const activeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    activeRef.current?.scrollIntoView({ inline: "center", block: "nearest", behavior: "smooth" });
  }, [value]);
  return (
    <nav aria-label={label} className="panel scroll-thin mb-4 flex gap-1 overflow-x-auto px-2 py-2 [background:#fff] lg:hidden">
      {tabs.map((tab) => {
        const isActive = tab.id === value;
        return (
          <button
            key={tab.id}
            ref={isActive ? activeRef : undefined}
            type="button"
            aria-current={isActive ? "page" : undefined}
            onClick={() => onChange(tab.id)}
            className={`press flex min-w-[4.75rem] flex-1 shrink-0 flex-col items-center gap-1 rounded-2xl px-2 pt-1.5 pb-1 text-[11px] whitespace-nowrap ${isActive ? "font-semibold text-black" : "text-neutral-400"}`}
          >
            {tab.icon && <tab.icon className="size-5" strokeWidth={isActive ? 2.2 : 1.8} />}
            <span className={tab.icon ? "" : "py-1 text-[13px]"}>{tab.label}</span>
            <span className={`size-1 rounded-full ${isActive ? "bg-black" : "bg-transparent"}`} />
          </button>
        );
      })}
    </nav>
  );
}
