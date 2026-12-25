/**
 * =========================================================================
 * push.js — turns phone notifications on and off for this device
 * =========================================================================
 * PURPOSE
 *   Everything between the app and the browser's push system: can this
 *   phone do it, is it on, turn it on, turn it off, send a test.
 *
 * HOW IT WORKS
 *   Turning on asks the phone for permission, gets this app's public key
 *   from the mission-push function, and saves the phone's push address in
 *   mission_push_subs. The schedule on the server does the rest, so the app
 *   doesn't need to be open.
 *
 * IPHONE
 *   Apple allows web notifications only when the app was opened from its
 *   Home Screen icon (iOS 16.4 or later). In Safari `state` is 'install'.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 * =========================================================================
 */
import * as store from './store.js';

const ios = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
const installed = () => window.matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const able = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const bytes = (s) => Uint8Array.from(atob(s.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

/** A name the owner will recognize in the list of phones. */
const device = () => { const u = navigator.userAgent; return /iphone/i.test(u) ? 'iPhone' : /ipad/i.test(u) || ios() ? 'iPad' : /android/i.test(u) ? 'Android phone' : /mac/i.test(u) ? 'Mac' : /windows/i.test(u) ? 'Windows computer' : 'This device'; };

/** This device's push subscription, or null. */
async function current() { const reg = await navigator.serviceWorker.getRegistration(); return reg ? reg.pushManager.getSubscription() : null; }

/**
 * Where this device stands.
 * @returns {Promise<{state:'install'|'none'|'blocked'|'off'|'on', endpoint:string}>}
 */
export async function status() {
  if (!able()) return { state: ios() && !installed() ? 'install' : 'none', endpoint: '' };
  if (Notification.permission === 'denied') return { state: 'blocked', endpoint: '' };
  try { const s = await current(); if (s && Notification.permission === 'granted') return { state: 'on', endpoint: s.endpoint }; } catch (e) { /* treat as off */ }
  return { state: 'off', endpoint: '' };
}

/**
 * Turn notifications on for this device. Must run from a tap.
 * @returns {Promise<string|null>} an error to show, or null when it worked
 */
export async function enable() {
  // Ask first: phones ignore the request if anything slow happens before it.
  const ok = await Notification.requestPermission();
  if (ok !== 'granted') return ok === 'denied' ? 'Notifications are blocked for this app. See the steps on this screen.' : 'No problem. Nothing was turned on.';
  try {
    const key = await store.invoke('mission-push', { op: 'key' });
    if (!key.key) return key.error || 'Couldn\u2019t reach the server. Try again in a minute.';
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise((r) => setTimeout(r, 8000, null))]);
    if (!reg) return 'The app is still setting up. Close it, open it again, and try once more.';
    let sub = await reg.pushManager.getSubscription();
    // A subscription made with another key can't be used; replace it.
    if (sub && !sameKey(sub, key.key)) { await sub.unsubscribe(); sub = null; }
    if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: bytes(key.key) });
    const j = sub.toJSON();
    return (await store.saveSub({ endpoint: j.endpoint, p256dh: j.keys.p256dh, auth: j.keys.auth, device: device() })) ? null : 'Couldn\u2019t save this phone. Try again.';
  } catch (e) { return 'Your phone didn\u2019t allow it. Close the app, open it again, and try once more.'; }
}
/** Whether a subscription was made with this app's key. */
function sameKey(sub, key) { const a = sub.options && sub.options.applicationServerKey; if (!a) return true; const x = new Uint8Array(a), y = bytes(key); return x.length === y.length && x.every((v, i) => v === y[i]); }

/** Turn notifications off for this device. */
export async function disable() {
  try { const s = await current(); if (s) { await store.dropSub(s.endpoint); await s.unsubscribe(); } } catch (e) { /* already gone */ }
}

/** Replace an expired sign-up with a fresh one. Permission is already given, so nothing is asked. */
export async function renew() { try { const s = await current(); if (s) await s.unsubscribe(); } catch (e) { /* already gone */ } return enable(); }

/** Send a test to this device. @returns {Promise<string|null>} an error, or null */
export async function test(endpoint) { const r = await store.invoke('mission-push', { op: 'test', endpoint }); return r.ok ? null : r.error || 'Couldn\u2019t send it. Try again in a minute.'; }

/** Clear the red badge on the app icon. */
export function clearBadge() { try { if (navigator.clearAppBadge) navigator.clearAppBadge().catch(() => {}); } catch (e) { /* unsupported */ } }
