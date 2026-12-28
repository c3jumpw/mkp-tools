/** Turns birthday alerts on and off for this device. Everything the browser's push system needs is here. */
import { createClient } from "@/lib/supabase/client";

/** `install`: an iPhone or iPad where PingPath wasn't opened from its Home Screen icon. */
export type AlertState = "install" | "unsupported" | "blocked" | "off" | "on";

const isApplePhone = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isInstalled = () =>
  window.matchMedia("(display-mode: standalone)").matches || (navigator as { standalone?: boolean }).standalone === true;
const canPush = () => "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
const toBytes = (s: string) => Uint8Array.from(atob(s.replace(/-/g, "+").replace(/_/g, "/")), (c) => c.charCodeAt(0));

function deviceName() {
  const u = navigator.userAgent;
  if (/iphone/i.test(u)) return "iPhone";
  if (/ipad/i.test(u) || isApplePhone()) return "iPad";
  if (/android/i.test(u)) return "Android phone";
  if (/mac/i.test(u)) return "Mac";
  return /windows/i.test(u) ? "Windows computer" : "This device";
}

async function subscription() {
  const reg = await navigator.serviceWorker.getRegistration("/");
  return reg ? reg.pushManager.getSubscription() : null;
}

/** Where this device stands. "On" means both the phone and PingPath's server agree. */
export async function alertState(): Promise<AlertState> {
  if (!canPush()) return isApplePhone() && !isInstalled() ? "install" : "unsupported";
  if (Notification.permission === "denied") return "blocked";
  if (Notification.permission !== "granted") return "off";
  const sub = await subscription();
  if (!sub) return "off";
  const { data, error } = await createClient().from("pingpath_push_subs").select("id").eq("endpoint", sub.endpoint).maybeSingle();
  return data || error ? "on" : "off";
}

async function call(body: object): Promise<{ key?: string; error?: string }> {
  const { data, error } = await createClient().functions.invoke("pingpath-push", { body });
  if (!error) return data;
  const said = await (error as { context?: Response }).context?.json?.().catch(() => null);
  return { error: said?.error || "Couldn't reach the server. Try again in a minute." };
}

/** Must run from a tap. Returns what went wrong, or null when alerts are on. */
export async function turnOnAlerts(): Promise<string | null> {
  // Ask first: phones ignore the request if anything slow happens before it.
  const answer = await Notification.requestPermission();
  if (answer === "denied") return "Notifications are blocked for PingPath on this device.";
  if (answer !== "granted") return "Nothing was turned on.";
  try {
    const { key, error } = await call({ op: "key" });
    if (!key) return error || "Couldn't reach the server. Try again in a minute.";
    await navigator.serviceWorker.register("/sw.js", { scope: "/" });
    const reg = await Promise.race([navigator.serviceWorker.ready, new Promise<null>((r) => setTimeout(r, 8000, null))]);
    if (!reg) return "PingPath is still setting up. Close it, open it again, and try once more.";
    // A leftover sign-up may be expired or made with another key, so start fresh.
    await (await reg.pushManager.getSubscription())?.unsubscribe();
    const sub = (await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: toBytes(key) })).toJSON();
    const { error: failed } = await createClient()
      .from("pingpath_push_subs")
      .upsert(
        { endpoint: sub.endpoint, p256dh: sub.keys?.p256dh, auth: sub.keys?.auth, device: deviceName() },
        { onConflict: "user_id,endpoint" }
      );
    return failed ? "Couldn't save this device. Try again." : null;
  } catch {
    return "This device didn't allow it. Close PingPath, open it again, and try once more.";
  }
}

/** Returns what went wrong, or null when alerts are off. */
export async function turnOffAlerts(): Promise<string | null> {
  const sub = await subscription();
  if (!sub) return null;
  const { error } = await createClient().from("pingpath_push_subs").delete().eq("endpoint", sub.endpoint);
  // Either one is enough to stop the alerts.
  const stopped = await sub.unsubscribe().catch(() => false);
  return error && !stopped ? "Couldn't turn them off. Check your connection and try again." : null;
}

export async function sendTestAlert(): Promise<string | null> {
  const sub = await subscription();
  if (!sub) return "This device isn't signed up any more. Turn alerts on again.";
  return (await call({ op: "test", endpoint: sub.endpoint })).error || null;
}
