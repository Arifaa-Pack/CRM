"use client";

import { X } from "lucide-react";
import { type ReactNode, useRef } from "react";
import { useDismiss } from "@/hooks/useDismiss";

/**
 * The Catalog's side panel for any list (team review, 19 Dec): a row opens it on the right, with a title, a grey
 * line under it and a close button. Escape or a click outside closes it.
 */
export function SideDrawer({ title, subtitle, onClose, children }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  useDismiss(panelRef, true, onClose);
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px]">
      <div ref={panelRef} role="dialog" aria-label={typeof title === "string" ? title : "Details"} className="animate-enter scroll-thin h-full w-full max-w-2xl overflow-y-auto bg-neutral-50 p-5 shadow-2xl md:rounded-l-[2rem] md:p-7">
        <section className="space-y-6">
          <header className="flex items-start justify-between gap-3">
            <div className="min-w-0">
              <h2 className="text-2xl font-light tracking-tight">{title}</h2>
              {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="press grid size-9 shrink-0 place-items-center rounded-full hover-white">
              <X className="size-4" />
            </button>
          </header>
          {children}
        </section>
      </div>
    </div>
  );
}
