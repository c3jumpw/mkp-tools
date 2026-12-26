/**
 * =========================================================================
 * store.js — sign-in, loading and saving through Supabase
 * =========================================================================
 * PURPOSE
 *   Owns the Supabase client and the in-memory state every screen reads.
 *   Screens change state first (so taps feel instant), then call a save
 *   function here; a failed save shows an error and reloads from the server.
 *
 * DATA FLOW
 *   sign in -> loadAll() reads every mission_* table for this account
 *   -> state S -> screens render -> actions mutate S -> save*() writes
 *   -> on app focus, loadAll() again to pick up changes from other devices.
 *   A copy of S is cached in localStorage per account so the app opens
 *   instantly at 6 a.m. before the network answers.
 *
 * DEPENDENCIES
 *   window.supabase from vendor/supabase-2.119.2.js (UMD build).
 *   Tables and row-level security: see README "Database".
 *
 * EDGE CASES
 *   - Writes are last-writer-wins per row. One owner on two devices rarely
 *     collides; reloading on focus keeps devices close.
 *   - TODO: no offline write queue yet. A save while offline fails with a
 *     message and the screen reloads from the server, so nothing is lost
 *     silently. Add a queue if offline use becomes common.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version.
 *   v2  2026-12-25  Loads and saves goals, weeks, notes, recovery blocks and
 *                   check-in answers.
 *   v3  2026-12-25  Phones signed up for notifications; server function calls.
 *   v4  2026-12-25  Reads every note, past the server's 1,000-row limit.
 * =========================================================================
 */
import { SUPABASE_URL, SUPABASE_KEY } from './config.js';

/** Supabase client; created in initClient() so tests can inject a fake. */
export let sb = null;
/** Signed-in user ({id, email}) or null. */
export let user = null;
/** App state. Shape documented in logic.js. */
export const S = emptyState();
/** Called when a save fails: (message) => void. Set by app.js. */
export let onError = () => {};
export function setErrorHandler(fn) { onError = fn; }

/** A blank state for a fresh account. */
function emptyState() {
  return { profile: { wave: 1, settings: {}, plan: {} }, routine: [], days: {}, quests: [], bills: [], debts: [], payments: [], purchases: [], metrics: [], coach: [], goals: [], weeks: {}, notes: [], subs: [] };
}

/**
 * Create the Supabase client. `client` lets tests pass a fake.
 * @returns {object} the client
 */
export function initClient(client) {
  sb = client || window.supabase.createClient(SUPABASE_URL, SUPABASE_KEY, {
    auth: { persistSession: true, autoRefreshToken: true, storageKey: 'mission-auth' }
  });
  return sb;
}

/** Current session's user, or null. */
export async function currentUser() {
  const { data } = await sb.auth.getSession();
  user = data && data.session ? data.session.user : null;
  return user;
}

/**
 * Sign in with the same email and password as the other mkp-tools apps.
 * @returns {Promise<string|null>} an error message, or null on success
 */
export async function signIn(email, password) {
  const { data, error } = await sb.auth.signInWithPassword({ email, password });
  if (error) return error.message === 'Invalid login credentials' ? 'That email and password don’t match. Use the same ones as PingPath and Circuit Book.' : error.message;
  user = data.user; return null;
}

/** Sign out and forget this device's cached copy. */
export async function signOut() {
  try { localStorage.removeItem(cacheKey()); } catch (e) { /* storage may be blocked */ }
  await sb.auth.signOut(); user = null; Object.assign(S, emptyState());
}

/** localStorage key for this account's cached state. */
const cacheKey = () => 'mission:v1:cache:' + (user ? user.id : 'none');

/** Load the cached copy (if any) into S. @returns {boolean} whether a cache was found */
export function loadCache() {
  try { const raw = localStorage.getItem(cacheKey()); if (!raw) return false; Object.assign(S, emptyState(), JSON.parse(raw)); return true; } catch (e) { return false; }
}
/** Save S to the cache, with only the newest notes so it stays small. Failures are ignored (private mode, full storage). */
function saveCache() { try { localStorage.setItem(cacheKey(), JSON.stringify({ ...S, notes: S.notes.slice(0, 200) })); } catch (e) { /* ignore */ } }

/** Throw a Supabase error so callers can catch one shape. */
function check({ data, error }) { if (error) throw error; return data; }

/**
 * Every note, newest first. The server gives at most 1,000 rows at a time, so
 * ask again until a short page comes back.
 * TODO: this re-reads all notes on each refresh. Fine for a few thousand;
 * after that, skip the text of originals already in memory, since it can't change.
 */
async function allNotes() {
  const out = [], size = 1000;
  for (let i = 0; ; i += size) {
    const rows = check(await sb.from('mission_notes').select('*').order('created_at', { ascending: false }).order('id').range(i, i + size - 1));
    out.push(...rows); if (rows.length < size) return out;
  }
}

/**
 * Read everything for this account. Day records go back 120 days.
 * @returns {Promise<void>} rejects on network or permission errors
 */
export async function loadAll() {
  const since = new Date(); since.setDate(since.getDate() - 120);
  const sinceStr = since.toISOString().slice(0, 10);
  const q = (t) => sb.from(t).select('*');
  const [profile, routine, days, quests, bills, debts, payments, purchases, metrics, coach, goals, weeks, notes, subs] = await Promise.all([
    q('mission_profile').maybeSingle(),
    q('mission_routine').order('sort'),
    q('mission_days').gte('day', sinceStr),
    q('mission_quests').order('sort'),
    q('mission_bills').order('created_at'),
    q('mission_debts').order('sort'),
    q('mission_debt_payments').order('paid_on'),
    q('mission_purchases').order('created_at'),
    q('mission_metrics').order('measured_on'),
    sb.from('mission_coach_log').select('*').order('created_at', { ascending: false }).limit(30),
    q('mission_goals').order('sort'),
    q('mission_weeks').order('week'),
    allNotes(),
    sb.from('mission_push_subs').select('id,endpoint,device,created_at,removed')
  ]);
  const p = check(profile);
  S.profile = p ? { wave: p.wave, settings: p.settings || {}, plan: p.plan || {} } : { wave: 1, settings: {}, plan: {} };
  S.hasProfile = !!p;
  S.routine = check(routine).map((r) => ({ ...r, at: r.at ? String(r.at).slice(0, 5) : '' }));
  S.days = {}; for (const d of check(days)) S.days[d.day] = { done: d.done || {}, top4: d.top4 || [], note: d.note || '', blocks: d.blocks || [], checkin: d.checkin || {} };
  S.goals = check(goals);
  S.weeks = {}; for (const w of check(weeks)) S.weeks[w.week] = { priorities: w.priorities || [], review: w.review || {} };
  S.notes = notes;
  S.subs = check(subs);
  S.quests = check(quests);
  S.bills = check(bills).map(num('amount'));
  S.debts = check(debts).map(num('owed'));
  S.payments = check(payments).map(num('amount'));
  S.purchases = check(purchases).map(num('est'));
  S.metrics = check(metrics).map(num('value'));
  S.coach = check(coach);
  saveCache();
}

/** Map helper: make a numeric column a JS number (or null). */
const num = (k) => (r) => ({ ...r, [k]: r[k] == null ? null : Number(r[k]) });

/* ---------------- saving ---------------- */

/** Pending timers for day saves, keyed by date. */
const dayTimers = {};

/**
 * Save one day's record after a short pause, so rapid taps become one write.
 * @param {string} date 'YYYY-MM-DD'
 * @param {number} wait ms to wait (notes use a longer pause)
 */
export function saveDay(date, wait = 400) {
  clearTimeout(dayTimers[date]);
  dayTimers[date] = setTimeout(() => {
    const r = S.days[date] || { done: {}, top4: [], note: '' };
    run(sb.from('mission_days').upsert({ user_id: user.id, day: date, done: r.done, top4: r.top4, note: r.note, blocks: r.blocks || [], checkin: r.checkin || {} }, { onConflict: 'user_id,day' }));
  }, wait);
}

/** Insert a row (the id is made on the device so the screen can use it at once). */
export function insertRow(table, row) { return run(sb.from(table).insert({ ...row, user_id: user.id })); }

/** Update fields of one row by id. */
export function updateRow(table, id, patch) { return run(sb.from(table).update(patch).eq('id', id)); }

/** Delete one row by id. */
export function deleteRow(table, id) { return run(sb.from(table).delete().eq('id', id)); }

/** Save one week's priorities and review (created if missing). */
export function saveWeek(week) {
  const w = S.weeks[week] || { priorities: [], review: {} };
  return run(sb.from('mission_weeks').upsert({ user_id: user.id, week, priorities: w.priorities, review: w.review }, { onConflict: 'user_id,week' }));
}

/** Update the profile row (created if missing). */
export function saveProfile() {
  return run(sb.from('mission_profile').upsert({ user_id: user.id, wave: S.profile.wave, settings: S.profile.settings, plan: S.profile.plan }, { onConflict: 'user_id' }));
}

/**
 * Run a write. On failure: tell the person and reload from the server so the
 * screen never shows something that wasn't saved.
 */
async function run(builder) {
  try { check(await builder); saveCache(); return true; }
  catch (e) {
    const msg = 'Couldn’t save that. ' + (navigator.onLine === false ? 'You’re offline.' : 'Check your connection and try again.');
    try { await loadAll(); } catch (e2) { /* keep what we have */ }
    onError(msg); // app.js shows the message and re-renders from the reloaded state
    return false;
  }
}

/** Remember this phone's push address. @returns {Promise<boolean>} whether it was saved */
export async function saveSub(row) {
  const { data, error } = await sb.from('mission_push_subs').upsert({ user_id: user.id, removed: false, ...row }, { onConflict: 'user_id,endpoint' }).select('id,endpoint,device,created_at,removed');
  if (error) return false;
  S.subs = [...S.subs.filter((s) => s.endpoint !== row.endpoint), ...(data || [])]; saveCache(); return true;
}
/** Forget a phone's push address. */
export async function dropSub(endpoint) { S.subs = S.subs.filter((s) => s.endpoint !== endpoint); saveCache(); await sb.from('mission_push_subs').delete().eq('endpoint', endpoint); }

/** Call a server function as the signed-in owner. @returns {Promise<object>} its answer, or {error} */
export async function invoke(name, body) {
  try {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (!error) return data || {};
    try { return await error.context.json(); } catch (e) { return { error: '' }; }
  } catch (e) { return { error: '' }; }
}

/** Write the cache now (after local-only changes such as a tab switch). */
export const persistLocal = saveCache;
