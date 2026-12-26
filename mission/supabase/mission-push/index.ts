/**
 * =========================================================================
 * mission-push — Supabase Edge Function that sends Mission Control's alerts
 * =========================================================================
 * PURPOSE
 *   Sends phone notifications the owner turned on in Alerts.
 *
 * DATA FLOW
 *   pg_cron (every 5 minutes) -> public.mission_push_tick() finds accounts
 *   with a nudge due in their own time zone -> calls this function with
 *   op 'run' -> nudges.js decides what to say, or to stay quiet -> each
 *   phone gets the message. mission_push_log keeps one row per nudge per
 *   day, claimed before sending, so nothing goes out twice.
 *
 * REQUESTS (POST, JSON)
 *   { op:'key' }             signed-in owner: this app's public key
 *   { op:'test', endpoint }  signed-in owner: a test to one of their phones
 *   { op:'run', users:[] }   the schedule only, with the x-mission-cron secret
 *
 * SECURITY
 *   Deployed with verify_jwt off because the schedule has no sign-in, so it
 *   checks every caller itself. The signing key is made here on first use
 *   and kept in Supabase Vault; it never reaches the app, the repo or a log.
 *
 * FILES
 *   index.ts, webpush.js, and nudges.js, which is mission/js/nudges.js
 *   bundled with the rule files it imports (coach, goallogic, logic,
 *   notelogic, config). Rebuild and redeploy when any of them changes:
 *     npx esbuild js/nudges.js --bundle --format=esm --charset=utf8 \
 *       --outfile=<folder to deploy>/nudges.js
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  Loads the last week of notes, so the morning alert can say
 *                   a question is waiting.
 * =========================================================================
 */
import { createClient } from 'npm:@supabase/supabase-js@2.49.4';
import { NUDGES, prefs, message } from './nudges.js';
import { makeKeys, send } from './webpush.js';

const SITE = 'https://mission.mkcworkspace.com';
/** How long after its time a nudge may still go out. Matches mission_push_tick(). */
const WINDOW_MIN = 20;

/** The server key: the new secret key when present, else the older one. */
function serverKey(): string {
  try { const k = JSON.parse(Deno.env.get('SUPABASE_SECRET_KEYS') || '{}'); const v = k.default || Object.values(k)[0]; if (v) return String(v); } catch { /* use the older name */ }
  return Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') || '';
}
const db = createClient(Deno.env.get('SUPABASE_URL')!, serverKey(), { auth: { persistSession: false, autoRefreshToken: false } });

const cors = (req: Request) => ({ 'Access-Control-Allow-Origin': /^http:\/\/localhost(:\d+)?$/.test(req.headers.get('origin') || '') ? req.headers.get('origin')! : SITE, 'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type', 'Access-Control-Allow-Methods': 'POST, OPTIONS', Vary: 'Origin' });

/** Vault contents: { vapid: {pub, jwk} | null, cron: string | null }. */
async function secrets() {
  const { data, error } = await db.rpc('mission_push_secrets');
  if (error) throw error;
  return data as { vapid: { pub: string; jwk: JsonWebKey } | null; cron: string | null };
}
/** This app's signing key, made once. The database keeps the first one saved. */
async function keys() {
  const s = await secrets();
  if (s.vapid) return s.vapid;
  const { data, error } = await db.rpc('mission_push_save_key', { p_key: await makeKeys() });
  if (error) throw error;
  return data as { pub: string; jwk: JsonWebKey };
}
/** Compare two strings without leaking where they differ. */
function same(a: string, b: string) { if (!a || !b || a.length !== b.length) return false; let d = 0; for (let i = 0; i < a.length; i++) d |= a.charCodeAt(i) ^ b.charCodeAt(i); return d === 0; }

/** The owner's wall-clock time as a Date whose getters read correctly here (this runtime is in UTC). */
function wall(tz: string): Date {
  const get = (z: string) => Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: z, hourCycle: 'h23', year: 'numeric', month: 'numeric', day: 'numeric', hour: 'numeric', minute: 'numeric' }).formatToParts(new Date()).map((p) => [p.type, Number(p.value)]));
  let p; try { p = get(tz || 'America/New_York'); } catch { p = get('America/New_York'); }
  return new Date(p.year, p.month - 1, p.day, p.hour, p.minute);
}

/** Load the parts of an account the messages are written from. */
async function load(user: string) {
  const since = new Date(Date.now() - 70 * 864e5).toISOString().slice(0, 10);
  const q = (t: string, cols = '*') => db.from(t).select(cols).eq('user_id', user);
  const week = new Date(Date.now() - 9 * 864e5).toISOString();
  // Notes and Claude's check-ins only decide whether there's a question to announce. Their text never goes in a message.
  const [p, routine, days, goals, bills, notes, coach] = await Promise.all([q('mission_profile').maybeSingle(), q('mission_routine'), q('mission_days').gte('day', since), q('mission_goals'), q('mission_bills'), q('mission_notes', 'id,body,state,goal_id,noted_on,created_at').gte('noted_on', week.slice(0, 10)).neq('state', 'archived'), q('mission_coach_log', 'kind,body,created_at').gte('created_at', week)]);
  for (const r of [p, routine, days, goals, bills, notes, coach]) if (r.error) throw r.error;
  const map: Record<string, unknown> = {};
  for (const d of (days.data || []) as any[]) map[d.day] = { done: d.done || {}, top4: d.top4 || [], checkin: d.checkin || {} };
  const prof = p.data as any;
  return { profile: { wave: prof?.wave || 1, settings: prof?.settings || {}, plan: prof?.plan || {} }, routine: (routine.data || []).map((r: any) => ({ ...r, at: String(r.at || '').slice(0, 5) })), days: map, goals: goals.data || [], bills: (bills.data || []).map((b: any) => ({ ...b, amount: b.amount == null ? null : Number(b.amount) })), weeks: {}, quests: [], payments: [], notes: notes.data || [], metrics: [], debts: [], purchases: [], coach: coach.data || [] };
}

/** Send to a list of phones; forget ones that are gone. @returns how many were accepted */
async function deliver(subs: any[], msg: object) {
  const k = await keys(); let ok = 0; const codes: number[] = [];
  for (const s of subs) {
    const code = await send(s, msg, k, SITE); codes.push(code);
    if (code >= 200 && code < 300) { ok++; await db.from('mission_push_subs').update({ last_ok: new Date().toISOString() }).eq('id', s.id); }
    else if (code === 404 || code === 410) await db.from('mission_push_subs').delete().eq('id', s.id);
  }
  return { ok, codes };
}

/** Everything due right now for one account. */
async function runUser(user: string) {
  const { data: subs } = await db.from('mission_push_subs').select('*').eq('user_id', user).eq('removed', false);
  if (!subs?.length) return [];
  const st = await load(user), p = prefs(st.profile.settings), now = wall(p.tz), mins = now.getHours() * 60 + now.getMinutes();
  const day = now.getFullYear() + '-' + String(now.getMonth() + 1).padStart(2, '0') + '-' + String(now.getDate()).padStart(2, '0'), out = [];
  for (const x of NUDGES) {
    const n = p.n[x.k], late = mins - (Number(n.at.slice(0, 2)) * 60 + Number(n.at.slice(3)));
    if (!n.on || late < 0 || late >= WINDOW_MIN) continue;
    const claim = await db.from('mission_push_log').insert({ user_id: user, kind: x.k, day }).select('id').maybeSingle();
    if (claim.error || !claim.data) continue; // someone already has this one
    const m = message(st as any, x.k, now, p.show);
    const r = m ? await deliver(subs, { ...m, tag: x.k }) : { ok: 0, codes: [] };
    await db.from('mission_push_log').update({ sent: r.ok, note: m ? 'codes ' + r.codes.join(',') : 'nothing to say' }).eq('id', claim.data.id);
    out.push({ kind: x.k, sent: r.ok });
  }
  return out;
}

Deno.serve(async (req: Request) => {
  const json = (b: unknown, status = 200) => new Response(JSON.stringify(b), { status, headers: { ...cors(req), 'Content-Type': 'application/json' } });
  if (req.method === 'OPTIONS') return new Response('ok', { headers: cors(req) });
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405);
  try {
    const input = await req.json().catch(() => ({}));
    if (input.op === 'run') {
      if (!same(req.headers.get('x-mission-cron') || '', (await secrets()).cron || '')) return json({ error: 'Not allowed' }, 401);
      const res = [];
      for (const u of (Array.isArray(input.users) ? input.users : []).slice(0, 50)) res.push(await runUser(String(u)));
      return json({ ran: res.length, res });
    }
    const token = (req.headers.get('authorization') || '').replace(/^Bearer /, '');
    const { data } = await db.auth.getUser(token);
    if (!data?.user) return json({ error: 'Sign in first' }, 401);
    if (input.op === 'key') return json({ key: (await keys()).pub });
    if (input.op === 'test') {
      const { data: subs } = await db.from('mission_push_subs').select('*').eq('user_id', data.user.id).eq('endpoint', String(input.endpoint || ''));
      if (!subs?.length) return json({ error: 'This phone isn\u2019t signed up. Turn notifications off and on again.' }, 404);
      const r = await deliver(subs, { title: 'Coach here. I can reach you.', body: 'See you at the next check-in.', url: '#today', tag: 'test' });
      return r.ok ? json({ ok: true }) : json({ error: 'The phone\u2019s push service turned it down (' + r.codes.join(',') + '). Turn notifications off and on again.' }, 502);
    }
    return json({ error: 'Unknown request' }, 400);
  } catch (e) {
    console.error('mission-push', (e as Error)?.message || e);
    return json({ error: 'Something went wrong on the server. Try again in a minute.' }, 500);
  }
});
