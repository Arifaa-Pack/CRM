"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { NOTIFICATION_PAGE_SIZE, type Notification, fetchOlderNotifications, markNotificationsRead } from "@/lib/api/notifications";
import { formatRelative } from "@/lib/format";

/** WP-D9: the newest notifications, unread in bold; opening one marks it read and opens its deal. */
export function NotificationList({ items, unread, now, onOpen }: { items: Notification[]; unread: number; now: number | null; onOpen: () => void }) {
  const router = useRouter();
  // Team review (18 Dec, item 82): only the unread ones, on request.
  const [isUnreadOnly, setIsUnreadOnly] = useState(false);
  // Team review (18 Dec): older pages, loaded with "See older" and kept while the bell is open.
  const [older, setOlder] = useState<Notification[]>([]);
  const [hasOlder, setHasOlder] = useState(items.length >= NOTIFICATION_PAGE_SIZE);
  const [isLoadingOlder, setIsLoadingOlder] = useState(false);
  const all = [...items, ...older.filter((notification) => !items.some((item) => item.id === notification.id))];
  const shown = isUnreadOnly ? all.filter((notification) => !notification.read_at) : all;
  const loadOlder = async () => {
    setIsLoadingOlder(true);
    try {
      // BE-31 (19 Dec): `before` is the oldest shown notification's time, not its id
      const page = await fetchOlderNotifications(all[all.length - 1].created_at);
      setOlder((current) => [...current, ...page]);
      setHasOlder(page.length >= NOTIFICATION_PAGE_SIZE);
    } catch {
      setHasOlder(false);
    } finally {
      setIsLoadingOlder(false);
    }
  };
  const open = (notification: Notification) => {
    if (!notification.read_at) void markNotificationsRead([notification.id]);
    if (notification.deal_id) {
      onOpen();
      router.push(`/deals/${notification.deal_id}`);
    }
  };

  if (items.length === 0) return <p className="px-3 pb-4 text-sm text-neutral-400">No notifications yet.</p>;
  return (
    <>
      <div className="flex gap-1.5 px-3 pb-2">
        {[false, true].map((unreadOnly) => (
          <button key={String(unreadOnly)} type="button" aria-pressed={isUnreadOnly === unreadOnly} onClick={() => setIsUnreadOnly(unreadOnly)} className={`press rounded-full px-3 py-1 text-xs font-semibold transition-colors ${isUnreadOnly === unreadOnly ? "bg-black text-white" : "bg-black/5 hover:bg-black/10"}`}>
            {unreadOnly ? `Unread (${unread})` : "All"}
          </button>
        ))}
      </div>
      {shown.length === 0 && <p className="px-3 pb-4 text-sm text-neutral-400">Nothing unread.</p>}
      <div className="scroll-thin max-h-96 overflow-y-auto">
        {shown.map((notification) => (
          <button
            key={notification.id}
            type="button"
            onClick={() => open(notification)}
            className="flex w-full items-start gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover-white"
          >
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.read_at ? "bg-transparent" : "bg-black"}`} />
            <span className="min-w-0 flex-1">
              <span className={`block text-sm ${notification.read_at ? "text-neutral-600" : "font-semibold"}`}>{notification.title}</span>
              {notification.body && <span className="block text-xs text-neutral-500">{notification.body}</span>}
            </span>
            {now !== null && <span className="shrink-0 pt-0.5 text-[11px] text-neutral-400">{formatRelative(notification.created_at, now)}</span>}
          </button>
        ))}
        {hasOlder && !isUnreadOnly && (
          <button type="button" disabled={isLoadingOlder} onClick={() => void loadOlder()} className="press mt-1 block w-full rounded-full px-3 py-2 text-center text-xs font-medium hover-white disabled:text-neutral-400">
            {isLoadingOlder ? "Loading…" : "See older"}
          </button>
        )}
      </div>
      {unread > 0 && (
        <button type="button" onClick={() => void markNotificationsRead(null)} className="press mt-1 block w-full rounded-full px-3 py-2 text-center text-xs font-medium text-neutral-500 hover-white hover:text-black">
          Mark all read
        </button>
      )}
    </>
  );
}
