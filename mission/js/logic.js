/**
 * =========================================================================
 * logic.js — pure rules: dates, scoring, streaks, waves, money math
 * =========================================================================
 * PURPOSE
 *   Every number Mission Control shows is worked out here from saved data,
 *   with no side effects, so the rules can be tested in Node and the same
 *   numbers come out on every device.
 *
 * DATA IT READS (the app's state object, built by store.js)
 *   profile  { wave, settings, plan }
 *   routine  [{ id, label, at, stat, xp, days[], info, wave, floor }]
 *   days     { 'YYYY-MM-DD': { done:{routineId:'full'|'floor'}, top4:[{done,s}], note } }
 *   quests   [{ stat, steps:[{d}], done }]
 *   bills, debts, payments, purchases, metrics — see store.js
 *
 * KEY RULES
 *   - A habit is "active" on a date when it is scheduled that weekday, is
 *     not an info row, and its wave is at or below the account's wave.
 *   - A day is "held" when every active habit was done or hit its floor.
 *     Habits with no floor need the full version.
 *   - The streak counts held days back from today (today counts once held;
 *     an unfinished today does not break it).
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version.
 *   v2  2026-12-25  XP also comes from goal actions, milestones, reached
 *                   goals and reading the manifesto.
 * =========================================================================
 */
import { XP, LEVEL_DIV, RANKS, WAVE_NEED, WAVE_WINDOW, STATS } from './config.js';

/* ---------------- dates (local time, YYYY-MM-DD strings) ---------------- */

/** Two-digit pad. */
export const pad = (n) => String(n).padStart(2, '0');

/** Date -> 'YYYY-MM-DD' in local time. */
export const ymd = (d) => d.getFullYear() + '-' + pad(d.getMonth() + 1) + '-' + pad(d.getDate());

/** 'YYYY-MM-DD' -> local midnight Date. */
export const parseYmd = (s) => { const p = s.split('-').map(Number); return new Date(p[0], p[1] - 1, p[2]); };

/** Add n days to a 'YYYY-MM-DD' string. */
export const addDays = (s, n) => { const d = parseYmd(s); d.setDate(d.getDate() + n); return ymd(d); };

/** Whole days from b to a (a - b), both Dates at local midnight. */
export const dayDiff = (a, b) => Math.round((a - b) / 864e5);

/** Today as 'YYYY-MM-DD'. `now` is injectable for tests. */
export const todayStr = (now = new Date()) => ymd(now);

/* ---------------- levels ---------------- */

/** Level for an XP total on a curve. */
export const levelFor = (xp, div) => 1 + Math.floor(Math.sqrt(Math.max(0, xp) / div));

/** XP needed to reach a level on a curve. */
export const xpForLevel = (L, div) => div * (L - 1) * (L - 1);

/** Rank name for an overall level. */
export function rankFor(L) { let r = RANKS[0][1]; for (const [min, name] of RANKS) if (L >= min) r = name; return r; }

/* ---------------- habits and days ---------------- */

/**
 * Habits that count on a date.
 * @param {object} st app state
 * @param {string} date 'YYYY-MM-DD'
 * @returns {object[]} routine rows, sorted by time (untimed last)
 */
export function activeHabits(st, date) {
  const wd = parseYmd(date).getDay();
  const wave = (st.profile && st.profile.wave) || 1;
  return st.routine
    .filter((h) => !h.info && (h.days || []).includes(wd) && (h.wave || 1) <= wave)
    .sort(byTime);
}

/** All routine rows scheduled on a date, including info rows and locked waves. */
export function scheduled(st, date) {
  const wd = parseYmd(date).getDay();
  return st.routine.filter((h) => (h.days || []).includes(wd)).sort(byTime);
}

/** Sort by time 'HH:MM', untimed last, then by sort order. */
function byTime(a, b) { return (a.at || '99:99').localeCompare(b.at || '99:99') || (a.sort || 0) - (b.sort || 0); }

/**
 * Credit for one day.
 * @returns {{earned:number, possible:number, hit:number, total:number, held:boolean, pct:number}}
 *   hit/total = active habits done or at floor; held needs total > 0 and hit === total.
 */
export function dayCredit(st, date) {
  const rec = st.days[date] || { done: {}, top4: [] };
  const habits = activeHabits(st, date);
  let earned = 0, possible = 0, hit = 0;
  for (const h of habits) {
    possible += h.xp || 0;
    const v = rec.done && rec.done[h.id];
    if (v === 'full') { earned += h.xp || 0; hit++; }
    else if (v === 'floor') { earned += Math.round((h.xp || 0) * XP.floorShare); hit++; }
  }
  possible += 4 * XP.top4;
  for (const p of rec.top4 || []) if (p.done) earned += XP.top4;
  const total = habits.length;
  return { earned, possible, hit, total, held: total > 0 && hit === total, pct: possible ? Math.min(1, earned / possible) : 0 };
}

/** Earliest date with any record (or today). */
function firstDate(st, today) { const ks = Object.keys(st.days).sort(); return ks.length ? ks[0] : today; }

/**
 * Current streak of held days.
 * Today counts if already held; if not, counting starts from yesterday.
 */
export function streak(st, today = todayStr()) {
  const first = firstDate(st, today);
  let d = dayCredit(st, today).held ? today : addDays(today, -1), n = 0;
  while (d >= first && n < 1000) { if (dayCredit(st, d).held) { n++; d = addDays(d, -1); } else break; }
  return n;
}

/** Held days among the last `n` days ending today (today counted only once held). */
export function heldInLast(st, today = todayStr(), n = WAVE_WINDOW) {
  let c = 0;
  for (let i = 0; i < n; i++) { const d = addDays(today, -i); if (dayCredit(st, d).held) c++; }
  return c;
}

/** True when yesterday was not held and it had active habits: the "never miss twice" warning. */
export function missedYesterday(st, today = todayStr()) {
  const y = addDays(today, -1);
  const c = dayCredit(st, y);
  const first = firstDate(st, today);
  return y >= first && c.total > 0 && !c.held;
}

/**
 * Wave status: can the next wave start?
 * @returns {{wave:number, next:object|null, held:number, need:number, dateOk:boolean, ready:boolean}}
 */
export function waveStatus(st, today = todayStr()) {
  const wave = (st.profile && st.profile.wave) || 1;
  const waves = (st.profile && st.profile.plan && st.profile.plan.waves) || [];
  const next = waves.find((w) => w.n === wave + 1) || null;
  const held = heldInLast(st, today);
  const dateOk = !next || !next.start || today >= next.start;
  return { wave, next, held, need: WAVE_NEED, dateOk, ready: !!next && dateOk && held >= WAVE_NEED };
}

/* ---------------- XP ---------------- */

/** XP per stat from habits, Top 4, quest steps and finished quests. */
export function statXp(st) {
  const x = {}; STATS.forEach((s) => { x[s.k] = 0; });
  const byId = {}; st.routine.forEach((h) => { byId[h.id] = h; });
  for (const date of Object.keys(st.days)) {
    const rec = st.days[date];
    for (const id of Object.keys(rec.done || {})) {
      const h = byId[id]; if (!h || h.info) continue;
      const v = rec.done[id];
      const gain = v === 'full' ? (h.xp || 0) : v === 'floor' ? Math.round((h.xp || 0) * XP.floorShare) : 0;
      x[h.stat] = (x[h.stat] || 0) + gain;
    }
    for (const p of rec.top4 || []) if (p.done) x[p.s || 'cns'] = (x[p.s || 'cns'] || 0) + XP.top4;
  }
  const goals = {}; (st.goals || []).forEach((g) => { goals[g.id] = g; });
  for (const date of Object.keys(st.days)) {
    for (const k of Object.keys(st.days[date].done || {})) {
      if (k.startsWith('g:')) { const g = goals[k.split(':')[1]]; if (g) x[g.stat] = (x[g.stat] || 0) + XP.action; }
      else if (k.startsWith('m:')) x.cns += XP.read;
    }
  }
  for (const g of st.goals || []) {
    x[g.stat] = (x[g.stat] || 0) + (g.milestones || []).filter((m) => m.d).length * XP.milestone + (g.status === 'done' ? XP.goal : 0);
  }
  for (const q of st.quests) {
    for (const s of q.steps || []) if (s.d) x[q.stat] = (x[q.stat] || 0) + XP.step;
    if (q.done) x[q.stat] = (x[q.stat] || 0) + XP.quest;
  }
  return x;
}

/** Overall and per-stat levels in one pass. */
export function snapshot(st) {
  const x = statXp(st);
  const total = Object.values(x).reduce((a, b) => a + b, 0);
  const sl = {}; STATS.forEach((s) => { sl[s.k] = levelFor(x[s.k] || 0, LEVEL_DIV.stat); });
  return { x, total, L: levelFor(total, LEVEL_DIV.overall), sl };
}

/* ---------------- money ---------------- */

/** Monthly equivalent of a bill (one-time bills count as 0). */
export function monthlyEq(b) {
  const a = b.amount == null ? null : Number(b.amount);
  if (a == null || isNaN(a)) return 0;
  return b.freq === 'm' ? a : b.freq === 'y' ? a / 12 : b.freq === 'w' ? a * 52 / 12 : 0;
}
/** Business share percent of a shared bill (defaults to 50). */
export const splitOf = (b) => (b.split == null ? 50 : b.split);
/** Business part of a bill's monthly cost. */
export const bizPart = (b) => b.bucket === 'b' ? monthlyEq(b) : b.bucket === 's' ? monthlyEq(b) * splitOf(b) / 100 : 0;
/** Personal part of a bill's monthly cost. */
export const perPart = (b) => b.bucket === 'p' ? monthlyEq(b) : b.bucket === 's' ? monthlyEq(b) * (100 - splitOf(b)) / 100 : 0;

/**
 * Next due date of a monthly or yearly bill.
 * @param {object} b bill row (due_day, due_month, freq, paid map)
 * @param {Date} now injectable for tests
 * @returns {null|{date:Date, days:number, paid:boolean, key:string}}
 *   key is the period ('YYYY-MM' or 'YYYY') that "Mark paid" records.
 *   Weekly and one-time bills, and bills without a due day, return null.
 */
export function nextDue(b, now = new Date()) {
  if (!b.due_day || b.freq === 'o' || b.freq === 'w') return null;
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const y = today.getFullYear(), m = today.getMonth(), paid = b.paid || {};
  const dim = (yy, mm) => new Date(yy, mm + 1, 0).getDate();
  const at = (yy, mm) => new Date(yy, mm, Math.min(b.due_day, dim(yy, mm)));
  if (b.freq === 'm') {
    const key = y + '-' + pad(m + 1);
    if (paid[key]) { const d1 = at(y, m + 1); return { date: d1, days: dayDiff(d1, today), paid: true, key }; }
    const d0 = at(y, m); return { date: d0, days: dayDiff(d0, today), paid: false, key };
  }
  if (b.freq === 'y' && b.due_month) {
    const mm = b.due_month - 1;
    const key = String(y);
    if (paid[key]) { const d1 = at(y + 1, mm); return { date: d1, days: dayDiff(d1, today), paid: true, key }; }
    let d0 = at(y, mm), dd = dayDiff(d0, today);
    if (dd < -45) { d0 = at(y + 1, mm); dd = dayDiff(d0, today); return { date: d0, days: dd, paid: false, key: String(y + 1) }; }
    return { date: d0, days: dd, paid: false, key };
  }
  return null;
}

/** Bills not yet paid that are due within `within` days, or overdue. Soonest first. */
export function dueSoon(st, within = 7, now = new Date()) {
  return st.bills.map((b) => ({ b, nd: nextDue(b, now) }))
    .filter((x) => x.nd && !x.nd.paid && x.nd.days <= within)
    .sort((a, c) => a.nd.days - c.nd.days);
}

/** Sum of payments logged against one debt. */
export const paidOn = (st, debtId) => st.payments.filter((p) => p.debt_id === debtId).reduce((a, p) => a + Number(p.amount || 0), 0);

/** Payments logged in a month 'YYYY-MM'. */
export const paidInMonth = (st, ym) => st.payments.filter((p) => String(p.paid_on).slice(0, 7) === ym).reduce((a, p) => a + Number(p.amount || 0), 0);

/** Days until a queued purchase leaves its cool-off. Negative or 0 means ready. */
export function coolLeft(p, coolDays, today = todayStr()) {
  return dayDiff(parseYmd(addDays(p.added_on || today, coolDays)), parseYmd(today));
}

/* ---------------- plan ---------------- */

/** Phase containing today, or null outside the plan. */
export function currentPhase(plan, today = todayStr()) {
  return ((plan && plan.phases) || []).find((p) => today >= p.start && today <= p.end) || null;
}

/** Day number of the plan (1-based) and its length, or null without dates. */
export function planDay(plan, today = todayStr()) {
  if (!plan || !plan.start || !plan.end) return null;
  const n = dayDiff(parseYmd(today), parseYmd(plan.start)) + 1;
  const len = dayDiff(parseYmd(plan.end), parseYmd(plan.start)) + 1;
  return { n, len };
}

/**
 * The one-line weekly report the owner sends to his accountability person.
 * Covers the 7 days ending today.
 */
export function weeklyLine(st, today = todayStr()) {
  let held = 0, top = 0, topAll = 0;
  for (let i = 0; i < 7; i++) {
    const d = addDays(today, -i), c = dayCredit(st, d);
    if (c.held) held++;
    const rec = st.days[d]; if (rec) { topAll += (rec.top4 || []).length; top += (rec.top4 || []).filter((p) => p.done).length; }
  }
  const start = addDays(today, -6);
  const quests = st.quests.filter((q) => q.done && q.done_at && q.done_at.slice(0, 10) >= start).length;
  const paid = st.payments.filter((p) => String(p.paid_on) >= start).reduce((a, p) => a + Number(p.amount || 0), 0);
  const fmt = (s) => parseYmd(s).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
  const parts = [
    'Week ' + fmt(start) + '–' + fmt(today) + ': held ' + held + ' of 7 days',
    'streak ' + streak(st, today),
    'Top 4 done ' + top + (topAll ? ' of ' + topAll : ''),
    quests + (quests === 1 ? ' quest' : ' quests') + ' finished'
  ];
  if (paid > 0) parts.push('$' + Math.round(paid).toLocaleString('en-US') + ' paid on debt');
  return parts.join(' · ') + '.';
}
