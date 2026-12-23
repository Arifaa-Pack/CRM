"use client";

import { Boxes, ChevronDown, FileDown, FileSpreadsheet, History, ListChecks } from "lucide-react";
import { useCallback, useRef, useState } from "react";
import { useDismiss } from "@/hooks/useDismiss";
import { Button } from "@/components/ui";

/**
 * The buttons of an Import / export panel. Phone (team, 23 Dec): equal buttons on one line with Close among them
 * (two lines of two when there are four), the long names on two lines inside the button.
 */
export const TOOL_BUTTONS =
  "flex flex-wrap gap-2 max-lg:grid max-lg:auto-cols-fr max-lg:grid-flow-col max-lg:has-[>button:nth-of-type(4)]:grid-flow-row max-lg:has-[>button:nth-of-type(4)]:grid-cols-2 max-lg:*:h-auto! max-lg:*:min-h-10 max-lg:*:px-2.5! max-lg:*:py-2 max-lg:*:text-xs max-lg:*:leading-tight max-lg:*:whitespace-normal! max-lg:[&_svg]:hidden";
/** Phone (team, 23 Dec): a check's numbers as one card, a line each (name left, number right), not big boxes. */
export const COUNT_LIST = "max-lg:block max-lg:divide-y max-lg:divide-dashed max-lg:divide-neutral-200 max-lg:rounded-2xl max-lg:bg-white max-lg:px-4 max-lg:ring-1 max-lg:ring-black/5";
export const COUNT_ITEM = "max-lg:flex max-lg:flex-row-reverse max-lg:items-center max-lg:justify-between max-lg:rounded-none max-lg:bg-transparent max-lg:px-0 max-lg:py-2.5 max-lg:ring-0 max-lg:[&>p]:text-sm max-lg:[&>p:last-child]:text-neutral-600";
/** Phone: every note of a check in one look, a white card each. */
export const PHONE_NOTE = "max-lg:rounded-2xl max-lg:border-0 max-lg:bg-white max-lg:px-4 max-lg:py-3 max-lg:text-sm max-lg:text-black max-lg:ring-1 max-lg:ring-black/5";
/** The panel's own long help and its top Close: laptop only (phone has Close among the buttons). */
export const LAPTOP_ONLY = "max-lg:hidden";

export const PRODUCT_TOOLS = ["workbook", "priceList", "erp", "imports", "history"] as const;
export type ProductTool = (typeof PRODUCT_TOOLS)[number];

const TOOLS: { id: ProductTool; label: string; hint: string; icon: typeof History; needsWorkbook: boolean }[] = [
  { id: "workbook", label: "Product workbook", hint: "Main way: products, prices and website in one Excel", icon: FileSpreadsheet, needsWorkbook: true },
  { id: "priceList", label: "Price list", hint: "Prices only, as Excel", icon: FileDown, needsWorkbook: false },
  { id: "erp", label: "ERP import", hint: "Stock list from the ERP", icon: Boxes, needsWorkbook: true },
  { id: "imports", label: "Import history", hint: "Every import and upload: when, who, the file", icon: ListChecks, needsWorkbook: true },
  { id: "history", label: "Price changes", hint: "Who changed which price, and when", icon: History, needsWorkbook: false },
];

/** The catalogue tools in one menu, the product workbook first (CRM_API.md §5.1: the main way). */
export function ProductToolsMenu({ canUseWorkbook, onOpen }: { canUseWorkbook: boolean; onOpen: (tool: ProductTool) => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, isOpen, useCallback(() => setIsOpen(false), []));

  return (
    <div ref={containerRef} className="relative">
      <Button variant="secondary" aria-haspopup="menu" aria-expanded={isOpen} onClick={() => setIsOpen((open) => !open)}>
        Import / export <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
      </Button>
      {isOpen && (
        // On a phone the button sits on the left, so the menu opens from its left edge and never leaves the screen.
        <ul role="menu" className="animate-enter absolute top-full left-0 z-30 mt-2 w-80 max-w-[calc(100vw-2rem)] rounded-3xl bg-white p-2 shadow-2xl ring-1 ring-black/5 lg:right-0 lg:left-auto">
          {TOOLS.filter((tool) => canUseWorkbook || !tool.needsWorkbook).map((tool) => (
            <li key={tool.id}>
              <button
                role="menuitem"
                onClick={() => (setIsOpen(false), onOpen(tool.id))}
                className="flex w-full items-start gap-3 rounded-2xl px-3 py-2.5 text-left transition-colors hover-white"
              >
                <tool.icon className="mt-0.5 size-4 shrink-0" />
                <span className="min-w-0">
                  <span className="block text-sm font-medium">{tool.label}</span>
                  <span className="block text-xs text-neutral-500">{tool.hint}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
