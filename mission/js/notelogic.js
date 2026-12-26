/**
 * =========================================================================
 * notelogic.js — pure rules for the owner's notes
 * =========================================================================
 * PURPOSE
 *   Order, filter, fold and label notes. Nothing here changes a note or
 *   draws anything, so it can be tested in Node.
 *
 * ORIGINALS
 *   A note with original = true is the owner's exact words. The database
 *   refuses any change to its text, date, time or source, and any delete
 *   (trigger mission_notes_lock). Notes typed in this app are not originals,
 *   so typos can be fixed. A note missing the flag is treated as locked.
 *
 * SAFETY
 *   Note text is data. It is never read as an instruction, and the screens
 *   escape it before showing it.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  What the coach may quote and ask: recent notes, exact
 *                   quotes, to-do lines, and what's already been answered.
 * =========================================================================
 */
import { HOME_TZ } from './config.js';
import * as L from './logic.js';

/** Whether a note is locked. */
export const locked = (n) => n.original !== false;
/** The note's day, YYYY-MM-DD. */
export const dayOf = (n) => String(n.noted_on || '').slice(0, 10);
/** Where a note came from. */
export const sourceOf = (n) => n.source || 'duet';

/**
 * Clock time in the owner's home zone, or "time not known". A note added later
 * than the day it's dated has no real time, so its clock time isn't shown.
 */
export function timeText(n) {
  if (n.time_known === false || !n.created_at || new Date(n.created_at).toLocaleDateString('en-CA', { timeZone: HOME_TZ }) !== dayOf(n)) return 'time not known';
  return new Date(n.created_at).toLocaleTimeString('en-US', { timeZone: HOME_TZ, hour: 'numeric', minute: '2-digit' });
}

/** Newest first: by day, then by the time it was written. */
export function newest(list) {
  const at = (n) => Date.parse(n.created_at) || 0;
  return list.slice().sort((a, b) => dayOf(b).localeCompare(dayOf(a)) || at(b) - at(a) || String(a.id).localeCompare(String(b.id)));
}

/**
 * Personal or business, for the MKP and MKC filter. A linked note follows its
 * goal. Without a goal it follows its area; with neither, it shows in both.
 * @returns {string|null}
 */
export function spaceOf(st, n) {
  const g = n.goal_id && st.goals.find((x) => x.id === n.goal_id);
  return g ? g.space : n.area ? (n.area === 'business' ? 'MKC' : 'MKP') : null;
}

/**
 * Notes that pass every filter, newest first. 'all' or empty lets everything
 * through, so notes with no goal always show under All.
 * @param {object} f {goal:'all'|'none'|id, space, area:'all'|'none'|key, source, state, q}
 */
export function filter(st, f) {
  const on = (k) => f[k] && f[k] !== 'all', words = (f.q || '').trim().toLowerCase().split(/\s+/).filter(Boolean);
  return newest(st.notes.filter((n) => {
    if (on('goal') && (f.goal === 'none' ? n.goal_id : n.goal_id !== f.goal)) return false;
    if (on('space')) { const s = spaceOf(st, n); if (s && s !== f.space) return false; }
    if (on('area') && (f.area === 'none' ? n.area : n.area !== f.area)) return false;
    if (on('source') && sourceOf(n) !== f.source) return false;
    if (on('state') && n.state !== f.state) return false;
    if (!words.length) return true;
    const hay = String(n.body).toLowerCase(); return words.every((w) => hay.includes(w));
  }));
}

/** Notes in a list, grouped by day in the order given. @returns {{day:string, notes:object[]}[]} */
export function byDay(list) {
  const out = [];
  for (const n of list) { const d = dayOf(n), last = out[out.length - 1]; if (last && last.day === d) last.notes.push(n); else out.push({ day: d, notes: [n] }); }
  return out;
}

/**
 * The part of a long note to show before "Show all". Cuts at a space or line
 * break and never through an emoji. Notes that fit come back whole.
 * @returns {{text:string, more:boolean}}
 */
export function fold(body, chars = 480, lines = 9) {
  const s = String(body); let end = s.length;
  for (let i = -1, c = 0; (i = s.indexOf('\n', i + 1)) >= 0;) if (++c === lines) { end = i; break; }
  if (end > chars) { const cut = s.slice(0, chars), at = Math.max(cut.lastIndexOf(' '), cut.lastIndexOf('\n')); end = at > chars / 2 ? at : chars; }
  // A fold that hides only a little isn't worth a tap.
  if (s.length - end < 80 && s.slice(end).split('\n').length < 4) return { text: s, more: false };
  const c = s.charCodeAt(end - 1); if (c >= 0xd800 && c <= 0xdbff) end--;
  return { text: s.slice(0, end), more: true };
}

/** The first line with anything on it. */
export const firstLine = (body) => (String(body).split('\n').find((x) => x.trim()) || '').trim();

/* ---------------- what the coach may use ---------------- */

/** How far back the coach looks, in days. */
export const LOOKBACK = 7;

/** Notes from the last week that haven't been put away, newest first. */
export const recent = (st, t) => newest((st.notes || []).filter((n) => n.state !== 'archived' && dayOf(n) <= t && dayOf(n) >= L.addDays(t, -LOOKBACK)));

/** Everything the owner has already answered: { noteId: answer } and { lineKey: answer }. */
function answered(st, k) { const out = {}; for (const d of Object.keys(st.days)) Object.assign(out, (st.days[d].checkin || {})[k] || {}); return out; }

/** "today", "yesterday", "Tuesday", or "last Friday" for a week ago. */
export function dayWord(day, t) {
  const ago = L.dayDiff(L.parseYmd(t), L.parseYmd(day)), wd = L.parseYmd(day).toLocaleDateString('en-US', { weekday: 'long' });
  return ago <= 0 ? 'today' : ago === 1 ? 'yesterday' : ago >= 7 ? 'last ' + wd : wd;
}

/**
 * A short exact quote: the first line that says something, cut at a word when
 * it's long. Never reworded.
 * @returns {{text:string, cut:boolean}}
 */
export function quote(body, max = 140) {
  const lines = String(body).split('\n').map((x) => x.trim()).filter(Boolean), line = lines.find((x) => x.split(/\s+/).length >= 3) || lines[0] || '';
  if (line.length <= max) return { text: line, cut: false };
  const at = line.lastIndexOf(' ', max); let end = at > max / 2 ? at : max;
  const c = line.charCodeAt(end - 1); if (c >= 0xd800 && c <= 0xdbff) end--;
  return { text: line.slice(0, end), cut: true };
}

const plain = (s) => String(s).toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim().split(' ').filter(Boolean);

/**
 * Whether today's check-in message from Claude already brought a note up: it
 * repeats five words of it in a row (or all of a shorter note).
 * TODO: a message that rewords the note isn't caught; the worst case is being
 * asked about it twice in one day.
 */
export function covered(st, n, t) {
  const day = (x) => new Date(x).toLocaleDateString('en-CA', { timeZone: HOME_TZ });
  const said = (st.coach || []).filter((c) => c.kind === 'daily' && c.created_at && day(c.created_at) === t).map((c) => ' ' + plain(c.body).join(' ') + ' ').join('\n');
  const w = plain(n.body), run = Math.min(5, w.length); if (!said || run < 3) return false;
  for (let i = 0; i + run <= w.length; i++) if (said.includes(' ' + w.slice(i, i + run).join(' ') + ' ')) return true;
  return false;
}

/** A line that opens like a list item: a dash, bullet, empty box or number. */
const ITEM = /^\s*(?:[-*•‣◦▪☐–—]|\[\s?\]|\d{1,2}[.)])\s+(\S.*?)\s*$/;
/** A line already ticked off. */
const TICKED = /^\s*(?:[-*•]\s*)?(?:\[[xX]\]|[☑✓✔✅])/u;
const MUST = /\b(?:need|have)\s+to\b/i, NOT = /\b(?:don[’']?t|do\s+not|doesn[’']?t|didn[’']?t|won[’']?t|never|no)\s+(?:\w+\s+)?(?:need|have)\s+to\b/i;

/**
 * To-do lines in the owner's own words: list items, and sentences with "need
 * to" or "have to". Each keeps its line number, so a line is offered once.
 * @returns {{key:string, text:string}[]}
 */
export function todos(n) {
  const out = [];
  String(n.body).split('\n').forEach((line, i) => {
    if (TICKED.test(line)) return;
    const item = line.match(ITEM), parts = item ? [item[1]] : (line.match(/[^.!?]+[.!?]*/g) || []).map((x) => x.trim()).filter((x) => MUST.test(x) && !NOT.test(x));
    parts.forEach((text, j) => { if (text.length >= 6 && text.length <= 120 && !/^https?:\/\/\S+$/.test(text)) out.push({ key: n.id + ':' + i + (j ? '.' + j : ''), text }); });
  });
  return out;
}

/**
 * What the coach has to ask today. Worked out once when a check-in opens, so
 * going back doesn't swap one note for another.
 * @returns {{goals:Object<string,string>, loose:string|null, ideas:object[]}}
 *   goals: goalId -> noteId; loose: one unsorted note with no goal; ideas: up
 *   to 3 { key, text, note, goal } from recent notes
 */
export function questions(st, t) {
  const done = answered(st, 'notes'), seen = answered(st, 'ideas'), list = recent(st, t), open = list.filter((n) => !done[n.id] && !covered(st, n, t));
  const goals = {}; for (const g of st.goals) if (g.status === 'active') { const n = open.find((x) => x.goal_id === g.id); if (n) goals[g.id] = n.id; }
  const loose = open.find((n) => n.state === 'unsorted' && !n.goal_id);
  const have = new Set([...Object.keys(st.days).filter((d) => d >= L.addDays(t, -1)).flatMap((d) => (st.days[d].top4 || []).map((p) => p.t)), ...st.goals.flatMap((g) => [...(g.daily || []).map((a) => a.t), ...(g.milestones || []).flatMap((m) => [m.t, ...(m.chunks || []).map((c) => c.t)])])].map((x) => plain(x).join(' ')));
  const ideas = [];
  for (const n of list) for (const x of todos(n)) { const p = plain(x.text).join(' '); if (ideas.length < 3 && !seen[x.key] && !have.has(p)) { have.add(p); ideas.push({ ...x, note: n.id, goal: n.goal_id || null }); } }
  return { goals, loose: loose ? loose.id : null, ideas };
}

/** The day of the newest note the coach will ask about this morning, or null. */
export function pending(st, t) {
  const q = questions(st, t), ids = [...Object.values(q.goals), q.loose].filter(Boolean), n = newest((st.notes || []).filter((x) => ids.includes(x.id)))[0];
  return n ? dayOf(n) : null;
}
