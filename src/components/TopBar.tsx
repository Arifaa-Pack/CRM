"use client";

import { Bell, CalendarDays, Search, ShieldAlert } from "lucide-react";
import { AnimatePresence, motion } from "motion/react";
import Link from "next/link";
import { useCallback, useRef, useState, useSyncExternalStore } from "react";
import { hasMfaSession } from "@/lib/api/client";
import { useInbox } from "@/lib/api/crm";
import { inboxKindLabel } from "@/lib/api/tasks";
import { useNotifications } from "@/lib/api/notifications";
import { useSession } from "@/store/session";
import { isDemoMode, subscribeDemoMode } from "@/lib/demo/demo-api";
import { formatRelative, formatToday } from "@/lib/format";
import { useDismiss } from "@/hooks/useDismiss";
import { useNow } from "@/hooks/useNow";
import { openCommandPalette } from "@/components/CommandPalette";
import { NotificationList } from "@/components/NotificationList";
import { Avatar, SegmentedControl } from "@/components/ui";
import { POPOVER_SPRING } from "@/config/motion";


/** The bell: notifications (WP-D9) and the items that need this person (the inbox), in two tabs. */
function AttentionBell() {
  const { data: inbox } = useInbox();
  const { data: notifications } = useNotifications();
  const now = useNow();
  const [isOpen, setIsOpen] = useState(false);
  const [tab, setTab] = useState<"NOTIFICATIONS" | "ATTENTION" | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);
  useDismiss(containerRef, isOpen, useCallback(() => setIsOpen(false), []));
  // Overdue first, then by due time: the same items as the Today inbox.
  const items = [...(inbox ?? [])].sort((a, b) => Number(b.overdue) - Number(a.overdue) || (a.due_at ?? "~").localeCompare(b.due_at ?? "~"));
  const unread = notifications?.unread ?? 0;
  const count = unread + items.length;
  // Until a tab is picked: new notifications first, otherwise what needs attention.
  const shownTab = tab ?? (unread > 0 ? "NOTIFICATIONS" : "ATTENTION");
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
            {shownTab === "NOTIFICATIONS" ? (
              <NotificationList items={notifications?.items ?? []} unread={unread} now={now} onOpen={() => setIsOpen(false)} />
            ) : (
              <>
              {/* Every item, so the list matches the number on the bell; a long list scrolls inside the box. */}
              {/* Usability review (18 Dec): a wider, solid box; each row shows its whole title (up to two lines) with room around it. */}
              <div className="scroll-thin max-h-[26rem] space-y-0.5 overflow-y-auto">
              {items.map((item) => (
                <Link
                  key={`${item.kind}-${item.ref_id}`}
                  href={`/deals/${item.deal_id}`}
                  onClick={() => setIsOpen(false)}
                  className="flex items-start gap-3 rounded-2xl px-3 py-2.5 transition-colors hover-white"
                >
                  <Avatar name={item.title} size="md" inverted={item.overdue} />
                  <span className="min-w-0 flex-1">
                    <span className="line-clamp-2 text-sm leading-snug font-medium">{item.title}</span>
                    <span className="mt-0.5 block truncate text-xs text-neutral-500">
                      {[item.deal_number, inboxKindLabel(item.kind), item.overdue ? "Overdue" : null].filter(Boolean).join(" · ")}
                    </span>
                  </span>
                  {now !== null && item.due_at && <span className="shrink-0 pt-0.5 text-[11px] text-neutral-400">{formatRelative(item.due_at, now)}</span>}
                </Link>
              ))}
              </div>
              {items.length === 0 && <p className="px-3 pb-4 text-sm text-neutral-400">Nothing needs you right now.</p>}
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

function DatePill() {
  const now = useNow();
  // The backend isn't reachable, so the screens show sample data.
  const isDemo = useSyncExternalStore(subscribeDemoMode, isDemoMode, () => false);
  return (
    <div className="lift glass hidden h-11 shrink-0 items-center gap-2.5 rounded-full px-4 text-sm whitespace-nowrap shadow-sm sm:flex">
      <CalendarDays className="size-4" />
      {now !== null && <span className="tabular-nums">{formatToday(now)}</span>}
      {isDemo && <span className="rounded-full bg-black px-2.5 py-0.5 text-[11px] font-medium text-white">Sample data</span>}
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
    <Link href="/account" className="press flex h-11 shrink-0 items-center gap-2 rounded-full bg-black px-3 text-xs font-medium text-white shadow-sm lg:px-4" title="This sign-in can't approve: sign in again with the authenticator app">
      <ShieldAlert className="size-4 shrink-0" />
      <span className="lg:hidden">No approvals</span>
      <span className="hidden lg:inline">This sign-in can&apos;t approve: sign in again with the authenticator app</span>
    </Link>
  );
}

export function TopBar() {
  return (
    <header className="flex items-center justify-between gap-2 px-1 pt-1 pb-5 md:px-4 md:pb-7">
      <DatePill />
      <EmailCodeNotice />
      <div className="flex flex-1 items-center justify-end gap-2">
        <button
          onClick={openCommandPalette}
          aria-label="Search Deals"
          className="group press glass flex h-11 flex-1 items-center gap-3 rounded-full py-1.5 pr-4 pl-1.5 text-sm text-neutral-400 shadow-sm hover-white hover:text-black lg:w-80 lg:flex-none"
        >
          <span className="grid size-8 place-items-center rounded-full bg-black text-white transition-transform duration-500 group-hover:rotate-90">
            <Search className="size-3.5" />
          </span>
          {/* Looks like the other search boxes' placeholder (usability review, 18 Dec). */}
          <span className="min-w-0 flex-1 truncate text-left font-semibold tracking-wide text-neutral-600 group-hover:text-black">Search Deals</span>
        </button>
        <AttentionBell />
      </div>
    </header>
  );
}
