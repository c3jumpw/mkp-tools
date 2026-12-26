/**
 * =========================================================================
 * sw.js — service worker: app shell that opens fast and never goes stale
 * =========================================================================
 * PURPOSE
 *   Lets the home-screen app open quickly and show its last screen when the
 *   network is slow, without ever pinning an old version after a deploy.
 *
 * STRATEGY (same as Dispatch It v3+): network-first, cache fallback
 *   Same-origin app files only. Try the network (bypassing the HTTP cache),
 *   update the cache, and fall back to the cache if the network is down or
 *   slower than NETWORK_TIMEOUT_MS. Supabase and font requests are never
 *   touched here.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version.
 *   v2  2026-12-04  Cache name bumped for views.js v2.
 *   v3  2026-12-04  Cache name bumped for views.js v3 and app.js v2.
 *   v4  2026-12-25  Goal and coach files and the font added to the shell; cache
 *                   name bumped.
 *   v5  2026-12-25  Shows notifications and opens the right screen on tap.
 *   v6  2026-12-25  Cache name bumped for alertapp.js v2.
 *   v7  2026-12-25  Note files added to the shell.
 *   v8  2026-12-25  Cache name bumped: the coach reads notes.
 * =========================================================================
 */
const CACHE = 'mission-shell-v8';
/** Give up on the network after this long and answer from the cache. */
const NETWORK_TIMEOUT_MS = 3500;
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/store.js', 'js/views.js', 'js/logic.js', 'js/goallogic.js', 'js/goalviews.js', 'js/goalapp.js', 'js/coach.js', 'js/coachviews.js', 'js/coachapp.js', 'js/icons.js', 'js/nudges.js', 'js/notelogic.js', 'js/noteviews.js', 'js/push.js', 'js/alertviews.js', 'js/alertapp.js', 'vendor/fonts/archivo-6.0.0.woff2', 'js/config.js', 'js/changelog.js',
  'vendor/supabase-2.119.2.js', 'manifest.webmanifest', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/apple-touch-icon.png'];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL.map((u) => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET' || url.origin !== self.location.origin) return; // Supabase, fonts: straight to the network
  e.respondWith(networkFirst(e.request));
});

/** A message from the mission-push function: show it, and mark the app icon. */
self.addEventListener('push', (e) => {
  let m = {}; try { m = e.data.json(); } catch (err) { /* shown with the defaults below */ }
  e.waitUntil(Promise.all([
    self.registration.showNotification(m.title || 'Mission Control', { body: m.body || '', tag: 'mission-' + (m.tag || 'note'), renotify: true, icon: 'icons/icon-192.png', badge: 'icons/icon-192.png', data: { url: /^#[a-z]+$/.test(m.url || '') ? m.url : '#today' } }),
    self.navigator.setAppBadge && m.tag !== 'test' ? self.navigator.setAppBadge().catch(() => {}) : null
  ]));
});

/** Tapping a notification goes to the open app if there is one, else opens it. */
self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  const go = (e.notification.data || {}).url || '#today';
  e.waitUntil(self.clients.matchAll({ type: 'window', includeUncontrolled: true }).then((cs) => {
    const c = cs[0]; if (!c) return self.clients.openWindow('./index.html' + go);
    return c.focus().then((f) => (f || c).postMessage({ go })).catch(() => self.clients.openWindow('./index.html' + go));
  }));
});

/**
 * Network first with a timeout; cache on success; cached copy otherwise.
 * Navigations fall back to the cached index.html.
 */
async function networkFirst(req) {
  const cache = await caches.open(CACHE);
  const net = fetch(req, { cache: 'no-store' }).then((res) => { if (res && res.ok) cache.put(req, res.clone()); return res; });
  const timeout = new Promise((resolve) => setTimeout(resolve, NETWORK_TIMEOUT_MS, null));
  try {
    const res = await Promise.race([net, timeout]);
    if (res) return res;
  } catch (err) { /* offline: fall through to the cache */ }
  const hit = (await cache.match(req)) || (req.mode === 'navigate' ? await cache.match('index.html') : null);
  if (hit) return hit;
  return net; // nothing cached yet: wait for the network after all
}
