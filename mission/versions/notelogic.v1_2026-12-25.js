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
 * =========================================================================
 */
import { HOME_TZ } from './config.js';

/** Whether a note is locked. */
export const locked = (n) => n.original !== false;
/** The note's day, YYYY-MM-DD. */
export const dayOf = (n) => String(n.noted_on || '').slice(0, 10);
/** Where a note came from. */
export const sourceOf = (n) => n.source || 'duet';

/** Clock time in the owner's home zone, or "time not known". */
export function timeText(n) {
  if (n.time_known === false || !n.created_at) return 'time not known';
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
