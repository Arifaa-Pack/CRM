"use client";

import { Bell, Search, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { Suspense, useCallback, useEffect, useRef, useState } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { useInbox } from "@/lib/api/crm";
import { byAttention, inboxKindLabel, isPricingNeeded } from "@/lib/api/tasks";
import { useNotifications } from "@/lib/api/notifications";
import { useSession } from "@/store/session";
import { formatRelative } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useNow } from "@/hooks/useNow";
import { openCommandPalette } from "@/components/CommandPalette";
import { NotificationList } from "@/components/NotificationList";
import { SearchBox } from "@/components/DataTable";
import { PAGE_TITLE_SLOT, markTitleSlotReady } from "@/components/PageTitle";
import { phoneTitleFor } from "@/components/Sidebar";
import { PricingNeededTag, TranslatedLine } from "@/components/lists";
import { Avatar, SegmentedControl } from "@/components/ui";
import { POPOVER_SPRING } from "@/config/motion";


/** The bell: notifications (WP-D9) and the items that need this person (the inbox), in two tabs. */
function AttentionBell() {
  const { data: inbox } = useInbox();
  const { data: notifications } = useNotifications();
  const now = useNow();
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<"NOTIFICATIONS" | "ATTENTION" | null>(null);
  const [search, setSearch] = useState("");
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, isOpen, useCallback(() => setIsOpen(false), []));
  // Pricing needed first, then overdue, then by due time: the same order as the Inbox.
  const items = [...(inbox ?? [])].sort(byAttention);
  const needle = search.trim().toLowerCase();
  const shownItems = needle ? items.filter((item) => [item.title, item.title_en, item.deal_number, inboxKindLabel(item.kind)].join(" ").toLowerCase().includes(needle)) : items;
  const pricingCount = items.filter((item) => isPricingNeeded(item.kind)).length;
  const unread = notifications?.unread ?? 0;
  const count = unread + items.length;
  // Until a tab is picked: a buyer waiting for a price first, then new notifications, otherwise what needs attention.
  const shownTab = tab ?? (unread > 0 && pricingCount === 0 ? "NOTIFICATIONS" : "ATTENTION");
  const tabs = [
    { id: "NOTIFICATIONS" as const, label: `Notifications (${unread})` },
    { id: "ATTENTION" as const, label: `Needs attention (${items.length})` },
  ];

  return (
    <div ref={containerRef} className="relative">
      <button
        onClick={() => setIsOpen((open) => !open)}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        aria-label={`${unread} unread notifications, ${items.length} items need attention`}
        className="group/bell relative z-40 press glass grid size-11 place-items-center rounded-full shadow-sm hover-white"
      >
        <Bell className="size-4 origin-top transition-transform group-hover/bell:animate-[ring_0.6s_ease-in-out]" />
        {count > 0 && (
          <span className="absolute -top-1 -right-1 grid h-5 min-w-5 place-items-center rounded-full bg-black px-1.5 text-[10px] font-semibold text-white ring-2 ring-white tabular-nums">
            {count}
          </span>
        )}
      </button>

      <AnimatePresence>
        {isOpen && (
          <motion.div
            role="dialog"
            aria-label="Needs attention"
            initial={{ opacity: 0, y: -6, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: -6, scale: 0.98 }}
            transition={POPOVER_SPRING}
            className="absolute top-full right-0 z-40 mt-2 w-[26rem] max-w-[calc(100vw-1.5rem)] rounded-3xl bg-white p-3 shadow-2xl ring-1 ring-black/5"
          >
            <div className="px-1 pt-1 pb-3">
              <SegmentedControl options={tabs} value={shownTab} onChange={setTab} label="Bell" fill />
            </div>
            {/* Team review (22 Dec): one search box for both tabs. */}
            <div className="px-1 pb-3 [&_label]:sm:w-full">
              <SearchBox value={search} onChange={setSearch} placeholder="Search" small keepOnPhone />
            </div>
            {shownTab === "NOTIFICATIONS" ? (
              <NotificationList items={notifications?.items ?? []} unread={unread} now={now} onOpen={() => setIsOpen(false)} search={search} />
            ) : (
              <>
              {/* Every item, so the list matches the number on the bell; a long list scrolls inside the box. */}
              {/* Usability review (18 Dec): a wider, solid box; each row shows its whole title (up to two lines) with room around it. */}
              <div className="scroll-thin max-h-[26rem] space-y-0.5 overflow-y-auto">
              {shownItems.map((item) => (
                <Link
                  key={`${item.kind}-${item.ref_id}`}
                  href={`/deals/${item.deal_id}`}
                  onClick={() => setIsOpen(false)}
                  className="flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors hover-white"
                >
                  <Avatar name={item.title} size="md" inverted={item.overdue || isPricingNeeded(item.kind)} />
                  <span className="min-w-0 flex-1">
                    {isPricingNeeded(item.kind) && <PricingNeededTag />}
                    <span className="line-clamp-2 text-sm leading-snug font-medium">{item.title}</span>
                    {/* §2.11: the English of a title in another language, as in the Inbox. */}
                    {item.title_en && <TranslatedLine text={item.title_en} />}
                    <span className="mt-0.5 block truncate text-xs text-neutral-500">
                      {[item.deal_number, isPricingNeeded(item.kind) ? null : inboxKindLabel(item.kind), item.overdue ? "Overdue" : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {now !== null && item.due_at && <span className="shrink-0 pt-0.5 text-[11px] text-neutral-400">{formatRelative(item.due_at, now)}</span>}
                </Link>
              ))}
              </div>
              {items.length === 0 && <p className="px-3 pb-4 text-sm text-neutral-400">Nothing needs you right now.</p>}
              {items.length > 0 && shownItems.length === 0 && <p className="px-3 pb-4 text-sm text-neutral-400">Nothing matches your search.</p>}
              {items.length > 0 && (
                <Link href="/inbox" onClick={() => setIsOpen(false)} className="press mt-2 block rounded-full px-3 py-2.5 text-center text-xs font-medium text-neutral-600 hover-white hover:text-black">
                  Open inbox
                </Link>
              )}
              </>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

/**
 * A session without the two-step check (mfa false) can't approve, change prices or settings, or mark Won. Since 17 Dec
 * (#333) an emailed code is the two-step check too, so only the break-glass admin signed in with an email code sees it.
 */
function EmailCodeNotice() {
  const { user } = useSession();
  // Wait for the signed-in person, so a reload's token renewal has finished first.
  if (!user || hasMfaSession()) return null;
  // CRM-12: on smaller screens a compact version, never hidden.
  return (
    <Link href="/account" className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-black px-3 text-xs font-medium text-white shadow-sm lg:px-4" title="This sign-in can't approve: sign in again with the authenticator app or the emailed code">
      <ShieldAlert className="size-4 shrink-0" />
      <span className="lg:hidden">No approvals</span>
      <span className="hidden lg:inline">This sign-in can&apos;t approve: sign in again with the authenticator app or the emailed code</span>
    </Link>
  );
}

/**
 * Leads has its own search, owner and filters, so the deal search is left out of the bar there from a laptop up
 * (usability review, 18 Dec); on a phone or tablet the page's own search is hidden, so the bar keeps it (22 Dec).
 */
const PAGES_WITHOUT_SEARCH = ["/pipeline"];

/** Reads the URL, so it waits inside Suspense: deal pages are made at runtime (the Sidebar does the same). */
function SearchForPage() {
  return PAGES_WITHOUT_SEARCH.includes(usePathname()) ? (
    <div className="lg:hidden">
      <GlobalSearchButton />
    </div>
  ) : (
    <GlobalSearchButton />
  );
}

function GlobalSearchButton() {
  return (
    <button
      onClick={openCommandPalette}
      aria-label="Global search: deals, contacts, companies, products and orders"
      title="Search deals, contacts, companies, products and orders (Ctrl+K)"
      className="group press glass flex h-11 flex-1 items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 text-sm text-neutral-400 shadow-sm hover-white hover:text-black max-lg:size-11 max-lg:flex-none max-lg:justify-center max-lg:p-0 lg:w-80 lg:flex-none"
    >
      <span className="grid size-8 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90">
        <Search className="size-3.5" />
      </span>
      {/* Looks like the other search boxes' placeholder (usability review, 18 Dec). */}
      {/* On a phone or tablet only the round icon shows, beside the bell, so it isn't mistaken for the page's own search (22 Dec). */}
      <span className="min-w-0 flex-1 truncate text-left font-semibold tracking-wide text-neutral-600 group-hover:text-black max-lg:hidden">Global Search</span>
    </button>
  );
}

/** The global search and the bell: in this bar from a tablet up, in the phone top bar (Sidebar) below that. */
export function PhoneActions() {
  return (
    <>
      <Suspense fallback={<GlobalSearchButton />}>
        <SearchForPage />
      </Suspense>
      <AttentionBell />
    </>
  );
}

export function TopBar() {
  // Phone (team review, 22 Dec): a main page's name is in the top bar beside the logo, so not again here; the
  // Overview keeps its greeting.
  const pathname = usePathname();
  const isNamedInPhoneBar = pathname !== "/" && phoneTitleFor(pathname) !== null;
  // The page's title is drawn into this bar only once it has hydrated (PageTitle).
  useEffect(markTitleSlotReady, []);
  return (
    <header className={`flex flex-wrap items-center justify-between gap-2 px-1 pt-1 pb-4 sm:flex-nowrap md:px-4 md:pb-5 ${isNamedInPhoneBar ? "max-md:pt-0 max-md:pb-1" : ""}`}>
      {/* The page's title is drawn here (PageTitle). On a phone the search and the bell sit in the top bar above. */}
      <div id={PAGE_TITLE_SLOT} className={`min-w-0 flex-1 lg:max-w-[60%] lg:flex-none lg:shrink-0 ${isNamedInPhoneBar ? "max-md:hidden" : ""}`} />
      <EmailCodeNotice />
      <div className="hidden md:flex md:min-w-0 md:items-center md:justify-end md:gap-2 lg:flex-1">
        <Suspense fallback={<GlobalSearchButton />}>
          <SearchForPage />
        </Suspense>
        <AttentionBell />
      </div>
    </header>
  );
}
