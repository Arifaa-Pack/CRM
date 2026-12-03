/** The sample backend's notifications and browser push (WP-D9). */
import { demoId } from "./demo-data";
import { json } from "./demo-store";
import type { Handler } from "./demo-routes";

const MINUTE = 60_000;
/** A real-format VAPID public key, so the browser can subscribe in sample mode (it never receives a push). */
const SAMPLE_PUBLIC_KEY = "BFWX3llcFrbzXy6RqbNvO5oL2MWntomBAaALerWmEfyxTffNe52KS9XjmCZeuYV0yIZ2L6Pgtcr0WrjqUtYWMCs";

const at = (minutesAgo: number) => new Date(Date.now() - minutesAgo * MINUTE).toISOString();
const notificationId = (n: number) => `00000000-0000-4000-f000-${String(n).padStart(12, "0")}`;

/** Two unread and two read, newest first, each about a sample deal. */
const notifications = [
  { id: notificationId(1), kind: "special_price", title: "Special price asked on D-1045", body: "Karthik Raman asked for ₹8.50 per piece for 60,000.", deal_id: demoId("deal", 1045), created_at: at(12), read_at: null as string | null },
  { id: notificationId(2), kind: "approval", title: "Quote waiting for approval on D-1004", body: "Approve it before the time limit.", deal_id: demoId("deal", 1004), created_at: at(45), read_at: null as string | null },
  { id: notificationId(3), kind: "buyer_reply", title: "New reply on D-1005", body: "Sneha Reddy asked about delivery by the 25th.", deal_id: demoId("deal", 1005), created_at: at(180), read_at: at(170) },
  { id: notificationId(4), kind: "won", title: "D-1009 marked won", body: "Order O-1009 is in production.", deal_id: demoId("deal", 1009), created_at: at(60 * 26), read_at: at(60 * 25) },
];

const subscriptions = new Set<string>();

export const NOTIFICATION_ROUTES: [string, RegExp, Handler][] = [
  ["GET", /^\/v1\/notifications$/, (_, __, query) => {
    const items = query.get("unread") === "true" ? notifications.filter((item) => !item.read_at) : notifications;
    return json({ items, unread: notifications.filter((item) => !item.read_at).length });
  }],
  ["POST", /^\/v1\/notifications\/read$/, (_, body) => {
    const ids = body.ids as string[] | null;
    const now = new Date().toISOString();
    for (const item of notifications) if (!item.read_at && (ids === null || ids.includes(item.id))) item.read_at = now;
    return new Response(null, { status: 204 });
  }],
  ["GET", /^\/v1\/push\/public-key$/, () => json({ public_key: SAMPLE_PUBLIC_KEY })],
  ["POST", /^\/v1\/push\/subscriptions$/, (_, body) => (subscriptions.add(String(body.endpoint)), new Response(null, { status: 204 }))],
  ["POST", /^\/v1\/push\/subscriptions\/remove$/, (_, body) => (subscriptions.delete(String(body.endpoint)), new Response(null, { status: 204 }))],
];
