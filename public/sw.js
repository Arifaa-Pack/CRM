/*
 * The CRM's service worker for browser alerts (WP-D9). A push carries no content: it only says "something new",
 * so the alert is short and opening it shows the CRM, which reads GET /v1/notifications itself.
 */
self.addEventListener("push", (event) => {
  event.waitUntil(
    self.registration.showNotification("Arifaa CRM", {
      body: "You have a new notification.",
      icon: "/images/arifa-leaf.png",
      tag: "arifaa-crm",
      renotify: true,
    }),
  );
});

/** Opens the CRM (or brings an open tab to the front). */
self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      return open ? open.focus() : self.clients.openWindow("/");
    }),
  );
});
