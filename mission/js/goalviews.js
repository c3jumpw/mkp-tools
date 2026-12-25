/**
 * =========================================================================
 * goalviews.js — HTML for Today, Goals, Notes and World
 * =========================================================================
 * PURPOSE
 *   The screens built around the owner's big goals. Like views.js it only
 *   turns state into markup: buttons carry data-a="action" and data-id, and
 *   goalapp.js or app.js handles them.
 *
 * SCREENS
 *   Today  The manifesto (creed, goal bars, this week), then the daily
 *          checklist tied to those goals, Top 4, habits, recovery, lists.
 *   Goals  Big goals, Upcoming, New, Done; filter and search; goal page.
 *   Notes  Raw dated notes: unsorted, in the plan, archived.
 *   World  One-look snapshot: numbers, 80/20, what changed, what's next.
 *
 * SAFETY
 *   Everything from the database goes through esc() before it joins HTML.
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version. Today moved here from views.js v3.
 * =========================================================================
 */
import { STATS, METRICS, MOTTOS, XP, AREAS, SPACES, HORIZONS, GSTATUS, HEALTH, NSTATES, MAX_ACTIVE } from './config.js';
import * as L from './logic.js';
import * as G from './goallogic.js';
import { esc, money, fmtT, fmtD, statN, plural, dueText, CK } from './views.js';

/* ---------------- shared pieces ---------------- */

const nameOf = (list, k) => (list.find((x) => x.k === k) || { n: k || '' }).n;
/** Deep or low focus tag. */
const focusTag = (b) => (b === 'deep' ? '<span class="pill b">Deep focus</span>' : b === 'low' ? '<span class="pill">Low focus</span>' : '');
/** A check button. */
const ck = (on, label, a, id, extra = '') => '<button class="ck" aria-pressed="' + !!on + '" aria-label="' + esc(label) + '" data-a="' + a + '" data-id="' + esc(id) + '"' + extra + '>' + CK + '</button>';
/** Filter chips for one key of a filter object. */
const chips = (a, k, opts, cur, label) => '<div class="sel" role="group" aria-label="' + esc(label) + '">' + opts.map(([v, n]) => '<button class="chip" aria-pressed="' + ((cur || 'all') === v) + '" data-a="' + a + '" data-k="' + k + '" data-id="' + esc(v) + '">' + esc(n) + '</button>').join('') + '</div>';
/** Options for a select. */
const options = (opts, cur) => opts.map(([v, n]) => '<option value="' + esc(v) + '"' + (v === cur ? ' selected' : '') + '>' + esc(n) + '</option>').join('');

/** "12 days left", "Due today", "3 days over" or "No deadline". */
function leftText(g) {
  const d = G.daysLeft(g);
  if (g.status === 'done') return 'Done';
  return d == null ? 'No deadline' : d < 0 ? plural(-d, 'day', 'days') + ' over' : d === 0 ? 'Due today' : plural(d, 'day', 'days') + ' left';
}

/** The level bar: ten blocks, filled by progress, colored by status. */
export function goalBar(st, g) {
  const p = G.progress(st, g), h = G.health(st, g), pct = Math.round(p.pct * 100);
  return '<div class="gbar h-' + h + '" role="img" aria-label="' + pct + ' percent, ' + esc(G.healthName(h)) + '"><span style="width:' + pct + '%"></span></div>' +
    '<div class="gmeta"><span class="hs h-' + h + '">' + esc(G.healthName(h)) + '</span><span>' + pct + '% · ' + esc(p.text) + '</span><span class="gleft">' + leftText(g) + '</span></div>';
}

/** A goal's statement and bar, as a tappable row. */
const goalRow = (st, g) => '<div class="goal" data-a="gopen" data-id="' + g.id + '"><div class="gst">' + esc(g.statement) + '</div>' + goalBar(st, g) + '</div>';

/** Week priority states, in the order a tap cycles through them. */
export const PSTATES = [['open', 'Not started'], ['going', 'Going'], ['done', 'Done']];

/** This week's priorities as rows. */
function weekRows(st, week, edit) {
  const w = st.weeks[week];
  return ((w && w.priorities) || []).map((p) => {
    const g = st.goals.find((x) => x.id === p.g), s = p.state || 'open';
    return '<div class="row">' + ck(s === 'done', 'Done: ' + p.t, 'wdone', p.id, ' data-w="' + week + '"') + '<div class="grow"><div class="t' + (s === 'done' ? ' done' : '') + '">' + esc(p.t) + '</div>' + (g ? '<div class="sub">' + esc(g.statement) + '</div>' : '') + '</div>' +
      (s === 'done' ? '' : '<button class="chip" aria-pressed="' + (s === 'going') + '" data-a="wgoing" data-w="' + week + '" data-id="' + esc(p.id) + '">' + (s === 'going' ? 'Going' : 'Start') + '</button>') +
      (edit ? '<button class="x" data-a="wdel" data-w="' + week + '" data-id="' + esc(p.id) + '" aria-label="Remove">×</button>' : '') + '</div>';
  }).join('');
}

/* ---------------- Today ---------------- */

/** The manifesto: creed, big goals and this week, readable in seconds. */
function manifesto(st, ui, t, rec, now) {
  const set = st.profile.settings || {}, m = set.moment || {};
  const pm = now.getHours() >= 15, key = pm ? 'm:pm' : 'm:am', read = !!(rec.done || {})[key];
  const goals = G.byStatus(st, 'active');
  const wk = G.weekOf(t), rows = weekRows(st, wk, ui.wedit);
  const when = pm ? m.pm : m.am;
  return '<section class="card manifesto"><div class="tag">' + (pm ? 'Evening' : 'Morning') + ' manifesto' + (when ? ' · ' + esc(when) : '') + '</div>' +
    (set.creed ? '<p class="creed" data-a="creed">' + esc(set.creed) + '</p>' : '<div class="addrow"><button class="btn" data-a="creed">Write your creed</button></div>') +
    (goals.map((g) => goalRow(st, g)).join('') || '<p class="empty">No big goals yet. Add one on Goals.</p>') +
    '<div class="wk"><h2>This week <small>' + fmtD(wk) + ' – ' + fmtD(L.addDays(wk, 6)) + '</small></h2>' + (rows || '<p class="empty">Nothing picked. Choose up to 3 things that would make this week a win.</p>') + '</div>' +
    '<div class="addrow"><button class="btn pri" data-a="mread" data-id="' + key + '" aria-pressed="' + read + '">' + (read ? 'Read ✓' : 'I read it out loud · +' + XP.read + ' XP') + '</button><button class="btn" data-a="wadd" data-id="' + wk + '">Add to this week</button>' + (rows ? '<button class="btn" data-a="wedit">' + (ui.wedit ? 'Done editing' : 'Edit') + '</button>' : '') + '</div></section>';
}

/** The small daily actions that belong to the big goals. */
function actionsCard(st, ui, rec) {
  const all = G.goalActions(st), acts = all.filter((x) => ui.focus === 'all' || x.a.b === ui.focus);
  const n = all.filter((x) => rec.done[x.key]).length;
  const rows = acts.map(({ g, a, key }) => '<div class="row">' + ck(rec.done[key], 'Done: ' + a.t, 'gact', key) + '<div class="grow"><div class="t' + (rec.done[key] ? ' done' : '') + '">' + esc(a.t) + '</div><div class="sub">' + focusTag(a.b) + ' ' + esc(g.statement) + '</div></div></div>').join('');
  return '<section class="card"><h2>Daily checklist <small>' + n + ' of ' + all.length + ' goal steps</small></h2>' +
    chips('focus', 'focus', [['all', 'Everything'], ['deep', 'Deep focus'], ['low', 'Low focus']], ui.focus, 'Focus') +
    (rows || '<p class="empty">' + (all.length ? 'Nothing at this focus level.' : 'Add a small daily action to a goal and it shows up here.') + '</p>') + '</section>';
}

/** Recovery blocks: planned rest after long events and commutes. */
function recoveryCard(rec) {
  const rows = (rec.blocks || []).slice().sort((a, b) => (a.at || '').localeCompare(b.at || '')).map((b) => '<div class="row"><div class="time">' + (b.at ? esc(fmtT(b.at)) : 'Any') + '</div><div class="grow"><div class="t">' + esc(b.t) + '</div><div class="sub">' + (Number(b.min) || 0) + ' minutes, nothing scheduled</div></div><button class="x" data-a="recdel" data-id="' + esc(b.id) + '" aria-label="Remove">×</button></div>').join('');
  return '<section class="card"><h2>Recovery <small>buffer on purpose</small></h2>' + (rows || '<p class="empty">Long event or drive today? Block time after it before you need it.</p>') + '<div class="addrow"><button class="btn" data-a="recadd">Add recovery time</button></div></section>';
}

/** Reusable checklists. They reset every day. */
function listsCard(st, ui, rec) {
  const lists = (st.profile.settings || {}).lists || [];
  const body = lists.map((l) => {
    const n = (l.items || []).filter((i) => rec.done['c:' + l.id + ':' + i.id]).length, open = ui.open === l.id;
    return '<div class="row" data-a="lopen" data-id="' + esc(l.id) + '" aria-expanded="' + open + '"><div class="grow"><div class="t">' + esc(l.n) + '</div></div><div class="sub">' + n + ' of ' + (l.items || []).length + '</div></div>' +
      (open ? '<div class="inset">' + (l.items || []).map((i) => { const k = 'c:' + l.id + ':' + i.id; return '<div class="row">' + ck(rec.done[k], 'Done: ' + i.t, 'lck', k) + '<div class="grow"><div class="t' + (rec.done[k] ? ' done' : '') + '">' + esc(i.t) + '</div></div></div>'; }).join('') + '<div class="addrow"><button class="btn sm" data-a="ledit" data-id="' + esc(l.id) + '">Edit list</button></div></div>' : '');
  }).join('');
  return '<section class="card"><h2>Checklists <small>same steps, no thinking</small></h2>' + (body || '<p class="empty">Turn anything you repeat into a list.</p>') + '<div class="addrow"><button class="btn" data-a="ledit">New checklist</button></div></section>';
}

/** Today screen. */
export function today(st, ui) {
  const now = new Date(), t = L.ymd(now), rec = { done: {}, top4: [], note: '', blocks: [], ...(st.days[t] || {}) };
  const c = L.dayCredit(st, t), pd = L.planDay(st.profile.plan), ph = L.currentPhase(st.profile.plan, t);
  const motto = MOTTOS[Math.floor(now / 864e5) % MOTTOS.length];
  const ws = L.waveStatus(st, t), due = L.dueSoon(st);
  const sched = L.scheduled(st, t), wave = st.profile.wave || 1;
  const locked = sched.filter((h) => !h.info && (h.wave || 1) > wave);
  const edit = (h) => (ui.redit ? '<button class="btn sm" data-a="redit" data-id="' + h.id + '">Edit</button>' : '');

  const rows = sched.filter((h) => h.info || (h.wave || 1) <= wave).map((h) => {
    if (h.info) return '<div class="row"><div class="time">' + esc(fmtT(h.at)) + '</div><div class="grow"><div class="t muted">' + esc(h.label) + '</div></div>' + edit(h) + '</div>';
    const v = rec.done[h.id];
    return '<div class="row">' + ck(v === 'full', 'Done: ' + h.label, 'hfull', h.id) +
      '<div class="time">' + (h.at ? esc(fmtT(h.at)) : 'Any') + '</div><div class="grow"><div class="t' + (v ? ' done' : '') + '">' + esc(h.label) + '</div>' +
      '<div class="sub">' + esc(statN(h.stat)) + ' · +' + h.xp + ' XP' + (h.floor ? ' · Floor: ' + esc(h.floor) : '') + '</div></div>' +
      (h.floor ? '<button class="chip floor" aria-pressed="' + (v === 'floor') + '" data-a="hfloor" data-id="' + h.id + '">Floor</button>' : '') + edit(h) + '</div>';
  }).join('');

  const top = rec.top4.filter((p) => ui.focus === 'all' || p.f === ui.focus);
  const pri = top.map((p) => {
    const g = p.g && st.goals.find((x) => x.id === p.g);
    return '<div class="row">' + ck(p.done, 'Done: ' + p.t, 'ptoggle', p.id) + '<div class="grow"><div class="t' + (p.done ? ' done' : '') + '">' + esc(p.t) + '</div><div class="sub">' + focusTag(p.f) + ' ' + esc(g ? g.statement : statN(p.s)) + ' · +' + XP.top4 + ' XP</div></div><button class="x" data-a="pdel" data-id="' + esc(p.id) + '" aria-label="Remove">×</button></div>';
  }).join('');
  const full = rec.top4.length >= 4, goals = G.byStatus(st, 'active');

  return '<div class="stack">' +
    '<section class="card"><div class="dline">' + esc(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + '</div>' +
    '<div class="motto">' + (pd && pd.n >= 1 && pd.n <= pd.len ? 'Day ' + pd.n + ' of ' + pd.len + (ph ? ' · ' + esc(ph.name) : '') + ' · ' : '') + esc(motto) + '</div>' +
    '<div class="daystat"><span class="pill ' + (c.held ? 'good' : '') + '">' + (c.held ? 'Day held' : c.total ? c.hit + ' of ' + c.total + ' habits' : 'No habits today') + '</span><span class="sub">' + Math.round(c.pct * 100) + '% of today’s XP</span></div>' +
    '<div class="mbar"><span style="width:' + Math.round(c.pct * 100) + '%"></span></div></section>' +
    (L.missedYesterday(st, t) && !c.held ? '<div class="notice">Yesterday slipped. Never miss twice: hit every floor today and the streak starts again.</div>' : '') +
    manifesto(st, ui, t, rec, now) +
    (now.getDay() === 0 ? '<section class="card accent"><h2>Sunday review</h2><p>Look at the quarter, find the 20% that did the work, and make next week easier. About 15 minutes.</p><div class="addrow"><button class="btn pri" data-a="review">Start the review</button></div></section>' : '') +
    (ws.ready ? '<section class="card accent"><h2>Wave ' + ws.next.n + ' is ready</h2><p>You held ' + ws.held + ' of the last 14 days. Next up: ' + esc(ws.next.title) + '.</p><div class="addrow"><button class="btn pri" data-a="wavego">Start wave ' + ws.next.n + '</button></div></section>' : '') +
    '<div class="grid2">' + actionsCard(st, ui, rec) +
    '<section class="card"><h2>Top 4 <small>' + rec.top4.filter((p) => p.done).length + ' of 4 done</small></h2>' + (pri || '<p class="empty">' + (rec.top4.length ? 'Nothing at this focus level.' : 'Pick the four things that matter today. Nothing else counts.') + '</p>') +
    (full ? '' : '<form class="addrow" id="padd"><input id="pi" maxlength="120" placeholder="What is one of your 4 things?" aria-label="New priority"><select id="ps" aria-label="Counts toward">' +
      (goals.length ? '<optgroup label="Toward a big goal">' + options(goals.map((g) => ['g:' + g.id, g.statement])) + '</optgroup>' : '') + '<optgroup label="Or a stat">' + options(STATS.map((s) => [s.k, s.n])) + '</optgroup></select>' +
      '<select id="pf" aria-label="Focus needed">' + options([['deep', 'Deep focus'], ['low', 'Low focus']]) + '</select><button class="btn pri" type="submit">Add</button></form><div class="addrow"><button class="btn" data-a="pquest">Pull from Now quests</button></div>') + '</section></div>' +
    '<section class="card"><h2>Habits and schedule <small>wave ' + wave + '</small></h2>' + (rows || '<p class="empty">No routine for today.</p>') +
    (locked.length ? '<p class="sub lockline">Coming in later waves: ' + esc(locked.map((h) => h.label).join(', ')) + '</p>' : '') +
    '<div class="addrow"><button class="btn" data-a="redittog">' + (ui.redit ? 'Done editing' : 'Edit routine') + '</button>' + (ui.redit ? '<button class="btn" data-a="radd">Add item</button>' : '') + '</div></section>' +
    '<div class="grid2">' + listsCard(st, ui, rec) + recoveryCard(rec) + '</div>' +
    (due.length ? '<section class="card"><h2>Bills due soon</h2>' + due.slice(0, 4).map((x) => '<div class="row" data-a="bopen" data-id="' + x.b.id + '"><div class="grow"><div class="t">' + esc(x.b.name) + '</div><div class="sub ' + (x.nd.days < 0 ? 'bad' : '') + '">' + esc(dueText(x.nd)) + '</div></div><div class="amt">' + money(x.b.amount) + '</div></div>').join('') + '</section>' : '') +
    '<section class="card"><h2>One line for today</h2><textarea id="dn" rows="2" maxlength="400" placeholder="Win, lesson, or what got in the way">' + esc(rec.note || '') + '</textarea></section></div>';
}

/* ---------------- Goals ---------------- */

/** Filter bar shared by Goals and Notes. `extra` adds chips above it. */
function filterBar(f, a, searchId, ph, extra = '') {
  return '<section class="card">' + extra + chips(a, 'space', [['all', 'All'], ...SPACES.map((x) => [x.k, x.n])], f.space, 'Personal or business') +
    '<div class="frow"><select id="' + searchId + '_area" data-ff="' + a + '" data-k="area" aria-label="Area">' + options([['all', 'Every area'], ...AREAS.map((x) => [x.k, x.n])], f.area) + '</select>' +
    (a === 'gfilter' ? '<select data-ff="' + a + '" data-k="horizon" aria-label="Time frame">' + options([['all', 'Any time frame'], ...HORIZONS.map((x) => [x.k, x.n])], f.horizon) + '</select>' : '') + '</div>' +
    '<input id="' + searchId + '" type="search" value="' + esc(f.q || '') + '" placeholder="' + esc(ph) + '" aria-label="Search"></section>';
}

/** The part of Goals that changes while typing in search. */
export function goalList(st, ui) {
  const f = ui.gf, list = (s) => G.byStatus(st, s).filter((g) => G.match(g, f));
  const card = (g) => {
    const m = G.nextMilestone(g), a = G.audit(g), ok = a.filter((x) => x.ok).length;
    return '<section class="card goalcard" data-a="gopen" data-id="' + g.id + '"><div class="tag">' + esc(g.space) + ' · ' + esc(nameOf(AREAS, g.area)) + ' · ' + esc(nameOf(HORIZONS, g.horizon)) + '</div><div class="gst">' + esc(g.statement) + '</div>' + goalBar(st, g) +
      (m ? '<div class="next"><span class="tag">Next milestone' + (m.due ? ' · ' + fmtD(m.due) : '') + '</span><div class="t">' + esc(m.t) + '</div>' + (m.chunks || []).map((c) => '<div class="chunk">' + ck(c.d, 'Done: ' + c.t, 'gchunk', g.id, ' data-m="' + esc(m.id) + '" data-t="' + esc(c.id) + '"') + '<span class="' + (c.d ? 'done' : '') + '">' + esc(c.t) + '</span></div>').join('') + '</div>' : '') +
      (ok < a.length ? '<p class="sub">Goal audit: ' + ok + ' of ' + a.length + '. Missing: ' + esc(a.filter((x) => !x.ok).map((x) => x.t.toLowerCase()).join(', ')) + '.</p>' : '') + '</section>';
  };
  const small = (g) => '<div class="row" data-a="gopen" data-id="' + g.id + '"><div class="grow"><div class="t">' + esc(g.statement) + '</div><div class="sub">' + esc(g.space) + ' · ' + esc(nameOf(AREAS, g.area)) + ' · ' + esc(nameOf(HORIZONS, g.horizon)) + (g.deadline ? ' · by ' + fmtD(g.deadline) : '') + '</div></div>' + (g.status === 'done' || g.status === 'dropped' ? '<span class="pill ' + (g.status === 'done' ? 'good' : '') + '">' + esc(nameOf(GSTATUS, g.status)) + '</span>' : '<button class="btn sm" data-a="gmove" data-id="' + g.id + '" data-to="' + (g.status === 'new' ? 'upcoming' : 'active') + '">' + (g.status === 'new' ? 'Move up' : 'Make it a big goal') + '</button>') + '</div>';
  const act = list('active'), up = list('upcoming'), nw = list('new'), dn = [...list('done'), ...list('dropped')];
  const none = '<p class="empty">Nothing here with this filter.</p>', filtered = f.space !== 'all' || f.area !== 'all' || f.horizon !== 'all' || f.q;
  return '<h2 class="sec">Big goals <small>look at these daily</small></h2>' + (G.byStatus(st, 'active').length > MAX_ACTIVE ? '<div class="notice">You have more than ' + MAX_ACTIVE + ' big goals. Move one to Upcoming so the rest get done.</div>' : '') +
    (act.length ? '<div class="grid2">' + act.map(card).join('') + '</div>' : '<section class="card">' + none + '</section>') +
    '<div class="grid2"><section class="card"><h2>Upcoming <small>' + up.length + '</small></h2>' + (up.map(small).join('') || (filtered ? none : '<p class="empty">Goals waiting for a spot in the big four.</p>')) + '</section>' +
    '<section class="card"><h2>New goals <small>' + nw.length + '</small></h2>' + (nw.map(small).join('') || (filtered ? none : '<p class="empty">Drop ideas here. Decide on them Sunday.</p>')) + '<form class="addrow" id="gquick"><input id="gqi" maxlength="160" placeholder="A new goal in one plain sentence" aria-label="New goal"><button class="btn pri" type="submit">Add</button></form></section></div>' +
    (dn.length ? '<section class="card"><h2>Finished <small>' + dn.length + '</small></h2>' + dn.map(small).join('') + '</section>' : '');
}

/** Goals screen: the filter and list, or one goal's page. */
export function goals(st, ui) {
  const g = ui.goal && st.goals.find((x) => x.id === ui.goal);
  if (g) return goalPage(st, ui, g);
  return '<div class="stack">' + filterBar(ui.gf, 'gfilter', 'gq', 'Search goals, milestones and obstacles') + '<div class="stack" id="glist">' + goalList(st, ui) + '</div></div>';
}

/** One goal: story, bar, audit, milestones and chunks, actions, obstacles. */
function goalPage(st, ui, g) {
  const audit = G.audit(g), ok = audit.filter((x) => x.ok).length, id = ' data-g="' + g.id + '"', t = L.todayStr();
  const ms = (g.milestones || []).map((m) => '<div class="ms' + (m.d ? ' past' : '') + '"><div class="row">' + ck(m.d, 'Milestone done: ' + m.t, 'gms', g.id, ' data-m="' + esc(m.id) + '"') + '<div class="grow" data-a="gmsedit" data-id="' + g.id + '" data-m="' + esc(m.id) + '"><div class="t' + (m.d ? ' done' : '') + '">' + esc(m.t) + '</div><div class="sub ' + (!m.d && m.due && m.due < t ? 'bad' : '') + '">' + (m.due ? (!m.d && m.due < t ? 'Late · was due ' : 'By ') + fmtD(m.due) : 'No date') + '</div></div>' + (m.d ? '' : '<button class="btn sm" data-a="toweek"' + id + ' data-t="' + esc(m.t) + '">This week</button>') + '</div>' +
    '<div class="inset">' + (m.chunks || []).map((c) => '<div class="chunk">' + ck(c.d, 'Done: ' + c.t, 'gchunk', g.id, ' data-m="' + esc(m.id) + '" data-t="' + esc(c.id) + '"') + '<span class="grow ' + (c.d ? 'done' : '') + '">' + esc(c.t) + '</span>' + (c.d || m.d ? '' : '<button class="btn sm" data-a="today4"' + id + ' data-t="' + esc(c.t) + '">Today</button>') + '</div>').join('') + (m.d ? '' : '<button class="link" data-a="gchunkadd" data-id="' + g.id + '" data-m="' + esc(m.id) + '">+ Break it down</button>') + '</div></div>').join('');
  const acts = (g.daily || []).map((a) => '<div class="row"><div class="grow"><div class="t">' + esc(a.t) + '</div><div class="sub">' + focusTag(a.b) + '</div></div><button class="x" data-a="gactdel" data-id="' + g.id + '" data-t="' + esc(a.id) + '" aria-label="Remove">×</button></div>').join('');
  const obs = (g.obstacles || []).map((o) => '<div class="ob" ><div data-a="gobedit" data-id="' + g.id + '" data-t="' + esc(o.id) + '" class="obt"><div class="tag">Obstacle</div><div class="t">' + esc(o.o) + '</div><div class="tag plan">Plan</div><div>' + (o.p ? esc(o.p) : '<span class="warn">No plan yet. Tap to add one.</span>') + '</div></div>' + (o.p ? '<div class="addrow"><button class="btn sm" data-a="toweek"' + id + ' data-t="' + esc(o.p) + '">Put it in this week</button><button class="btn sm" data-a="today4"' + id + ' data-t="' + esc(o.p) + '">Add to today</button><button class="btn sm" data-a="todaily"' + id + ' data-t="' + esc(o.p) + '">Make it daily</button></div>' : '') + '</div>').join('');
  const notes = st.notes.filter((n) => n.goal_id === g.id && n.state !== 'archived').map((n) => noteRow(st, n)).join('');
  return '<div class="stack"><div><button class="link" data-a="gback">‹ All goals</button></div>' +
    '<section class="card"><div class="tag">' + esc(g.space) + ' · ' + esc(nameOf(AREAS, g.area)) + ' · ' + esc(nameOf(HORIZONS, g.horizon)) + (g.deadline ? ' · by ' + esc(L.parseYmd(g.deadline).toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })) : '') + '</div><h1 class="gtitle">' + esc(g.statement) + '</h1>' + goalBar(st, g) + (g.why ? '<p class="sub why">Why: ' + esc(g.why) + '</p>' : '') +
    '<div class="addrow"><button class="btn" data-a="gedit" data-id="' + g.id + '">Edit goal</button>' + (g.mode === 'count' ? '<button class="btn pri" data-a="gcount" data-id="' + g.id + '">Update the count</button>' : '') + (g.status === 'active' ? '<button class="btn" data-a="gdone" data-id="' + g.id + '">Goal reached</button>' : '') + '</div>' +
    '<div class="addrow"><label class="sub inl">Status color <select data-gf="health" data-id="' + g.id + '" aria-label="Status color">' + options([['auto', 'Work it out for me'], ...HEALTH.map((h) => [h.k, h.n])], g.health) + '</select></label><label class="sub inl">List <select data-gf="status" data-id="' + g.id + '" aria-label="List">' + options(GSTATUS.map((s) => [s.k, s.n]), g.status) + '</select></label></div></section>' +
    '<section class="card story"><h2>It’s done <small>read it like it already happened</small></h2>' + (g.story ? '<p class="body">' + esc(g.story) + '</p>' : '<p class="empty">Write the day you finished, as if it just happened: where you are, who’s there, what changed.</p>') + '<div class="addrow"><button class="btn" data-a="gstory" data-id="' + g.id + '">' + (g.story ? 'Edit the story' : 'Write the story') + '</button></div></section>' +
    '<section class="card"><h2>Milestones <small>broken into chunks</small></h2>' + (ms || '<p class="empty">What are the 3 to 5 big steps?</p>') + '<div class="addrow"><button class="btn pri" data-a="gmsedit" data-id="' + g.id + '">Add milestone</button></div></section>' +
    '<div class="grid2"><section class="card"><h2>Small daily steps</h2>' + (acts || '<p class="empty">One tiny thing, small enough to do on a bad day.</p>') + '<form class="addrow" id="gactadd" data-id="' + g.id + '"><input id="gai" maxlength="140" placeholder="A step that takes 15 minutes or less" aria-label="New daily step"><select id="gab" aria-label="Focus needed">' + options([['deep', 'Deep focus'], ['low', 'Low focus']]) + '</select><button class="btn" type="submit">Add</button></form></section>' +
    '<section class="card"><h2>What could stop me</h2>' + (obs || '<p class="empty">Name the one or two main ones. Skip the small stuff.</p>') + '<div class="addrow"><button class="btn" data-a="gobedit" data-id="' + g.id + '">Add obstacle and plan</button></div></section></div>' +
    '<div class="grid2"><section class="card"><h2>What I’ll give up</h2>' + (g.give_up ? '<p class="body">' + esc(g.give_up) + '</p>' : '<p class="empty">Which habit has to go for this to happen? Add it in Edit goal.</p>') + '</section>' +
    '<section class="card"><h2>Goal audit <small>' + ok + ' of ' + audit.length + '</small></h2><ul class="audit">' + audit.map((a) => '<li class="' + (a.ok ? 'ok' : 'no') + '"><b aria-hidden="true">' + (a.ok ? '✓' : '○') + '</b> ' + esc(a.t) + '<span class="vh">' + (a.ok ? ' (yes)' : ' (missing)') + '</span></li>').join('') + '</ul></section></div>' +
    '<section class="card"><h2>Notes on this goal</h2>' + (notes || '<p class="empty">No notes yet.</p>') + '<form class="addrow" id="nadd" data-goal="' + g.id + '"><input id="ni" maxlength="2000" placeholder="Add a note. It’s dated for you." aria-label="New note"><button class="btn" type="submit">Add</button></form></section></div>';
}

/* ---------------- Notes ---------------- */

/** One raw note with its buttons. */
function noteRow(st, n) {
  const g = n.goal_id && st.goals.find((x) => x.id === n.goal_id);
  return '<div class="note"><div class="tag">' + esc(L.parseYmd(String(n.noted_on)).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })) + ' · ' + esc(nameOf(NSTATES, n.state)) + (n.area ? ' · ' + esc(nameOf(AREAS, n.area)) : '') + '</div><div class="body">' + esc(n.body) + '</div>' + (g ? '<div class="sub">Goal: ' + esc(g.statement) + '</div>' : '') +
    '<div class="addrow">' + (n.state !== 'in_plan' ? '<button class="btn sm pri" data-a="nplan" data-id="' + n.id + '">Put in the plan</button>' : '') + (n.state !== 'archived' ? '<button class="btn sm" data-a="nstate" data-id="' + n.id + '" data-to="archived">Archive</button>' : '') + (n.state !== 'unsorted' ? '<button class="btn sm" data-a="nstate" data-id="' + n.id + '" data-to="unsorted">Back to unsorted</button>' : '') + '<button class="btn sm" data-a="nedit" data-id="' + n.id + '">Edit</button></div></div>';
}

/** The part of Notes that changes while typing in search. */
export function noteList(st, ui) {
  const f = ui.nf, spaceOf = (n) => (st.goals.find((g) => g.id === n.goal_id) || {}).space;
  const list = st.notes.filter((n) => G.match({ ...n, space: spaceOf(n) }, f)).sort((a, b) => String(b.noted_on).localeCompare(String(a.noted_on)));
  // Long lists slow phones down; search or a filter reaches the rest.
  return '<section class="card"><h2>' + esc(f.state === 'all' ? 'All notes' : nameOf(NSTATES, f.state)) + ' <small>' + list.length + '</small></h2>' + (list.slice(0, 100).map((n) => noteRow(st, n)).join('') || '<p class="empty">Nothing here.</p>') + (list.length > 100 ? '<p class="sub">Showing the newest 100. Search to find older ones.</p>' : '') + '</section>';
}

/** Notes screen. */
export function notes(st, ui) {
  const n = (k) => st.notes.filter((x) => x.state === k).length;
  return '<div class="stack"><section class="card"><h2>Drop a note</h2><form id="nbulk"><textarea id="nb" rows="3" placeholder="Messy is fine. Get it out of your head." aria-label="New note"></textarea><div class="addrow"><input id="nd" type="date" class="datein" value="' + L.todayStr() + '" aria-label="Date of the note"><label class="inl sub"><input type="checkbox" id="nsplit"> Each line is its own note</label><span class="sp"></span><button class="btn pri" type="submit">Save</button></div></form></section>' +
    filterBar(ui.nf, 'nfilter', 'nq', 'Search every note', chips('nfilter', 'state', [...NSTATES.map((x) => [x.k, x.n + ' ' + n(x.k)]), ['all', 'All']], ui.nf.state, 'Note state')) +
    '<div id="nlist">' + noteList(st, ui) + '</div></div>';
}

/* ---------------- World ---------------- */

/** World screen: the whole picture on one page. */
export function world(st) {
  const t = L.todayStr(), goals = G.byStatus(st, 'active'), on = goals.filter((g) => G.health(st, g) === 'green').length;
  let held = 0; for (let i = 0; i < 7; i++) if (L.dayCredit(st, L.addDays(t, -i)).held) held++;
  const tile = (label, v, sub = '') => '<div class="tile"><span>' + esc(label) + '</span><b>' + esc(v) + '</b>' + (sub ? '<span>' + esc(sub) + '</span>' : '') + '</div>';
  const nums = METRICS.map((m) => {
    const h = st.metrics.filter((r) => r.metric === m.k).sort((a, b) => String(b.measured_on).localeCompare(String(a.measured_on)));
    if (!h.length) return '';
    const f = (v) => (m.unit === '$' ? money(v) : Number(v).toLocaleString('en-US') + (m.unit === '%' ? '%' : m.unit ? ' ' + m.unit : ''));
    const d = h[1] ? Math.round((h[0].value - h[1].value) * 100) / 100 : null;
    return tile(m.n, f(h[0].value), fmtD(String(h[0].measured_on)) + (d == null ? '' : d === 0 ? ' · no change' : ' · ' + (d > 0 ? 'up ' : 'down ') + (m.unit === '%' ? plural(Math.abs(d), 'point', 'points') : f(Math.abs(d)))));
  }).join('');
  const eff = G.effort(st), sum = eff.reduce((a, x) => a + x.c, 0), mx = Math.max(1, ...eff.map((x) => x.c));
  const cold = eff.filter((x) => !x.c);
  const ch = G.changes(st), up = G.upcoming(st);
  const biz = st.bills.reduce((a, b) => a + L.bizPart(b), 0), paid = L.paidInMonth(st, t.slice(0, 7));
  const revs = Object.keys(st.weeks).filter((k) => Object.values(st.weeks[k].review || {}).some(Boolean)).sort().reverse();
  const R = [['keep', 'The 20% that did the work'], ['cut', 'Cut'], ['easier', 'Make it easier'], ['space', 'Set up the room'], ['rule', 'New rule']];
  return '<div class="stack"><div class="tiles">' + tile('Goals on track', on + ' of ' + goals.length) + tile('Days held', held + ' of 7', 'streak ' + L.streak(st)) + tile('Days logged', G.daysLogged(st) + ' of 7') + tile('Overall level', String(L.snapshot(st).L)) + '</div>' +
    '<section class="card"><h2>Goals</h2>' + (goals.map((g) => goalRow(st, g)).join('') || '<p class="empty">No big goals yet.</p>') + '</section>' +
    '<section class="card"><h2>Key numbers</h2><div class="tiles">' + nums + tile('Debt paid this month', money(paid)) + tile('Business bills a month', money(biz)) + '</div><div class="addrow"><button class="btn pri" data-a="mlog">Log a number</button></div></section>' +
    '<div class="grid2"><section class="card"><h2>80/20 <small>where the last 14 days went</small></h2>' +
    (sum ? eff.map((x) => '<div class="eff"><div class="efft"><span>' + esc(x.g.statement) + '</span><b>' + x.c + '</b></div><div class="bar"><span style="width:' + Math.round(x.c / mx * 100) + '%"></span></div></div>').join('') + '<p class="sub">' + Math.round(eff[0].c / sum * 100) + '% of your goal steps went to one goal.' + (cold.length ? ' No steps on: ' + esc(cold.map((x) => x.g.statement.replace(/\.$/, '')).join('; ')) + '.' : '') + '</p>' : '<p class="empty">Check off goal steps on Today and this shows which goals get your effort.</p>') +
    '<div class="addrow"><button class="btn" data-a="review">Do the weekly review</button></div></section>' +
    '<section class="card"><h2>What changed <small>last 7 days</small></h2>' + (ch.map((x) => '<div class="row"><div class="time">' + fmtD(x.date) + '</div><div class="grow t">' + esc(x.t) + '</div></div>').join('') || '<p class="empty">Nothing finished in the last 7 days.</p>') + '</section></div>' +
    '<section class="card"><h2>Coming up <small>next 30 days</small></h2>' + (up.slice(0, 12).map((x) => '<div class="row" data-a="' + (x.bill ? 'bopen' : 'gopen') + '" data-id="' + (x.bill || x.goal) + '"><div class="time ' + (x.date < t ? 'bad' : '') + '">' + fmtD(x.date) + '</div><div class="grow"><div class="t">' + esc(x.t) + '</div><div class="sub">' + esc(x.sub) + (x.date < t ? ' · late' : '') + '</div></div></div>').join('') || '<p class="empty">Nothing dated in the next 30 days.</p>') + '</section>' +
    (revs.length ? '<section class="card"><h2>Past reviews</h2>' + revs.slice(0, 4).map((k) => '<div class="note"><div class="tag">Week of ' + fmtD(k) + '</div>' + R.filter(([r]) => st.weeks[k].review[r]).map(([r, n]) => '<div class="sub"><b>' + n + ':</b> ' + esc(st.weeks[k].review[r]) + '</div>').join('') + '</div>').join('') + '</section>' : '') + '</div>';
}

/** Quarter goals at the top of the weekly review. */
export const reviewIntro = (st) => '<div class="revgoals">' + (G.byStatus(st, 'active').map((g) => '<div class="goal"><div class="gst">' + esc(g.statement) + '</div>' + goalBar(st, g) + '</div>').join('') || '<p class="empty">No big goals yet.</p>') + '</div>';
