/**
 * =========================================================================
 * nudges.js — which phone notifications exist and what each one says
 * =========================================================================
 * PURPOSE
 *   One list and one set of rules, used twice: the Alerts screen shows it,
 *   and the sender (supabase/mission-push) imports this same file to write
 *   the message. Pure: no saving, no network.
 *
 * RULES
 *   - Everything is off until the owner turns notifications on.
 *   - A nudge stays quiet when there's nothing to say: a check-in that's
 *     done, a first move that's done, a day that already has something on it.
 *   - settings.push = { tz, show, n: { <kind>: { on, at:'HH:MM' } } }.
 *     show=false keeps goals, bills and habits off the lock screen.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  The morning alert says when there's a question from a note.
 * =========================================================================
 */
import * as L from './logic.js';
import * as G from './goallogic.js';
import * as C from './coach.js';
import * as N from './notelogic.js';

/** Every nudge, in day order. `on` is the state when notifications are first turned on. */
export const NUDGES = [
  { k: 'am', n: 'Morning check-in', h: 'Your goals, then a link into the check-in.', at: '05:50', on: true, icon: 'sunrise', color: 'coach' },
  { k: 'due', n: 'Due dates', h: 'Milestones and bills due today or tomorrow.', at: '09:00', on: false, icon: 'receipt', color: 'finance' },
  { k: 'week', n: 'Sunday review', h: 'Sundays only.', at: '11:00', on: false, icon: 'calendar-check', color: 'score' },
  { k: 'first', n: 'First move', h: 'Only if the first move you picked isn’t done.', at: '12:30', on: false, icon: 'zap', color: 'career' },
  { k: 'save', n: 'Save the day', h: 'Only if nothing is on the board yet.', at: '19:30', on: false, icon: 'flame', color: 'health' },
  { k: 'pm', n: 'Evening report', h: 'Your goals once more, then report in.', at: '21:20', on: true, icon: 'bed', color: 'spiritual' }
];

/** Saved notification settings with every gap filled in. */
export function prefs(settings) {
  const p = (settings || {}).push || {}, n = {};
  for (const x of NUDGES) { const s = (p.n || {})[x.k] || {}; n[x.k] = { on: s.on == null ? x.on : !!s.on, at: /^([01]\d|2[0-3]):[0-5]\d$/.test(s.at || '') ? s.at : x.at }; }
  return { tz: p.tz || '', show: p.show !== false, n };
}

const goalLines = (st) => G.byStatus(st, 'active').map((g) => g.statement).join('\n');

/**
 * The message for one nudge, or null to stay quiet.
 * @param {object} st the same state shape the app uses
 * @param {string} kind a key of NUDGES
 * @param {Date} now the owner's wall-clock time (its local getters are read)
 * @param {boolean} show whether personal details may appear on the lock screen
 * @returns {{title:string, body:string, url:string}|null}
 */
export function message(st, kind, now, show = true) {
  const f = C.facts(st, now), t = f.t, lines = show ? goalLines(st) : '';
  if (kind === 'am') {
    if (f.am) return null;
    // Says which day's note, never what's in it, whatever the lock screen setting.
    const d = N.pending(st, t), w = d && N.dayWord(d, t), ask = w ? 'Your coach has a question from ' + w + '\u2019s note.' : '';
    return { title: C.opener(f), body: [ask, lines].filter(Boolean).join('\n') || 'Two minutes with your coach.', url: '#checkin' };
  }
  if (kind === 'pm') {
    if (f.pm) return null;
    const n = ((f.am || {}).commit || []).length;
    return { title: n ? 'You said yes to ' + n + (n === 1 ? ' thing' : ' things') + ' today. Report in.' : 'Report time. Straight answers.', body: lines || 'Two minutes with your coach.', url: '#checkin' };
  }
  if (kind === 'first') {
    const key = (f.am || {}).first, r = key && C.reps(st, t).find((x) => x.key === key);
    return r && !r.done ? { title: 'Did you do your first move?', body: show ? r.t : 'Open it and get it done.', url: '#today' } : null;
  }
  if (kind === 'save') return C.logged(f.rec) ? null : { title: 'Nothing on the board today', body: f.gap >= 1 ? 'We never miss twice. Do the smallest thing on your list.' : 'One small thing saves the day.', url: '#today' };
  if (kind === 'week') return now.getDay() === 0 ? { title: 'Sunday review', body: 'Fifteen minutes to make next week easier.', url: '#review' } : null;
  if (kind === 'due') {
    const tom = L.addDays(t, 1), xs = G.upcoming(st, 1, t).filter((x) => x.date >= L.addDays(t, -1) && x.date <= tom);
    if (!xs.length) return null;
    const word = (d) => (d < t ? 'Late' : d === t ? 'Today' : 'Tomorrow');
    return { title: xs.length === 1 ? 'One thing is due' : xs.length + ' things are due', body: show ? xs.slice(0, 4).map((x) => word(x.date) + ': ' + x.t).join('\n') : 'Open Score to see them.', url: '#world' };
  }
  return null;
}
