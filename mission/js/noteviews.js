/**
 * =========================================================================
 * noteviews.js — HTML for Notes: the sorting inbox and the originals
 * =========================================================================
 * PURPOSE
 *   Notes has two sides. "Sort" is the inbox: drop a note, put it in the
 *   plan, archive it. "Original notes" is the archive: every note word for
 *   word, newest first, with its date, time and source. Reading only; the
 *   goal, area and state can still change.
 *
 * SAFETY
 *   Note text goes through esc() before it joins HTML, every time.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version. Sort moved here from goalviews.js v2.
 * =========================================================================
 */
import { AREAS, SPACES, NSTATES, NSOURCES } from './config.js';
import * as L from './logic.js';
import * as N from './notelogic.js';
import * as C from './coach.js';
import { icon } from './icons.js';
import { esc, fmtD, mark, plural } from './views.js';

const nameOf = (list, k) => (list.find((x) => x.k === k) || { n: k || '' }).n;
const src = (n) => NSOURCES.find((s) => s.k === N.sourceOf(n)) || NSOURCES[0];
const options = (opts, cur) => opts.map(([v, n]) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('');
/** A day in words, with the year when it isn't this one. */
const dayText = (d) => { const x = L.parseYmd(d); return x.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', ...(x.getFullYear() === new Date().getFullYear() ? {} : { year: 'numeric' }) }); };
/** Notes shown before "Load older notes", and how many each tap adds. */
export const PAGE = 100;

/** The words themselves: folded when long, whole when opened. */
function words(n, ui) {
  const open = ui.nopen[n.id], f = open ? { text: n.body, more: false } : N.fold(n.body), long = open && N.fold(n.body).more;
  return '<div class="otext' + (f.more ? ' cut' : '') + '" dir="auto">' + esc(f.text) + '</div>' + (f.more || long ? '<button class="link" data-a="nshowall" data-id="' + n.id + '" aria-expanded="' + !!open + '">' + (open ? 'Show less' : 'Show all (' + String(n.body).length.toLocaleString('en-US') + ' characters)') + '</button>' : '');
}

/**
 * One note. In the archive the day is in the heading above, so the card shows
 * the time; in Sort it shows both.
 */
function card(st, n, ui, archive) {
  const g = n.goal_id && st.goals.find((x) => x.id === n.goal_id), s = src(n), lock = N.locked(n);
  return '<article class="note"><div class="nhead">' + mark(s, 'sm') + '<div class="grow"><b>' + (archive ? '' : esc(fmtD(N.dayOf(n))) + ', ') + esc(N.timeText(n)) + '</b><span>' + esc(s.n) + (n.area ? ', ' + esc(nameOf(AREAS, n.area).toLowerCase()) : '') + '</span></div><span class="nst ' + n.state + '">' + esc(nameOf(NSTATES, n.state)) + '</span></div>' + words(n, ui) +
    (g ? '<button class="ngoal" data-a="gopen" data-id="' + g.id + '">' + mark(C.goalLook(g), 'xs') + '<span>' + esc(C.nick(g)) + '</span></button>' : '') +
    '<div class="addrow">' + (n.state !== 'in_plan' ? '<button class="btn sm pri" data-a="nplan" data-id="' + n.id + '">Put in the plan</button>' : '') +
    (archive ? '' : (n.state !== 'archived' ? '<button class="btn sm" data-a="nstate" data-id="' + n.id + '" data-to="archived">Archive</button>' : '') + (n.state !== 'unsorted' ? '<button class="btn sm" data-a="nstate" data-id="' + n.id + '" data-to="unsorted">Back to unsorted</button>' : '')) +
    '<button class="btn sm" data-a="nlink" data-id="' + n.id + '">Goal and area</button>' + (lock || archive ? '' : '<button class="btn sm" data-a="nedit" data-id="' + n.id + '">Edit</button>') + '</div></article>';
}

/** "Load older notes" when there are more than are showing. */
const older = (list, shown, what) => (list.length > shown ? '<button class="btn wide" data-a="nmore" data-id="' + what + '">Load older notes (' + (list.length - shown).toLocaleString('en-US') + ' more)</button>' : '');

/* ---------------- Sort ---------------- */

/** The part of Sort that changes while typing in search. */
export function noteList(st, ui) {
  const f = ui.nf, list = N.filter(st, f);
  return '<section class="card"><h2>' + esc(f.state === 'all' ? 'All notes' : nameOf(NSTATES, f.state)) + ' <small>' + list.length + '</small></h2>' + (list.slice(0, f.n).map((n) => card(st, n, ui, false)).join('') || '<p class="empty">Nothing here.</p>') + older(list, f.n, 'nf') + '</section>';
}

/** Chips for one filter key. */
const chips = (k, opts, cur, label) => '<div class="sel" role="group" aria-label="' + esc(label) + '">' + opts.map(([v, n]) => '<button class="chip" aria-pressed="' + ((cur || 'all') === v) + '" data-a="nfilter" data-k="' + k + '" data-id="' + esc(v) + '">' + esc(n) + '</button>').join('') + '</div>';

/** The inbox: drop a note, then sort. */
function sorter(st, ui) {
  const c = (k) => st.notes.filter((x) => x.state === k).length, f = ui.nf;
  return '<section class="card"><h2>' + icon('inbox') + 'Drop a note</h2><form id="nbulk"><textarea id="nb" rows="3" placeholder="Messy is fine. Get it out of your head." aria-label="New note"></textarea><div class="addrow"><input id="nd" type="date" class="datein" value="' + L.todayStr() + '" aria-label="Date of the note"><label class="inl sub"><input type="checkbox" id="nsplit"> Each line is its own note</label><span class="sp"></span><button class="btn pri" type="submit">Save</button></div></form></section>' +
    '<section class="card">' + chips('state', [...NSTATES.map((x) => [x.k, x.n + ' ' + c(x.k)]), ['all', 'All']], f.state, 'Note state') + chips('space', [['all', 'All'], ...SPACES.map((x) => [x.k, x.n])], f.space, 'Personal or business') +
    '<div class="frow"><select data-nf="nf" data-k="area" aria-label="Area">' + options([['all', 'Every area'], ...AREAS.map((x) => [x.k, x.n])], f.area) + '</select></div><input id="nq" type="search" value="' + esc(f.q || '') + '" placeholder="Search every note" aria-label="Search"></section>' +
    '<div id="nlist">' + noteList(st, ui) + '</div>';
}

/* ---------------- Original notes ---------------- */

/** The part of the archive that changes while typing in search. */
export function archiveList(st, ui) {
  const f = ui.af, list = N.filter(st, f);
  if (!st.notes.length) return '<section class="card"><p class="empty">No notes yet. Drop one under Sort and it shows up here.</p></section>';
  if (!list.length) return '<section class="card"><p class="empty">No note matches. Clear a filter or try fewer words.</p><button class="btn" data-a="nclear">Clear filters</button></section>';
  return '<p class="sub ncount" role="status">' + plural(list.length, 'note', 'notes') + ', newest first</p>' + N.byDay(list.slice(0, f.n)).map((d) => '<section class="oday"><h2 class="sec">' + esc(dayText(d.day)) + '</h2>' + d.notes.map((n) => card(st, n, ui, true)).join('') + '</section>').join('') + older(list, f.n, 'af');
}

/** The archive: filters, then every note word for word. */
function archive(st, ui) {
  const f = ui.af, sel = (k, label, opts) => '<select data-nf="af" data-k="' + k + '" aria-label="' + label + '">' + options(opts, f[k]) + '</select>';
  const linked = st.goals.filter((g) => g.status !== 'dropped' || st.notes.some((n) => n.goal_id === g.id));
  return '<section class="card"><p class="nlock">' + icon('lock') + 'Your exact words, typos and all. Read only.</p><input id="aq" type="search" value="' + esc(f.q || '') + '" placeholder="Search the full text" aria-label="Search original notes"><div class="fgrid">' +
    sel('goal', 'Goal', [['all', 'Every goal'], ['none', 'No goal yet'], ...linked.map((g) => [g.id, C.nick(g)])]) + sel('area', 'Area', [['all', 'Every area'], ['none', 'No area yet'], ...AREAS.map((x) => [x.k, x.n])]) +
    sel('source', 'Source', [['all', 'Every source'], ...NSOURCES.map((x) => [x.k, x.n])]) + sel('state', 'State', [['all', 'Every state'], ...NSTATES.map((x) => [x.k, x.n])]) + '</div></section><div id="alist" class="stack">' + archiveList(st, ui) + '</div>';
}

/** Notes screen: Sort or Original notes. */
export function notes(st, ui) {
  const o = ui.nmode === 'orig', tab = (k, ic, n) => '<button role="tab" aria-selected="' + ((k === 'orig') === o) + '" data-a="nmode" data-id="' + k + '">' + icon(ic) + n + '</button>';
  return '<div class="stack"><div class="two" role="tablist" aria-label="Notes">' + tab('sort', 'inbox', 'Sort') + tab('orig', 'lock', 'Original notes') + '</div>' + (o ? archive(st, ui) : sorter(st, ui)) + '</div>';
}

/* ---------------- on a goal, and one note opened ---------------- */

/** Every note linked to a goal, archived ones included, newest first. */
export function goalNotes(st, g) {
  const list = N.newest(st.notes.filter((n) => n.goal_id === g.id));
  return list.map((n) => '<button class="nline" data-a="noteopen" data-id="' + n.id + '">' + mark(src(n), 'sm') + '<span class="grow"><b>' + esc(fmtD(N.dayOf(n))) + (n.state === 'archived' ? ', archived' : '') + '</b><i>' + esc(N.firstLine(n.body).slice(0, 160)) + '</i></span>' + icon('chevron-right') + '</button>').join('');
}

/** "From your note" under a step or milestone that was made from one. */
export const fromNote = (st, id) => { const n = id && st.notes.find((x) => x.id === id); return n ? '<button class="link from" data-a="noteopen" data-id="' + n.id + '">' + icon('inbox') + 'From your note, ' + esc(fmtD(N.dayOf(n))) + '</button>' : ''; };

/** One note in full, for the sheet. `readOnly` drops the link button inside a check-in. */
export function noteSheet(st, n, readOnly) {
  const g = n.goal_id && st.goals.find((x) => x.id === n.goal_id), s = src(n);
  return '<h3>' + esc(dayText(N.dayOf(n))) + '</h3><div class="nhead">' + mark(s, 'sm') + '<div class="grow"><b>' + esc(N.timeText(n)) + '</b><span>' + esc(s.n) + (g ? ', for ' + esc(C.nick(g)) : '') + '</span></div><span class="nst ' + n.state + '">' + esc(nameOf(NSTATES, n.state)) + '</span></div><div class="otext" dir="auto">' + esc(n.body) + '</div><div class="btns">' + (readOnly ? '' : '<button class="btn" data-a="nlink" data-id="' + n.id + '">Goal and area</button>') + '<span class="sp"></span><button class="btn pri" data-a="mclose">Close</button></div>';
}
