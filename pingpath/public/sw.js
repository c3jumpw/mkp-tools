/**
 * PingPath's service worker. It only shows birthday alerts and opens the app
 * when one is tapped. It never caches or touches the app's own pages.
 */
self.addEventListener("install", () => self.skipWaiting());
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("push", (e) => {
  let m = {};
  try {
    m = e.data.json();
  } catch {
    // shown with the defaults below
  }
  e.waitUntil(
    self.registration.showNotification(m.title || "PingPath", {
      body: m.body || "",
      tag: m.tag || "pingpath",
      renotify: true,
      icon: "/icon-192.png",
      data: { url: /^\/[a-z][a-z/]*$/.test(m.url || "") ? m.url : "/home" },
    })
  );
});

self.addEventListener("notificationclick", (e) => {
  e.notification.close();
  const url = (e.notification.data || {}).url || "/home";
  e.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((open) => {
      const c = open[0];
      if (!c) return self.clients.openWindow(url);
      return c
        .focus()
        .then((f) => (f || c).navigate(url))
        .catch(() => self.clients.openWindow(url));
    })
  );
});
