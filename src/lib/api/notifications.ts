"use client";

/**
 * WP-D9 notifications: the signed-in person's in-app notifications (GET /v1/notifications, mark read) and browser
 * push (Web Push with VAPID). The push carries no content: the service worker (public/sw.js) shows a short alert
 * and the CRM reads the notifications when it opens.
 */
import { showToast } from "@/components/Toaster";
import { ApiError, api, unwrap, type Schemas } from "./client";
import { runAction } from "./crm";
import { revalidate, useApi } from "./use-api";

export type Notification = Schemas["NotificationOut"];

const NOTIFICATIONS = "notifications";
/** Polled while the CRM is open, like the inbox (v1 has no live channel). */
const POLL_MS = 30_000;

export const useNotifications = () => useApi(NOTIFICATIONS, async () => unwrap(await api.GET("/v1/notifications")), POLL_MS);

/** One notification opened (no toast), or every one ("Mark all read", with a toast). */
export async function markNotificationsRead(ids: string[] | null) {
  if (ids === null) return runAction(async () => unwrap(await api.POST("/v1/notifications/read", { body: { ids: null } })), "All marked as read", [NOTIFICATIONS]);
  try {
    unwrap(await api.POST("/v1/notifications/read", { body: { ids } }));
    revalidate(NOTIFICATIONS);
  } catch {
    // Opening the deal matters more than the read mark; it is marked again next time.
  }
}

// ---------- Browser push (Web Push, VAPID) ----------

const SERVICE_WORKER = "/sw.js";

export type PushState = "unsupported" | "blocked" | "off" | "on";

export const isPushSupported = () => typeof window !== "undefined" && "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;

/** The base64url VAPID key as the bytes PushManager.subscribe() expects. */
function keyBytes(base64Url: string): Uint8Array<ArrayBuffer> {
  const base64 = (base64Url + "=".repeat((4 - (base64Url.length % 4)) % 4)).replace(/-/g, "+").replace(/_/g, "/");
  const binary = atob(base64);
  const bytes = new Uint8Array(new ArrayBuffer(binary.length));
  for (let index = 0; index < binary.length; index++) bytes[index] = binary.charCodeAt(index);
  return bytes;
}

async function currentSubscription() {
  const registration = await navigator.serviceWorker.getRegistration(SERVICE_WORKER);
  return (await registration?.pushManager.getSubscription()) ?? null;
}

export async function readPushState(): Promise<PushState> {
  if (!isPushSupported()) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  return (await currentSubscription()) ? "on" : "off";
}

/** Asks the browser's permission, subscribes with the backend's VAPID key and registers this device. */
export async function turnOnPush(): Promise<PushState> {
  try {
    if ((await Notification.requestPermission()) !== "granted") return readPushState();
    const registration = await navigator.serviceWorker.register(SERVICE_WORKER);
    await navigator.serviceWorker.ready;
    const { public_key: publicKey } = unwrap(await api.GET("/v1/push/public-key"));
    const subscription = await registration.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyBytes(publicKey) });
    // SubscriptionIn: what PushManager.subscribe() returned (the keys are kept for a later payload).
    const body = subscription.toJSON() as Schemas["SubscriptionIn"];
    unwrap(await api.POST("/v1/push/subscriptions", { body }));
    showToast("Alerts are on for this device");
    return "on";
  } catch (error) {
    showToast(error instanceof ApiError ? error.message : "This browser couldn't turn alerts on");
    return readPushState();
  }
}

/** Removes this device on the backend first, then in the browser. */
export async function turnOffPush(): Promise<PushState> {
  try {
    const subscription = await currentSubscription();
    if (subscription) {
      unwrap(await api.POST("/v1/push/subscriptions/remove", { body: { endpoint: subscription.endpoint } }));
      await subscription.unsubscribe();
    }
    showToast("Alerts are off for this device");
    return "off";
  } catch (error) {
    showToast(error instanceof ApiError ? error.message : "This browser couldn't turn alerts off");
    return readPushState();
  }
}

/** The backend sends 50 at a time; a full page means there may be older ones. */
export const NOTIFICATION_PAGE_SIZE = 50;

/** Team review (18 Dec): the page of notifications before the oldest one shown (`before` = its created_at, BE-31). */
export async function fetchOlderNotifications(before: string): Promise<Notification[]> {
  return unwrap(await api.GET("/v1/notifications", { params: { query: { before } } })).items;
}
