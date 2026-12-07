/* Bila-Bila Makan service worker: shows ILMU reminders and opens the app when one is tapped. */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (event) => event.waitUntil(self.clients.claim()));

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const action = (event.notification.data && event.notification.data.action) || "today";
  event.waitUntil(
    (async () => {
      const windows = await self.clients.matchAll({ type: "window", includeUncontrolled: true });
      for (const client of windows) {
        client.postMessage({ type: "reminder-action", action });
        if ("focus" in client) return client.focus();
      }
      return self.clients.openWindow(`/?reminder=${encodeURIComponent(action)}`);
    })(),
  );
});
