/**
 * =========================================================================
 * goallogic.js — pure rules for big goals, weeks, notes and World View
 * =========================================================================
 * PURPOSE
 *   Works out progress, status colors, the goal audit, upcoming items,
 *   where effort went and what changed. No side effects, so it can be
 *   tested in Node.
 *
 * KEY RULES
 *   - Progress: milestones (chunks count as part of one), a count toward a
 *     target, or days a chosen habit was done since the goal started.
 *   - Status color compares progress with time used. Within 5 points is
 *     green, 15 yellow, 30 orange, beyond that red. Past the deadline and
 *     unfinished is red. A late milestone is never green.
 *   - Checks for goal actions live in mission_days.done under
 *     'g:<goalId>:<actionId>', checklists under 'c:<listId>:<itemId>',
 *     and manifesto readings under 'm:am' and 'm:pm'.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 * =========================================================================
 */
import * as L from './logic.js';
import { HEALTH } from './config.js';

/** Goals with a status, in the owner's order. */
export const byStatus = (st, s) => st.goals.filter((g) => g.status === s).sort((a, b) => (a.sort || 0) - (b.sort || 0));

/** Share of one milestone that is done, 0 to 1. */
export function milestoneShare(m) {
  if (m.d) return 1;
  const c = m.chunks || [];
  return c.length ? c.filter((x) => x.d).length / c.length : 0;
}

/**
 * Progress of a goal.
 * @returns {{pct:number, text:string}} pct 0..1 and a short count to show
 */
export function progress(st, g) {
  if (g.mode === 'count' || g.mode === 'habit') {
    let now = Number(g.count_now) || 0;
    if (g.mode === 'habit') now = Object.keys(st.days).filter((d) => (!g.start_on || d >= g.start_on) && (st.days[d].done || {})[g.habit_id]).length;
    const target = Number(g.target) || 0;
    return { pct: g.status === 'done' ? 1 : target ? Math.min(1, now / target) : 0, text: now + ' of ' + (target || '?') + (g.unit ? ' ' + g.unit : '') };
  }
  const ms = g.milestones || [];
  const pct = ms.length ? ms.reduce((a, m) => a + milestoneShare(m), 0) / ms.length : 0;
  return { pct: g.status === 'done' ? 1 : pct, text: ms.filter((m) => m.d).length + ' of ' + ms.length + ' milestones' };
}

/** Whole days left until a goal's deadline, or null without one. */
export const daysLeft = (g, today = L.todayStr()) => (g.deadline ? L.dayDiff(L.parseYmd(g.deadline), L.parseYmd(today)) : null);

/** Unfinished milestones whose date has passed. */
export const late = (g, today = L.todayStr()) => (g.milestones || []).filter((m) => !m.d && m.due && m.due < today);

/**
 * Status color of a goal. The owner's own pick wins over the calculation.
 * @returns {string} 'green' | 'yellow' | 'orange' | 'red' | 'none' (no deadline)
 */
export function health(st, g, today = L.todayStr()) {
  if (g.status === 'done') return 'green';
  if (g.health && g.health !== 'auto') return g.health;
  if (!g.deadline) return 'none';
  const pct = progress(st, g).pct;
  if (pct >= 1) return 'green';
  if (today > g.deadline) return 'red';
  const start = g.start_on || String(g.created_at || today).slice(0, 10);
  const span = Math.max(1, L.dayDiff(L.parseYmd(g.deadline), L.parseYmd(start)));
  const used = Math.max(0, Math.min(1, L.dayDiff(L.parseYmd(today), L.parseYmd(start)) / span));
  const gap = used - pct;
  const k = gap <= 0.05 ? 'green' : gap <= 0.15 ? 'yellow' : gap <= 0.3 ? 'orange' : 'red';
  return k === 'green' && late(g, today).length ? 'yellow' : k;
}

/** Plain label for a status color. */
export const healthName = (k) => (HEALTH.find((h) => h.k === k) || { n: 'No deadline yet' }).n;

/** The next unfinished milestone: earliest date first, undated last. */
export function nextMilestone(g) {
  return (g.milestones || []).filter((m) => !m.d).sort((a, b) => (a.due || '9999').localeCompare(b.due || '9999'))[0] || null;
}

/** Monday of the week a date falls in. */
export function weekOf(date) { const wd = L.parseYmd(date).getDay(); return L.addDays(date, wd === 0 ? -6 : 1 - wd); }

/** The daily actions of every active goal, with their check keys. */
export function goalActions(st) {
  return byStatus(st, 'active').flatMap((g) => (g.daily || []).map((a) => ({ g, a, key: 'g:' + g.id + ':' + a.id })));
}

/** Dated milestones, upcoming goals and bills, soonest first. */
export function upcoming(st, days = 30, today = L.todayStr()) {
  const end = L.addDays(today, days), out = [];
  for (const g of byStatus(st, 'active')) {
    for (const m of g.milestones || []) if (!m.d && m.due && m.due <= end) out.push({ date: m.due, t: m.t, sub: g.statement, goal: g.id });
    if (g.deadline && g.deadline <= end) out.push({ date: g.deadline, t: 'Deadline', sub: g.statement, goal: g.id });
  }
  for (const x of L.dueSoon(st, 14, L.parseYmd(today))) out.push({ date: L.ymd(x.nd.date), t: x.b.name, sub: 'Bill', bill: x.b.id });
  return out.sort((a, b) => a.date.localeCompare(b.date));
}

/**
 * Audit one goal: is it simple, dated, and ready to act on?
 * "Simple" means 16 words or fewer and at most two words over 9 letters, a
 * plain stand-in for a 6th-grade reading level that works on one sentence.
 * @returns {{ok:boolean, t:string}[]}
 */
export function audit(g) {
  const words = String(g.statement || '').trim().split(/\s+/).filter(Boolean);
  const big = words.filter((w) => w.replace(/[^a-z]/gi, '').length > 9).length;
  const ob = g.obstacles || [];
  return [
    { ok: words.length > 2 && words.length <= 16 && big <= 2, t: 'Simple enough for a 6th grader' },
    { ok: !!g.deadline, t: 'Hard deadline' },
    { ok: !!(g.give_up || '').trim(), t: 'What you\u2019ll give up' },
    { ok: ob.length > 0 && ob.every((x) => (x.p || '').trim()), t: 'Every obstacle has a plan' },
    { ok: g.mode !== 'milestones' ? !!Number(g.target) : (g.milestones || []).length > 0, t: 'A way to measure it' },
    { ok: (g.daily || []).length > 0 || g.mode === 'habit', t: 'A small daily action' },
    { ok: !!(g.story || '').trim(), t: 'A story of it done' }
  ];
}

/**
 * Where effort went: checks per active goal over the last n days. This is
 * the 80/20 view: which goals get the work, beside how they are doing.
 */
export function effort(st, n = 14, today = L.todayStr()) {
  const from = L.addDays(today, -(n - 1));
  const rows = byStatus(st, 'active').map((g) => {
    let c = 0;
    for (const d of Object.keys(st.days)) {
      if (d < from || d > today) continue;
      const done = st.days[d].done || {};
      for (const k of Object.keys(done)) if (k.startsWith('g:' + g.id + ':') || (g.mode === 'habit' && k === g.habit_id)) c++;
      for (const p of st.days[d].top4 || []) if (p.done && p.g === g.id) c++;
    }
    return { g, c };
  });
  return rows.sort((a, b) => b.c - a.c);
}

/** What changed in the last n days, newest first. */
export function changes(st, n = 7, today = L.todayStr()) {
  const from = L.addDays(today, -(n - 1)), out = [];
  const local = (ts) => L.ymd(new Date(ts));
  for (const g of st.goals) {
    for (const m of g.milestones || []) if (m.d && m.d_on >= from) out.push({ date: m.d_on, t: 'Milestone: ' + m.t });
    if (g.status === 'done' && g.done_at && local(g.done_at) >= from) out.push({ date: local(g.done_at), t: 'Goal reached: ' + g.statement });
  }
  for (const q of st.quests) if (q.done && q.done_at && local(q.done_at) >= from) out.push({ date: local(q.done_at), t: 'Quest: ' + q.title });
  for (const p of st.payments) if (String(p.paid_on) >= from) out.push({ date: String(p.paid_on), t: 'Debt payment: $' + Math.round(p.amount).toLocaleString('en-US') });
  return out.sort((a, b) => b.date.localeCompare(a.date));
}

/** Days in the last n (ending today) with anything checked off or read. */
export function daysLogged(st, n = 7, today = L.todayStr()) {
  let c = 0;
  for (let i = 0; i < n; i++) { const r = st.days[L.addDays(today, -i)]; if (r && (Object.keys(r.done || {}).length || (r.top4 || []).some((p) => p.done))) c++; }
  return c;
}

/**
 * Filter goals or notes. Every empty or 'all' filter lets everything through.
 * @param {object} f {space, area, horizon, status, q}
 */
export function match(x, f) {
  const ok = (k) => !f[k] || f[k] === 'all' || x[k] === f[k];
  if (!ok('space') || !ok('area') || !ok('horizon') || !ok('status') || !ok('state')) return false;
  const q = (f.q || '').trim().toLowerCase();
  if (!q) return true;
  const hay = [x.statement, x.why, x.body, x.area, x.give_up, x.story, ...(x.milestones || []).map((m) => m.t), ...(x.obstacles || []).map((o) => o.o + ' ' + o.p)].join(' ').toLowerCase();
  return q.split(/\s+/).every((w) => hay.includes(w));
}
