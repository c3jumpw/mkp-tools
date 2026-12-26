/**
 * =========================================================================
 * coach.js — what the coach says and asks
 * =========================================================================
 * PURPOSE
 *   Pure rules behind the coach: reads the record, picks the line, and
 *   builds the morning and evening check-ins as a list of steps. Nothing
 *   here saves or draws, so it can be tested in Node.
 *
 * HOW IT WORKS
 *   The coach is rule-based. Every line comes from the owner's own record:
 *   days logged, goals, obstacles and the plans written for them. It is not
 *   a live AI; the 5:50 am and 9:20 pm check-ins with Claude are, and their
 *   notes show on the Coach screen.
 *
 * A STEP
 *   { id, mood, color, say, kind, ... } where kind is one of
 *   'choice' (opts), 'quote' (text + button), 'goal', 'rep', 'text',
 *   'list', 'score'. opts: [{v, t, sub, icon, color}].
 *
 * SAVED ON THE DAY (mission_days.checkin)
 *   am: { at, energy, commit:[keys], first:key, block:goalId:obstacleId }
 *   pm: { at, did, missed:[keys], why, win, next }
 *   notes: { noteId: 'still'|'changed'|'goal'|'step'|'leave' }  asked once
 *   ideas: { 'noteId:line': 'add'|'no' }                        offered once
 *
 * TONE
 *   Direct and short. A miss gets logged and answered with a next move,
 *   never an insult.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  I'm stuck; 28-day check-in history.
 *   v3  2026-12-25  Quotes the owner's notes: one thing per goal, one loose
 *                   note, and to-do lines for tomorrow.
 * =========================================================================
 */
import * as L from './logic.js';
import * as G from './goallogic.js';
import { AREA_LOOK, STAT_LOOK, WHYS, STUCK } from './config.js';
import * as N from './notelogic.js';

/** Short name for a goal: its own nickname, or the first words of it. */
export const nick = (g) => (g.short || '').trim() || String(g.statement || '').split(/\s+/).slice(0, 4).join(' ').replace(/[.,:]$/, '');
/** Icon and color for a goal, by life area. */
export const goalLook = (g) => AREA_LOOK[g.area] || AREA_LOOK.mind;
const days = (n) => n + (n === 1 ? ' day' : ' days');

/** A check-in counts once its last step is done; a half-finished one is offered again. */
const finished = (x) => (x && x.at ? x : null);

/** Whether anything was checked off or answered on a day. */
export const logged = (r) => !!r && (Object.keys(r.done || {}).length > 0 || (r.top4 || []).some((p) => p.done) || !!finished((r.checkin || {}).am) || !!finished((r.checkin || {}).pm));

/**
 * The facts the coach talks from.
 * Before 3 pm is the morning check-in, after that the evening one.
 * TODO: between midnight and bedtime a late evening report counts for the
 * new day. Safe for now: the owner's plan has lights out before midnight.
 */
export function facts(st, now = new Date()) {
  const t = L.ymd(now), rec = st.days[t] || {}, ci = rec.checkin || {};
  let gap = 0; while (gap < 60 && !logged(st.days[L.addDays(t, -(gap + 1))])) gap++;
  return { t, rec, kind: now.getHours() >= 15 ? 'pm' : 'am', am: finished(ci.am), pm: finished(ci.pm), gap, streak: L.streak(st, t), slipped: L.missedYesterday(st, t), sunday: now.getDay() === 0 };
}

/** Opening line for the morning or after time away. */
export function opener(f) {
  if (f.gap >= 60) return 'First day on the floor. Good. We start now.';
  if (f.gap >= 2) return days(f.gap) + ' off the board. That’s over. We start now.';
  if (f.slipped) return 'Yesterday slipped. We never miss twice.';
  if (f.streak >= 2) return days(f.streak) + ' in a row. Protect it.';
  return 'New day. Two minutes with me, then you move.';
}

/**
 * Everything the owner can do today, as reps.
 * @returns {{key, t, floor, icon, color, goal, done, at, type}[]}
 */
export function reps(st, t = L.todayStr()) {
  const rec = st.days[t] || {}, done = rec.done || {};
  const goalReps = G.goalActions(st).map(({ g, a, key }) => ({ key, t: a.t, floor: 'Did some of it', ...goalLook(g), goal: g, done: done[key], at: '', type: 'goal', deep: a.b === 'deep' }));
  const top = (rec.top4 || []).map((p) => { const g = st.goals.find((x) => x.id === p.g); return { key: 't:' + p.id, t: p.t, floor: '', ...(g ? goalLook(g) : STAT_LOOK[p.s] || STAT_LOOK.cns), goal: g || null, done: p.done, at: '', type: 'top', deep: p.f === 'deep' }; });
  const habits = L.activeHabits(st, t).map((h) => ({ key: h.id, t: h.label, floor: h.floor || '', ...(STAT_LOOK[h.stat] || STAT_LOOK.cns), goal: null, done: done[h.id], at: h.at || '', type: 'habit' }));
  return [...goalReps, ...top, ...habits];
}

/**
 * The one thing to do now: this morning's first move, then the other
 * commitments, then goal steps, Top 4, and habits by time.
 * @returns {object|null} a rep, or null when everything is done
 */
export function nextRep(st, t = L.todayStr()) {
  const rec = st.days[t] || {}, am = (rec.checkin || {}).am || {}, all = reps(st, t), open = all.filter((r) => !r.done);
  const pick = (k) => open.find((r) => r.key === k);
  const by = [am.first, ...(am.commit || [])].map(pick).find(Boolean);
  if (by) return by;
  // Reps come back as goal steps, then Top 4, then habits by time.
  return open[0] || null;
}

/** What the coach says about one goal, from its status and dates. */
export function goalLine(st, g, t = L.todayStr()) {
  const h = G.health(st, g, t), m = G.nextMilestone(g), left = G.daysLeft(g, t);
  const md = m && m.due ? L.dayDiff(L.parseYmd(m.due), L.parseYmd(t)) : null;
  if (md != null && md < 0) return '“' + m.t + '” is ' + days(-md) + ' late. Close it.';
  if (md != null && md <= 7) return '“' + m.t + '” is due ' + (md === 0 ? 'today' : md === 1 ? 'tomorrow' : 'in ' + days(md)) + '.';
  if (h === 'red') return 'You’re behind here. ' + (left >= 0 ? days(left) + ' left. ' : '') + 'Every step counts now.';
  if (h === 'orange') return 'This one’s at risk. One step today turns it around.';
  if (h === 'yellow') return 'Slipping a little. Fix it today.';
  return left == null ? 'Give this one a deadline.' : 'On track. ' + days(left) + ' left. Same again.';
}

/** The line in the bubble on the Coach screen. */
export function homeLine(st, f) {
  if (!f[f.kind]) {
    if (f.kind === 'am') return { mood: f.slipped || (f.gap >= 2 && f.gap < 60) ? 'stern' : 'ready', say: opener(f) };
    if (f.am) return { mood: 'ready', say: 'You told me what you’d do this morning. Now tell me what you did.' };
    const away = f.gap >= 2 && f.gap < 60;
    return { mood: away ? 'stern' : 'ready', say: away ? days(f.gap) + ' off the board. Report in tonight and that ends.' : 'Report time. Two minutes, straight answers.' };
  }
  if (f.kind === 'pm') return { mood: 'proud', say: 'Report’s in. Pack the bag, lights out. See you in the morning.' };
  const n = nextRep(st, f.t);
  return n ? { mood: 'shout', say: 'Your next rep is right below. Don’t think about it. Start it.' } : { mood: 'proud', say: 'Everything’s done. Rest is part of the work.' };
}

const ENERGY = { low: 'Then we hit the floors today. Small still counts.', mid: 'Enough to win with.', full: 'Then we go full on everything.' };

/** What's lined up: goal steps the owner said yes to, plus Top 4 items already set. */
const committed = (st, t, ans) => reps(st, t).filter((r) => (ans.commit || []).includes(r.key) || (r.type === 'top' && !r.done));

/** Main obstacles of the active goals that have a plan, at most 4. */
function blocks(st) {
  return G.byStatus(st, 'active').flatMap((g) => (g.obstacles || []).slice(0, 1).map((o) => ({ g, o }))).filter((x) => x.o.p).slice(0, 4);
}

/** "On Tuesday you wrote this", for a note. */
const wrote = (n, t) => { const w = N.dayWord(N.dayOf(n), t); return (/^(today|yesterday)$/.test(w) ? w[0].toUpperCase() + w.slice(1) : /^last/.test(w) ? 'L' + w.slice(1) : 'On ' + w) + ' you wrote this.'; };
/** The note a check-in picked when it opened, if it's still there. */
const picked = (st, id) => (id && (st.notes || []).find((n) => n.id === id)) || null;

/** The morning check-in. Later steps depend on earlier answers. */
function amSteps(st, f, ans) {
  const out = [], goals = G.byStatus(st, 'active'), creed = (st.profile.settings || {}).creed;
  out.push({ id: 'energy', mood: f.slipped || f.gap >= 2 ? 'stern' : 'ready', color: 'coach', kind: 'choice', say: opener(f) + ' What’s in the tank?',
    opts: [{ v: 'full', t: 'Full', icon: 'battery-full' }, { v: 'mid', t: 'Enough', icon: 'battery-medium' }, { v: 'low', t: 'Running on empty', icon: 'battery-low' }] });
  if (creed) out.push({ id: 'creed', mood: 'shout', color: 'ink', kind: 'quote', say: (ENERGY[ans.energy] || '') + ' Say this out loud.', text: creed, btn: 'I said it', icon: 'mic' });
  goals.forEach((g, i) => {
    const a = (g.daily || [])[0], key = a && 'g:' + g.id + ':' + a.id, done = key && (f.rec.done || {})[key], n = picked(st, ((f.ask || {}).goals || {})[g.id]), moved = { v: 'changed', t: 'The plan changed', icon: 'repeat', quiet: true };
    out.push({ id: 'goal:' + g.id, mood: ['orange', 'red'].includes(G.health(st, g, f.t)) ? 'stern' : 'ready', color: goalLook(g).color, icon: goalLook(g).icon, kind: 'goal', n: i + 1, of: goals.length, goal: g, key, note: n, quote: n ? N.quote(n.body) : null, say: n ? wrote(n, f.t) + ' Is that still the plan?' : goalLine(st, g, f.t), ask: a ? a.t : '', done: !!done,
      opts: n ? (!a || done ? [{ v: 'next', t: 'Still the plan', icon: 'check' }, moved] : [{ v: 'yes', t: 'Yes, and I’m doing it', icon: 'check' }, { v: 'no', t: 'Yes, but not today', icon: 'x', quiet: true }, moved]) : !a || done ? [{ v: 'next', t: done ? 'Already done. Next' : 'I read it', icon: 'check' }] : [{ v: 'yes', t: 'I’m doing it', icon: 'check' }, { v: 'no', t: 'Not today', icon: 'x', quiet: true }] });
  });
  const ln = picked(st, (f.ask || {}).loose);
  if (ln) {
    out.push({ id: 'loose', mood: 'ready', color: 'ink', kind: 'note', note: ln, quote: N.quote(ln.body), say: wrote(ln, f.t) + ' Make it a goal, a step, or leave it?', opts: [{ v: 'goal', t: 'Make it a goal', icon: 'target' }, ...(goals.length ? [{ v: 'step', t: 'Make it a step', icon: 'flag' }] : []), { v: 'leave', t: 'Leave it', icon: 'x', quiet: true }] });
    if (ans.loose === 'step') out.push({ id: 'loosegoal', mood: 'ready', color: 'coach', kind: 'choice', say: 'Which goal is it a step for?', opts: goals.map((g) => ({ v: g.id, t: nick(g), ...goalLook(g) })) });
  }
  const com = committed(st, f.t, ans), all = reps(st, f.t).filter((r) => r.type === 'goal' && !r.done);
  if (!com.length && all.length) out.push({ id: 'first', mood: 'stern', color: 'coach', kind: 'choice', say: 'Nothing? That’s not why you opened this. Pick one.', opts: all.slice(0, 4).map((r) => ({ v: r.key, t: r.t, icon: r.icon, color: r.color })) });
  else if (com.length > 1) out.push({ id: 'first', mood: 'shout', color: 'coach', kind: 'choice', say: 'You’ve got ' + com.length + ' lined up. Which one goes first?', opts: com.map((r) => ({ v: r.key, t: r.t, icon: r.icon, color: r.color })) });
  const bl = blocks(st);
  if (bl.length) {
    out.push({ id: 'block', mood: 'ready', color: 'coach', kind: 'choice', say: 'What’s most likely to stop you today?', opts: [...bl.map(({ g, o }) => ({ v: g.id + ':' + o.id, t: o.o, ...goalLook(g) })), { v: 'none', t: 'Nothing’s stopping me', icon: 'zap', quiet: true }] });
    const hit = bl.find(({ g, o }) => ans.block === g.id + ':' + o.id);
    if (hit) out.push({ id: 'play', mood: 'shout', color: goalLook(hit.g).color, kind: 'quote', say: 'Then here’s the play. You wrote it.', text: hit.o.p, btn: 'Got it', icon: 'check' });
  }
  const list = committed(st, f.t, ans).sort((a, b) => (b.key === ans.first) - (a.key === ans.first));
  out.push({ id: 'lock', mood: 'shout', color: 'coach', kind: 'list', say: list.length ? 'That’s the plan. I’m asking about every one of these tonight.' : 'All right. Go get today.', list, btn: 'Let’s go', icon: 'zap', alt: list.length && !list[0].done ? { v: 'drill', t: 'Start the first one now', icon: 'timer' } : null });
  return out;
}

/** Reps the evening report asks about: commitments (or all goal steps) and habits. */
export function reportReps(st, t = L.todayStr()) {
  const am = finished(((st.days[t] || {}).checkin || {}).am), all = reps(st, t);
  return all.filter((r) => r.type !== 'goal' || !am || (am.commit || []).includes(r.key) || r.done);
}

const YES = ['Good.', 'That’s one.', 'Keep going.', 'Nice work.'], NO = ['Logged. Next.', 'Straight answer. Next.'];

/** The evening report. `ans.rep` holds each answer: full, floor or no. */
function pmSteps(st, f, ans) {
  const out = [], all = reportReps(st, f.t), given = ans.rep || {}, goals = G.byStatus(st, 'active');
  const ask = all.filter((r) => given[r.key] || !r.done), before = all.length - ask.length;
  out.push({ id: 'open', mood: 'ready', color: 'coach', kind: 'quote', say: 'Report time. Straight answers only.', text: (before ? before + ' already on the board. ' : '') + (ask.length ? ask.length + ' to go through.' : 'Nothing left to ask.'), btn: 'Ready', icon: 'whistle' });
  ask.forEach((r, i) => {
    const last = i ? given[ask[i - 1].key] : null, hits = ask.slice(0, i).filter((x) => given[x.key] && given[x.key] !== 'no').length, miss = i - hits;
    out.push({ id: 'rep:' + r.key, mood: last === 'no' ? 'stern' : 'ready', color: r.color, icon: r.icon, kind: 'rep', n: i + 1, of: ask.length, say: !last ? 'Did you get it done?' : last === 'no' ? NO[Math.max(0, miss - 1) % NO.length] : YES[Math.max(0, hits - 1) % YES.length], ask: r.t, sub: r.goal ? r.goal.statement : '',
      opts: [{ v: 'full', t: 'Did it', icon: 'check' }, ...(r.floor ? [{ v: 'floor', t: r.type === 'goal' ? r.floor : 'Hit the floor', sub: r.type === 'goal' ? '' : r.floor, icon: 'zap' }] : []), { v: 'no', t: 'Missed it', icon: 'x', quiet: true }] });
  });
  const missed = ask.filter((r) => given[r.key] === 'no');
  if (missed.length) {
    out.push({ id: 'why', mood: 'stern', color: 'coach', kind: 'choice', say: missed.length + ' missed. What got in the way?', opts: WHYS.map((w) => ({ v: w.k, t: w.n, icon: w.icon })) });
    const w = WHYS.find((x) => x.k === ans.why);
    if (w) out.push({ id: 'fix', mood: 'ready', color: 'coach', kind: 'quote', say: w.say, text: w.fix, btn: 'I’ll do that', icon: 'check' });
  }
  out.push({ id: 'win', mood: 'proud', color: 'ink', kind: 'text', say: 'Give me one win from today.', ph: 'Big or small', v: ans.win != null ? ans.win : f.rec.note || '', btn: 'Save it' });
  if (goals.length) out.push({ id: 'goals', mood: 'ready', color: 'ink', kind: 'list', say: 'Read these out loud. Last thing in your head tonight.', list: goals.map((g) => ({ t: g.statement, ...goalLook(g) })), btn: 'I read them', icon: 'mic' });
  const tom = L.addDays(f.t, 1), full = ((st.days[tom] || {}).top4 || []).length >= 4 && !ans.next;
  const picks = goals.flatMap((g) => { const m = G.nextMilestone(g), c = m && (m.chunks || []).find((x) => !x.d); return c || m ? [{ v: g.id + '|' + (c || m).t, t: (c || m).t, sub: nick(g), ...goalLook(g) }] : []; }).slice(0, 4);
  if (picks.length && !full) out.push({ id: 'next', mood: 'ready', color: 'coach', kind: 'choice', say: 'What’s first tomorrow?', opts: [...picks, { v: 'none', t: 'Decide in the morning', icon: 'sunrise', quiet: true }] });
  // Ideas come after tomorrow's first move, so that always gets its place on the list.
  const ideas = (f.ask || {}).ideas || [], room = 4 - ((st.days[tom] || {}).top4 || []).filter((p) => !p.idea || !ideas.some((x) => x.key === p.idea)).length;
  if (ideas.length && room > 0) { const on = ideas.filter((x) => (ans.pick || {})[x.key]); out.push({ id: 'ideas', mood: 'ready', color: 'coach', kind: 'pick', say: ideas.length === 1 ? 'You wrote this. Want it on tomorrow’s list?' : 'You wrote these. Want any on tomorrow’s list?', room, items: ideas.map((x) => { const g = st.goals.find((y) => y.id === x.goal); return { ...x, ...(g ? goalLook(g) : { icon: 'sticky-note', color: 'mind' }), on: !!(ans.pick || {})[x.key] }; }), btn: on.length ? 'Add ' + on.length + ' to tomorrow' : 'None of these', icon: on.length ? 'check' : 'x', quietBtn: !on.length }); }
  const did = all.filter((r) => (given[r.key] ? given[r.key] !== 'no' : r.done)).length, n = all.length, share = n ? did / n : 0;
  out.push({ id: 'score', mood: share >= 0.6 ? 'proud' : 'ready', color: 'coach', kind: 'score', did, missed: n - did, say: !n ? 'You showed up. That counts.' : share === 1 ? 'Clean sheet. That’s the standard.' : share >= 0.6 ? 'More wins than misses. That’s a good day.' : did ? 'You showed up and told the truth. Tomorrow we get more.' : 'Rough one. You still reported. Tomorrow starts at the floor.', btn: 'Good night', icon: 'bed' });
  return out;
}

/** "I'm stuck": one question, one answer, then a short clock. */
function stuckSteps(st, f, ans) {
  const w = STUCK.find((x) => x.k === ans.stuck);
  return [{ id: 'stuck', mood: 'ready', color: 'coach', kind: 'choice', say: 'Talk to me. What’s going on?', opts: STUCK.map((x) => ({ v: x.k, t: x.n, icon: x.icon })) },
    ...(w ? [{ id: 'unstick', mood: w.mins ? 'shout' : 'ready', color: w.own || !w.mins ? 'ink' : 'coach', kind: 'quote', say: w.say, text: w.fix, btn: w.mins ? 'Start ' + w.mins + ' minutes' : 'Thanks, Coach', icon: w.mins ? 'timer' : 'heart', alt: w.mins ? { v: 'ok2', t: 'That’s enough, I’m good', icon: 'check' } : null }] : [])];
}

/**
 * Steps of a check-in for the answers so far.
 * @param {'am'|'pm'|'sos'} kind
 * @param {object} ans answers keyed by step
 */
export const steps = (kind, st, f, ans) => (kind === 'am' ? amSteps(st, f, ans) : kind === 'sos' ? stuckSteps(st, f, ans) : pmSteps(st, f, ans));

/** The last n days for the check-in grid, oldest first: which of the two check-ins were finished. */
export const history = (st, n = 28, today = L.todayStr()) => Array.from({ length: n }, (_, i) => { const d = L.addDays(today, i - n + 1), c = (st.days[d] || {}).checkin || {}; return { d, am: !!finished(c.am), pm: !!finished(c.pm) }; });

/** What got in the way over the last n days, most common first. */
export function patterns(st, n = 14, today = L.todayStr()) {
  const c = {};
  for (let i = 0; i < n; i++) { const w = (((st.days[L.addDays(today, -i)] || {}).checkin || {}).pm || {}).why; if (w) c[w] = (c[w] || 0) + 1; }
  return Object.keys(c).map((k) => ({ ...WHYS.find((w) => w.k === k), c: c[k] })).filter((w) => w.n).sort((a, b) => b.c - a.c);
}

/** Monday to Sunday of this week: held, checked in, missed, today, ahead. */
export function weekDots(st, today = L.todayStr()) {
  const mon = G.weekOf(today);
  return ['M', 'T', 'W', 'T', 'F', 'S', 'S'].map((d, i) => {
    const date = L.addDays(mon, i), on = logged(st.days[date]);
    return { d, date, state: L.dayCredit(st, date).held ? 'held' : on ? 'in' : date === today ? 'today' : date > today ? 'ahead' : 'missed', today: date === today };
  });
}
