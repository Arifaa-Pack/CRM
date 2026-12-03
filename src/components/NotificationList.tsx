"use client";

import { useRouter } from "next/navigation";
import { type Notification, markNotificationsRead } from "@/lib/api/notifications";
import { formatRelative } from "@/lib/format";

/** WP-D9: the newest notifications, unread in bold; opening one marks it read and opens its deal. */
export function NotificationList({ items, unread, now, onOpen }: { items: Notification[]; unread: number; now: number | null; onOpen: () => void }) {
  const router = useRouter();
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
      <div className="scroll-thin max-h-96 overflow-y-auto">
        {items.map((notification) => (
          <button
            key={notification.id}
            type="button"
            onClick={() => open(notification)}
            className="flex w-full items-start gap-3 rounded-2xl px-3 py-2 text-left transition-colors hover:bg-neutral-100"
          >
            <span aria-hidden className={`mt-1.5 size-2 shrink-0 rounded-full ${notification.read_at ? "bg-transparent" : "bg-black"}`} />
            <span className="min-w-0 flex-1">
              <span className={`block text-sm ${notification.read_at ? "text-neutral-600" : "font-semibold"}`}>{notification.title}</span>
              {notification.body && <span className="block text-xs text-neutral-500">{notification.body}</span>}
            </span>
            {now !== null && <span className="shrink-0 pt-0.5 text-[11px] text-neutral-400">{formatRelative(notification.created_at, now)}</span>}
          </button>
        ))}
      </div>
      {unread > 0 && (
        <button type="button" onClick={() => void markNotificationsRead(null)} className="press mt-1 block w-full rounded-full px-3 py-2 text-center text-xs font-medium text-neutral-500 hover:bg-neutral-100 hover:text-black">
          Mark all read
        </button>
      )}
    </>
  );
}
