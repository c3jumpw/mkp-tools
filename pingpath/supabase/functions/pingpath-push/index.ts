/**
 * pingpath-push: sends PingPath's birthday alerts (Supabase Edge Function).
 *
 * pg_cron -> public.pingpath_push_tick() finds people with a signed-up device
 * who haven't been handled today -> calls this with op 'run' -> birthdayAlert.ts
 * writes the message, or nothing -> each device gets it. pingpath_push_log has
 * one row per person per day, claimed before sending, so nothing goes out twice.
 * It only ever writes to the account's own devices, never to a contact.
 *
 * Requests (POST, JSON):
 *   { op: 'key' }             signed-in owner: the public key devices sign up with
 *   { op: 'test', endpoint }  signed-in owner: a test to one of their own devices
 *   { op: 'run', users: [] }  the schedule only, with the x-pingpath-cron secret
 *
 * Deployed by hand with verify_jwt off, because the schedule has no sign-in;
 * every caller is checked below. The signing key is made here on first use and
 * kept in Supabase Vault, read over this function's own database connection.
 * It never reaches the app, the repository or a log.
 *
 * Deploy index.ts and webpush.js together with a copy of
 * src/lib/birthdayAlert.ts, and again whenever any of the three changes.
 */
import { createClient } from "npm:@supabase/supabase-js@2.49.4";
import postgres from "npm:postgres@3.4.5";
import { alertClock, birthdayAlert, type AlertOccasion } from "./birthdayAlert.ts";
import { makeKeys, send } from "./webpush.js";

const SITE = "https://pingpath.mkcworkspace.com";
const ORIGINS = [SITE, "https://pingpath-two.vercel.app"];
/** How long a push service holds the alert for a phone that's off. */
const KEEP_FOR = 10 * 3600;

type Keys = { pub: string; jwk: JsonWebKey };
type Sub = { id: string; endpoint: string; p256dh: string; auth: string };

function serverKey(): string {
  try {
    const k = JSON.parse(Deno.env.get("SUPABASE_SECRET_KEYS") || "{}");
    const v = k.default || Object.values(k)[0];
    if (v) return String(v);
  } catch { /* use the older name */ }
  return Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") || "";
}
const db = createClient(Deno.env.get("SUPABASE_URL")!, serverKey(), { auth: { persistSession: false, autoRefreshToken: false } });

/** Vault, over a connection opened only when needed and closed again. */
async function vault<T>(work: (sql: postgres.Sql) => Promise<T>): Promise<T> {
  const sql = postgres(Deno.env.get("SUPABASE_DB_URL")!, { max: 1, prepare: false, connect_timeout: 10 });
  try { return await work(sql); } finally { await sql.end({ timeout: 2 }); }
}
const readSecret = async (sql: postgres.Sql | postgres.TransactionSql, name: string): Promise<string | null> =>
  (await sql`select decrypted_secret from vault.decrypted_secrets where name = ${name}`)[0]?.decrypted_secret ?? null;

let cached: Keys | null = null;
/** The signing key, made once. If two calls race, the first one saved wins. */
async function keys(): Promise<Keys> {
  if (cached) return cached;
  const fresh = await makeKeys();
  const text = await vault((sql) => sql.begin(async (tx) => {
    await tx`select pg_advisory_xact_lock(hashtext('pingpath_push_vapid'))`;
    const have = await readSecret(tx, "pingpath_push_vapid");
    if (have) return have;
    await tx`select vault.create_secret(${JSON.stringify(fresh)}, 'pingpath_push_vapid', 'PingPath: signs push messages')`;
    return JSON.stringify(fresh);
  }));
  return (cached = JSON.parse(text as string) as Keys);
}

/** Compare two strings without leaking where they differ. */
function same(a: string, b: string) {
  if (!a || !b || a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return d === 0;
}

/** Send to a list of devices; forget the ones the push service says are gone. */
async function deliver(subs: Sub[], msg: { title: string; body: string; url: string; tag: string }) {
  const k = await keys();
  const codes = await Promise.all(subs.map(async (s) => {
    const code: number = await send(s, msg, k, SITE, KEEP_FOR);
    if (code >= 200 && code < 300) await db.from("pingpath_push_subs").update({ last_ok: new Date().toISOString() }).eq("id", s.id);
    else if (code === 404 || code === 410) await db.from("pingpath_push_subs").delete().eq("id", s.id);
    return code;
  }));
  return { ok: codes.filter((c) => c >= 200 && c < 300).length, codes };
}

async function birthdays(user: string): Promise<AlertOccasion[]> {
  const all: AlertOccasion[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db
      .from("pingpath_occasions")
      .select("kind, source, contact_id, label, month, day, year, dismissed, last_wished_year, contact:pingpath_contacts(full_name, status)")
      .eq("user_id", user).eq("kind", "birthday").order("id").range(from, from + 999);
    if (error) throw error;
    all.push(...(data as unknown as AlertOccasion[]));
    if (data.length < 1000) return all;
  }
}

async function runUser(user: string) {
  const { data: subs, error } = await db.from("pingpath_push_subs").select("id, endpoint, p256dh, auth").eq("user_id", user);
  if (error) throw error;
  if (!subs.length) return { sent: 0 };
  const { day } = alertClock();
  const date = `${day.y}-${String(day.m).padStart(2, "0")}-${String(day.d).padStart(2, "0")}`;
  const alert = birthdayAlert(await birthdays(user), day);
  const claim = await db.from("pingpath_push_log").insert({ user_id: user, day: date, names: alert?.names ?? 0 }).select("id").maybeSingle();
  if (claim.error || !claim.data) return { sent: 0, note: "already handled" };
  if (!alert) {
    await db.from("pingpath_push_log").update({ sent: 0, note: "nobody today" }).eq("id", claim.data.id);
    return { sent: 0 };
  }
  const r = await deliver(subs, { title: alert.title, body: alert.body, url: "/home", tag: "pingpath-birthdays" }).catch(() => ({ ok: 0, codes: [0] }));
  // Nothing got through but it might in ten minutes: give the day back so the schedule tries again.
  if (!r.ok && r.codes.some((c) => c === 0 || c === 429 || c >= 500)) {
    await db.from("pingpath_push_log").delete().eq("id", claim.data.id);
    return { sent: 0, note: "will retry" };
  }
  await db.from("pingpath_push_log").update({ sent: r.ok, note: "codes " + r.codes.join(",") }).eq("id", claim.data.id);
  return { sent: r.ok };
}

Deno.serve(async (req: Request) => {
  const origin = req.headers.get("origin") || "";
  const cors = {
    "Access-Control-Allow-Origin": ORIGINS.includes(origin) ? origin : SITE,
    "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
    "Access-Control-Allow-Methods": "POST, OPTIONS",
    Vary: "Origin",
  };
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json({ error: "Use POST" }, 405);
  try {
    const input = await req.json().catch(() => ({}));
    if (input?.op === "run") {
      const given = req.headers.get("x-pingpath-cron") || "";
      if (!given || !same(given, (await vault((sql) => readSecret(sql, "pingpath_push_cron"))) || "")) return json({ error: "Not allowed" }, 401);
      const res = [];
      for (const u of (Array.isArray(input.users) ? input.users : []).slice(0, 50)) res.push(await runUser(String(u)));
      return json({ ran: res.length, res });
    }
    const token = (req.headers.get("authorization") || "").replace(/^Bearer /, "");
    const { data } = token ? await db.auth.getUser(token) : { data: null };
    if (!data?.user) return json({ error: "Sign in first" }, 401);
    if (input?.op === "key") return json({ key: (await keys()).pub });
    if (input?.op === "test") {
      const { data: subs } = await db.from("pingpath_push_subs").select("id, endpoint, p256dh, auth").eq("user_id", data.user.id).eq("endpoint", String(input.endpoint || ""));
      if (!subs?.length) return json({ error: "This device isn’t signed up any more. Turn alerts off and on again." }, 404);
      const r = await deliver(subs, { title: "Birthday alerts are on", body: "This is where PingPath will tell you.", url: "/settings/alerts", tag: "pingpath-test" });
      return r.ok ? json({ ok: true }) : json({ error: "The push service turned it down. Turn alerts off and on again." }, 502);
    }
    return json({ error: "Unknown request" }, 400);
  } catch (e) {
    console.error("pingpath-push", (e as Error)?.message || "failed");
    return json({ error: "Something went wrong on the server. Try again in a minute." }, 500);
  }
});
