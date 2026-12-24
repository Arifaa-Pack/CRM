"use client";

import { ChevronDown, type LucideIcon } from "lucide-react";
import Link from "next/link";
import { type ReactNode, useState } from "react";

/** One line of an opened row: a small grey label and its value. */
export type PhoneFact = [label: string, value: ReactNode];

/** What a phone row shows once opened: its facts, then its buttons (optional). */
export interface PhoneDetailsContent {
  facts: PhoneFact[];
  actions?: ReactNode;
  /** Long labels and values (a deal's product lines): each label above its value, short ones side by side. */
  stacked?: boolean;
}

/** Which row of a phone list is open: one at a time; a second tap on it closes it. */
export function useOpenRow() {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const toggle = (key: string) => setOpenKey((current) => (current === key ? null : key));
  return { openKey, toggle };
}

/**
 * Team review (23 Dec): the one way every list opens on a phone or tablet, all over the CRM (like the shared picture):
 * a round black arrow before the row, and a tap opens the details right under it; a second tap closes it.
 */
export function AccordionRow({ isOpen, onToggle, summary, details }: { isOpen: boolean; onToggle: () => void; summary: ReactNode; details: PhoneDetailsContent }) {
  // Only buttons, no facts (Message texts): they sit inside the row, at the right under its top-right word (team, 23 Dec).
  const isInline = details.facts.length === 0 && Boolean(details.actions);
  return (
    <div className="relative">
      <button type="button" aria-expanded={isOpen} onClick={onToggle} className={`press flex w-full items-center gap-3 rounded-2xl px-3 py-3 text-left transition-colors hover-white ${isOpen ? "bg-white" : ""} ${isOpen && isInline ? "pb-12" : ""}`}>
        <span className="grid size-7 shrink-0 place-items-center rounded-full bg-black text-white">
          <ChevronDown className={`size-4 transition-transform ${isOpen ? "rotate-180" : ""}`} />
        </span>
        <span className="min-w-0 flex-1">{summary}</span>
      </button>
      {isOpen && isInline && <div className="animate-enter absolute right-3 bottom-3 flex gap-2">{details.actions}</div>}
      {isOpen && !isInline && (
        <div className="animate-enter p-3">
          <PhoneDetails {...details} />
        </div>
      )}
    </div>
  );
}

/**
 * Phone and tablet: a short list that is not a table (an upload's check: products, problems, tiers) in the same
 * tap-to-open rows, inside a white card (team, 23 Dec). A laptop shows its own layout instead.
 */
export function PhoneOpenList<Item>({ items, keyOf, summary, details }: { items: Item[]; keyOf: (item: Item) => string; summary: (item: Item) => ReactNode; details: (item: Item) => PhoneDetailsContent }) {
  const openRow = useOpenRow();
  return (
    <ul className="divide-y divide-dashed divide-neutral-200 rounded-2xl bg-white p-1.5 ring-1 ring-black/5 lg:hidden">
      {items.map((item) => (
        <li key={keyOf(item)}>
          <AccordionRow isOpen={openRow.openKey === keyOf(item)} onToggle={() => openRow.toggle(keyOf(item))} summary={summary(item)} details={details(item)} />
        </li>
      ))}
    </ul>
  );
}

/**
 * The opened details: label and value on each line, with the same space on every side (team, 23 Dec). The row's
 * buttons sit at the right of the last line, not on a line of their own, so no empty space is left (team, 23 Dec).
 */
export function PhoneDetails({ facts, actions, stacked = false }: PhoneDetailsContent) {
  if (stacked) return <StackedDetails facts={facts} actions={actions} />;
  if (facts.length === 0) return actions ? <div className="flex flex-wrap items-center justify-end gap-2">{actions}</div> : null;
  return (
    <dl className="grid grid-cols-[5.5rem_1fr_auto] items-center gap-x-3 gap-y-2.5 text-sm">
      {facts.map(([label, value], index) => (
        <div key={`${label}-${index}`} className="contents">
          <dt className="text-xs text-neutral-500">{label}</dt>
          {/* The last value leaves the third column to the buttons; the others use the whole width. */}
          <dd className={`min-w-0 wrap-break-word ${actions && index === facts.length - 1 ? "" : "col-span-2"}`}>{value}</dd>
        </div>
      ))}
      {actions && <div className="flex items-center justify-end gap-2">{actions}</div>}
    </dl>
  );
}

/**
 * Team (24 Dec, deal product lines): a small grey label above each value, so no label breaks onto two lines. The
 * buttons sit at the right of the last value, as in every other list, not on a line of their own.
 */
function StackedDetails({ facts, actions }: Omit<PhoneDetailsContent, "stacked">) {
  return (
    <dl className="space-y-3 text-sm">
      {facts.map(([label, value], index) => (
        <div key={`${label}-${index}`} className="flex items-end gap-3">
          <div className="min-w-0 flex-1">
            <dt className="text-xs text-neutral-500">{label}</dt>
            <dd className="mt-0.5 leading-snug wrap-break-word">{value}</dd>
          </div>
          {actions && index === facts.length - 1 && <div className="flex shrink-0 gap-2">{actions}</div>}
        </div>
      ))}
    </dl>
  );
}

const ACTION_BUTTON = "press grid size-9 place-items-center rounded-full border border-neutral-300 bg-white hover:border-black disabled:opacity-40";

/** A round icon button at the bottom right of an opened row: opens a page (href) or does something (onClick). */
export function PhoneAction({ icon: Icon, label, href, onClick, disabled = false }: { icon: LucideIcon; label: string; href?: string; onClick?: () => void; disabled?: boolean }) {
  if (href) {
    return (
      <Link href={href} aria-label={label} title={label} className={ACTION_BUTTON}>
        <Icon className="size-4" />
      </Link>
    );
  }
  return (
    <button type="button" onClick={onClick} disabled={disabled} aria-label={label} title={label} className={ACTION_BUTTON}>
      <Icon className="size-4" />
    </button>
  );
}
