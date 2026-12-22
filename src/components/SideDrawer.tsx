"use client";

import { X } from "lucide-react";
import { motion } from "motion/react";
import { usePathname } from "next/navigation";
import { type ReactNode, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useDismiss } from "@/hooks/useDismiss";
import { POPOVER_SPRING } from "@/config/motion";
import { titleCase } from "@/lib/format";

/**
 * The Catalog's side panel for any list (team review, 19 Dec): a row opens it on the right, with a title, a grey
 * line under it and a close button. Escape or a click outside closes it.
 * Drawn on the page body (team review, 19 Dec): inside a glass card (backdrop-filter) or the page's grow-in animation
 * (transform) a fixed panel was trapped in that box: Mark won showed inside its card, and on Requests the panel
 * opened small, then grew, after coming back to the page.
 * Real data (19 Dec): Next keeps a page alive while another one is open (cacheComponents), so an open panel is still
 * open when the user comes back. Its slide-in is a one-time animation (motion), so coming back doesn't replay it the
 * way a CSS animation does (small, then full size); and while another page is shown the panel is hidden.
 */
export function SideDrawer({ title, subtitle, onClose, children }: { title: ReactNode; subtitle?: ReactNode; onClose: () => void; children: ReactNode }) {
  const panelRef = useRef<HTMLDivElement>(null);
  const pathname = usePathname();
  const [openedOn] = useState(pathname);
  const isAway = pathname !== openedOn;
  useDismiss(panelRef, !isAway, onClose);
  return createPortal(
    <div className={`fixed inset-0 z-50 flex justify-end bg-black/20 backdrop-blur-[2px] ${isAway ? "hidden" : ""}`}>
      <motion.div
        ref={panelRef}
        role="dialog"
        aria-label={typeof title === "string" ? title : "Details"}
        initial={{ opacity: 0, x: 32 }}
        animate={{ opacity: 1, x: 0 }}
        transition={POPOVER_SPRING}
        className="scroll-thin h-full w-full max-w-2xl overflow-y-auto bg-neutral-50 px-5 pb-5 shadow-2xl md:rounded-l-[2rem] md:px-7 md:pb-7"
      >
        <section className="space-y-4">
          {/* Team review (19 Dec): the title stays at the top while the panel scrolls, with little room above the form. */}
          <header className="sticky top-0 z-10 -mx-5 flex items-start justify-between gap-3 bg-neutral-50 px-5 pt-5 pb-2 md:-mx-7 md:px-7 md:pt-6">
            <div className="min-w-0">
              <h2 className="text-lg font-light tracking-tight lg:text-2xl">{typeof title === "string" ? titleCase(title) : title}</h2>
              {subtitle && <p className="mt-1 text-sm text-neutral-500">{subtitle}</p>}
            </div>
            <button type="button" onClick={onClose} aria-label="Close" className="press grid size-9 shrink-0 place-items-center rounded-full hover-white">
              <X className="size-4" />
            </button>
          </header>
          {children}
        </section>
      </motion.div>
    </div>,
    document.body,
  );
}
