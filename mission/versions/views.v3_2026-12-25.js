/**
 * =========================================================================
 * views.js — HTML for every screen
 * =========================================================================
 * PURPOSE
 *   Turns state into markup. No saving and no event wiring here: buttons
 *   carry data-a="action" and data-id, and app.js handles them.
 *
 * SAFETY
 *   Everything that came from the database goes through esc() before it
 *   joins the HTML. Numbers are formatted, never inserted raw.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version: Today, Plan, Hero, Quests, Money,
 *                   sign-in.
 *   v2  2026-12-04  Coach log on Plan shows reviews and notes plus only the
 *                   newest daily check-in, so reviews aren't buried.
 *   v3  2026-12-04  Analytics: paycheck split card and a Unywebs earnings
 *                   table (per product) replace the single-price calculator.
 * =========================================================================
 */
import { STATS, THEMES, PHASES, BUCKETS, FREQS, METRICS, XP, LEVEL_DIV, MOTTOS, DEFAULT_COOL_DAYS, DEFAULT_SUB_PRICE } from './config.js';
import * as L from './logic.js';

/* ---------------- formatting ---------------- */

/** Escape text for HTML. */
export const esc = (s) => String(s == null ? '' : s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
/** $1,234 or $11.99; an em dash for unknown. */
export function money(n) {
  if (n == null || isNaN(n)) return '—';
  const r = Math.round(n * 100) / 100;
  return '$' + r.toLocaleString('en-US', { minimumFractionDigits: r % 1 ? 2 : 0, maximumFractionDigits: 2 });
}
/** '06:25' -> '6:25 AM'; on-the-hour times drop ':00'. */
export function fmtT(t) {
  if (!t) return '';
  const [h, m] = t.split(':').map(Number);
  return (h % 12 || 12) + (m ? ':' + L.pad(m) : '') + (h < 12 ? ' AM' : ' PM');
}
/** 'YYYY-MM-DD' or Date -> 'Dec 7'. */
export const fmtD = (d) => (typeof d === 'string' ? L.parseYmd(d) : d).toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
const statN = (k) => (STATS.find((s) => s.k === k) || { n: k }).n;
const themeN = (k) => (THEMES.find((t) => t.k === k) || { n: k }).n;
const CK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3 8.5l3.2 3L13 4.5"/></svg>';
const plural = (n, one, many) => n + ' ' + (n === 1 ? one : many);

/* ---------------- chrome ---------------- */

/** Header: streak, rank, level. */
export function header(st) {
  const s = L.snapshot(st), lo = L.xpForLevel(s.L, LEVEL_DIV.overall), hi = L.xpForLevel(s.L + 1, LEVEL_DIV.overall);
  const pct = Math.round((s.total - lo) / (hi - lo) * 100);
  return '<div class="streak">' + L.streak(st) + '<small>streak</small></div>' +
    '<div class="lvl"><div><small>' + esc(L.rankFor(s.L)) + '</small><div class="xpbar"><span style="width:' + pct + '%"></span></div></div><b aria-label="Level ' + s.L + '">' + s.L + '</b></div>' +
    '<button class="iconbtn" data-a="menu" aria-label="Menu"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="4" cy="10" r="1.7"/><circle cx="10" cy="10" r="1.7"/><circle cx="16" cy="10" r="1.7"/></svg></button>';
}

export const TABS = [['today', 'Today'], ['plan', 'Plan'], ['hero', 'Hero'], ['quests', 'Quests'], ['money', 'Money']];
/** Tab bar (top on desktop, bottom on phones). */
export const tabs = (active) => TABS.map(([k, n]) => '<button role="tab" aria-selected="' + (active === k) + '" data-a="tab" data-id="' + k + '">' + n + '</button>').join('');

/** Sign-in screen. */
export function signIn(err, busy) {
  return '<div class="signin"><div class="brand big">Mission <i>Control</i></div><p class="motto">Raise your floor. Raise your ceiling.</p>' +
    '<form id="signin" class="card"><div class="fld"><label for="em">Email</label><input id="em" type="email" autocomplete="username" required></div>' +
    '<div class="fld"><label for="pw">Password</label><input id="pw" type="password" autocomplete="current-password" required></div>' +
    (err ? '<p class="bad" role="alert">' + esc(err) + '</p>' : '') +
    '<button class="btn pri wide" type="submit"' + (busy ? ' disabled' : '') + '>' + (busy ? 'Signing in…' : 'Sign in') + '</button>' +
    '<p class="sub">Use the same email and password as PingPath and Circuit Book.</p></form></div>';
}

/* ---------------- Today ---------------- */

/** Today screen. */
export function today(st, ui) {
  const now = new Date(), t = L.ymd(now), rec = st.days[t] || { done: {}, top4: [], note: '' };
  const c = L.dayCredit(st, t), pd = L.planDay(st.profile.plan), ph = L.currentPhase(st.profile.plan, t);
  const motto = MOTTOS[Math.floor(now / 864e5) % MOTTOS.length];
  const ws = L.waveStatus(st, t), due = L.dueSoon(st);
  const sched = L.scheduled(st, t), wave = st.profile.wave || 1;
  const locked = sched.filter((h) => !h.info && (h.wave || 1) > wave);

  const rows = sched.filter((h) => h.info || (h.wave || 1) <= wave).map((h) => {
    if (h.info) return '<div class="row"><div class="time">' + esc(fmtT(h.at)) + '</div><div class="grow"><div class="t muted">' + esc(h.label) + '</div></div>' + (ui.redit ? '<button class="btn sm" data-a="redit" data-id="' + h.id + '">Edit</button>' : '') + '</div>';
    const v = rec.done[h.id];
    return '<div class="row"><button class="ck" aria-pressed="' + (v === 'full') + '" aria-label="Done: ' + esc(h.label) + '" data-a="hfull" data-id="' + h.id + '">' + CK + '</button>' +
      '<div class="time">' + (h.at ? esc(fmtT(h.at)) : 'Any') + '</div><div class="grow"><div class="t' + (v ? ' done' : '') + '">' + esc(h.label) + '</div>' +
      '<div class="sub">' + esc(statN(h.stat)) + ' · +' + h.xp + ' XP' + (h.floor ? ' · Floor: ' + esc(h.floor) : '') + '</div></div>' +
      (h.floor ? '<button class="chip floor" aria-pressed="' + (v === 'floor') + '" data-a="hfloor" data-id="' + h.id + '">Floor</button>' : '') +
      (ui.redit ? '<button class="btn sm" data-a="redit" data-id="' + h.id + '">Edit</button>' : '') + '</div>';
  }).join('');

  const pri = (rec.top4 || []).map((p) => '<div class="row"><button class="ck" aria-pressed="' + !!p.done + '" aria-label="Done: ' + esc(p.t) + '" data-a="ptoggle" data-id="' + esc(p.id) + '">' + CK + '</button><div class="grow"><div class="t' + (p.done ? ' done' : '') + '">' + esc(p.t) + '</div><div class="sub">' + esc(statN(p.s)) + ' · +' + XP.top4 + ' XP' + (p.q ? ' · from a quest' : '') + '</div></div><button class="x" data-a="pdel" data-id="' + esc(p.id) + '" aria-label="Remove">×</button></div>').join('');
  const full = (rec.top4 || []).length >= 4;

  return '<div class="stack">' +
    '<section class="card"><div class="dline">' + esc(now.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })) + '</div>' +
    '<div class="motto">' + (pd && pd.n >= 1 && pd.n <= pd.len ? 'Day ' + pd.n + ' of ' + pd.len + (ph ? ' · ' + esc(ph.name) : '') + ' · ' : '') + esc(motto) + '</div>' +
    '<div class="daystat"><span class="pill ' + (c.held ? 'good' : '') + '">' + (c.held ? 'Day held' : c.total ? c.hit + ' of ' + c.total + ' habits' : 'No habits today') + '</span><span class="sub">' + Math.round(c.pct * 100) + '% of today’s XP</span></div>' +
    '<div class="mbar"><span style="width:' + Math.round(c.pct * 100) + '%"></span></div></section>' +
    (L.missedYesterday(st, t) && !c.held ? '<div class="notice">Yesterday slipped. Never miss twice: hit every floor today and the streak starts again.</div>' : '') +
    (ws.ready ? '<section class="card accent"><h2>Wave ' + ws.next.n + ' is ready</h2><p>You held ' + ws.held + ' of the last 14 days. Next up: ' + esc(ws.next.title) + '.</p><div class="addrow"><button class="btn pri" data-a="wavego">Start wave ' + ws.next.n + '</button></div></section>' : '') +
    (due.length ? '<section class="card"><h2>Bills due soon</h2>' + due.slice(0, 4).map((x) => '<div class="row" data-a="bopen" data-id="' + x.b.id + '"><div class="grow"><div class="t">' + esc(x.b.name) + '</div><div class="sub ' + (x.nd.days < 0 ? 'bad' : '') + '">' + esc(dueText(x.nd)) + '</div></div><div class="amt">' + money(x.b.amount) + '</div></div>').join('') + '</section>' : '') +
    '<div class="grid2"><section class="card"><h2>Top 4 <small>' + (rec.top4 || []).filter((p) => p.done).length + ' of 4 done</small></h2>' + (pri || '<p class="empty">Pick the four things that matter today. Nothing else counts.</p>') +
    (full ? '' : '<form class="addrow" id="padd"><input id="pi" maxlength="120" placeholder="What is one of your 4 things?" aria-label="New priority"><select id="ps" aria-label="Stat">' + STATS.map((s) => '<option value="' + s.k + '">' + esc(s.n) + '</option>').join('') + '</select><button class="btn pri" type="submit">Add</button></form><div class="addrow"><button class="btn" data-a="pquest">Pull from Now quests</button></div>') + '</section>' +
    '<section class="card"><h2>Routine <small>wave ' + wave + '</small></h2>' + (rows || '<p class="empty">No routine for today.</p>') +
    (locked.length ? '<p class="sub lockline">Coming in later waves: ' + esc(locked.map((h) => h.label).join(', ')) + '</p>' : '') +
    '<div class="addrow"><button class="btn" data-a="redittog">' + (ui.redit ? 'Done editing' : 'Edit routine') + '</button>' + (ui.redit ? '<button class="btn" data-a="radd">Add item</button>' : '') + '</div></section></div>' +
    '<section class="card"><h2>One line for today</h2><textarea id="dn" rows="2" maxlength="400" placeholder="Win, lesson, or what got in the way">' + esc(rec.note || '') + '</textarea></section></div>';
}

/* ---------------- Plan ---------------- */

/** Plan screen: the 90-day plan, waves, targets, numbers, accountability, coach log. */
export function plan(st) {
  const p = st.profile.plan || {}, t = L.todayStr(), pd = L.planDay(p, t), ph = L.currentPhase(p, t), ws = L.waveStatus(st, t);
  if (!p.phases) return '<div class="card"><h2>Plan</h2><p class="empty">Your plan hasn’t been loaded yet. Ask Claude to load it.</p></div>';
  const pct = pd ? Math.max(0, Math.min(100, Math.round(pd.n / pd.len * 100))) : 0;
  const phases = p.phases.map((x) => {
    const now = ph && ph.name === x.name, past = t > x.end;
    return '<div class="phase' + (now ? ' now' : '') + (past ? ' past' : '') + '"><div class="ph-h"><b>' + esc(x.name) + '</b><span class="sub">' + fmtD(x.start) + ' – ' + fmtD(x.end) + '</span>' + (now ? '<span class="pill b">Now</span>' : past ? '<span class="pill">Done</span>' : '') + '</div><ul>' + (x.focus || []).map((f) => '<li>' + esc(f) + '</li>').join('') + '</ul></div>';
  }).join('');
  const waves = (p.waves || []).map((w) => {
    const on = w.n <= ws.wave;
    const items = st.routine.filter((h) => !h.info && (h.wave || 1) === w.n).map((h) => h.label);
    return '<div class="row"><span class="wnum' + (on ? ' on' : '') + '">' + w.n + '</span><div class="grow"><div class="t">' + esc(w.title) + '</div><div class="sub">' + (on ? 'Active' : 'Earliest ' + fmtD(w.start)) + (items.length ? ' · ' + esc(items.join(', ')) : '') + '</div></div></div>';
  }).join('');
  const wn = ws.next;
  const waveNote = !wn ? '<p class="sub">Every wave is active. Keep the floor.</p>' :
    '<div class="meter"><div class="mt"><span>Held ' + ws.held + ' of the last 14 days</span><span>Wave ' + wn.n + ' needs ' + ws.need + '</span></div><div class="mbar"><span style="width:' + Math.min(100, Math.round(ws.held / ws.need * 100)) + '%"></span></div></div>' +
    '<p class="sub" style="margin-top:8px">' + (ws.ready ? 'Ready.' : !ws.dateOk ? 'Opens ' + fmtD(wn.start) + ' if the days are held.' : 'Hold ' + (ws.need - ws.held) + ' more ' + (ws.need - ws.held === 1 ? 'day' : 'days') + ' to open it.') + '</p>' +
    (ws.ready ? '<div class="addrow"><button class="btn pri" data-a="wavego">Start wave ' + wn.n + '</button></div>' : '');
  const targets = (p.targets || []).map((x) => '<div class="row"><button class="ck" aria-pressed="' + !!x.done + '" aria-label="Target reached" data-a="tgt" data-id="' + esc(x.id) + '">' + CK + '</button><div class="grow"><div class="t' + (x.done ? ' done' : '') + '">' + esc(x.t) + '</div></div></div>').join('');
  const nums = METRICS.map((m) => {
    const hist = st.metrics.filter((r) => r.metric === m.k).sort((a, b) => String(b.measured_on).localeCompare(String(a.measured_on)));
    const v = hist[0];
    const show = (r) => (m.unit === '$' ? money(r.value) : Number(r.value).toLocaleString('en-US') + (m.unit ? ' ' + m.unit : ''));
    return '<div class="tile"><span>' + esc(m.n) + '</span><b>' + (v ? esc(show(v)) : '—') + '</b><span>' + (v ? fmtD(String(v.measured_on)) + (hist[1] ? ' · was ' + esc(show(hist[1])) : '') : 'Not logged') + '</span></div>';
  }).join('');
  const partner = (st.profile.settings || {}).partner || '';
  const line = L.weeklyLine(st, t);
  // Check-ins arrive twice a day; keep reviews and notes visible and show only the newest check-in.
  const latestDaily = st.coach.find((c) => c.kind === 'daily');
  const coachShown = st.coach.filter((c) => c.kind !== 'daily' || c === latestDaily).slice(0, 12);
  const coach = coachShown.map((c) => '<div class="row"><div class="grow"><div class="t">' + esc(c.title || ({ weekly: 'Weekly review', daily: 'Check-in', monthly: 'Monthly review', note: 'Note' }[c.kind])) + ' <span class="sub">' + esc(new Date(c.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</span></div><div class="body">' + esc(c.body) + '</div></div></div>').join('');
  return '<div class="stack">' +
    '<section class="card"><div class="tag">The sprint</div><div class="dline">' + (pd ? (pd.n < 1 ? 'Starts ' + fmtD(p.start) : pd.n > pd.len ? 'Sprint complete' : 'Day ' + pd.n + ' of ' + pd.len) : '') + '</div>' +
    '<div class="motto">' + (ph ? esc(ph.name) + ' · ' : '') + 'Ends ' + esc(L.parseYmd(p.end).toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric' })) + '</div><div class="mbar" style="margin-top:12px"><span style="width:' + pct + '%"></span></div></section>' +
    '<section class="card"><h2>The mission</h2><p class="lead">' + esc(p.mission || '') + '</p>' + (p.why ? '<p class="sub" style="margin-top:6px">' + esc(p.why) + '</p>' : '') + '</section>' +
    '<section class="card"><h2>Phases</h2>' + phases + '</section>' +
    '<div class="grid2"><section class="card"><h2>Habit waves <small>wave ' + ws.wave + ' active</small></h2>' + waves + waveNote + '</section>' +
    '<section class="card"><h2>Where you’ll be on ' + fmtD(p.end) + ' <small>' + (p.targets || []).filter((x) => x.done).length + ' of ' + (p.targets || []).length + '</small></h2>' + targets + '</section></div>' +
    '<section class="card"><h2>The rules</h2><ol class="rules">' + (p.rules || []).map((r) => '<li>' + esc(r) + '</li>').join('') + '</ol></section>' +
    '<section class="card"><h2>Monthly numbers</h2><div class="tiles">' + nums + '</div><div class="addrow"><button class="btn" data-a="mlog">Log a number</button></div></section>' +
    '<section class="card"><h2>Accountability</h2><p>' + (partner ? 'Every Sunday, send this line to <b>' + esc(partner) + '</b>.' : 'Every Sunday, send this line to your accountability person.') + '</p>' +
    '<p class="quote" id="wline">' + esc(line) + '</p><div class="addrow"><button class="btn pri" data-a="copyline">Copy the line</button><button class="btn" data-a="partner">' + (partner ? 'Change person' : 'Name your person') + '</button></div></section>' +
    '<section class="card"><h2>Coach log <small>from your reviews with Claude</small></h2>' + (coach || '<p class="empty">Nothing yet. After each Sunday review, Claude adds a note here.</p>') + '</section></div>';
}

/* ---------------- Hero ---------------- */

/** Character sheet: overall level, 14-day chart, 11 stats, unlocks. */
export function hero(st) {
  const s = L.snapshot(st), lo = L.xpForLevel(s.L, LEVEL_DIV.overall), hi = L.xpForLevel(s.L + 1, LEVEL_DIV.overall);
  const t = L.todayStr(), ds = []; for (let i = 13; i >= 0; i--) ds.push(L.addDays(t, -i));
  const bars = ds.map((d, i) => { const c = L.dayCredit(st, d); return '<i class="' + (c.held ? 'hit' : '') + (i === 13 ? ' cur' : '') + '" style="height:' + Math.max(5, Math.round(c.pct * 100)) + '%" title="' + d + ': ' + Math.round(c.pct * 100) + '%"></i>'; }).join('');
  const weak = STATS.slice().sort((a, b) => (s.x[a.k] || 0) - (s.x[b.k] || 0))[0];
  const stats = STATS.map((x) => {
    const xp = s.x[x.k] || 0, l = L.levelFor(xp, LEVEL_DIV.stat), a = L.xpForLevel(l, LEVEL_DIV.stat), b = L.xpForLevel(l + 1, LEVEL_DIV.stat);
    return '<div class="stat' + (x.k === weak.k ? ' weak' : '') + '"><div class="n">' + l + '</div><div><div class="nm">' + esc(x.n) + (x.k === weak.k ? ' <span class="tag">weakest</span>' : '') + '</div><div class="sub">' + esc(x.h) + '</div><div class="bar"><span style="width:' + Math.round((xp - a) / (b - a) * 100) + '%"></span></div><div class="sub">' + xp + ' XP · ' + (b - xp) + ' to level ' + (l + 1) + '</div></div></div>';
  }).join('');
  const unlocks = st.purchases.filter((p) => p.unlock_level && p.status !== 'bought' && p.status !== 'dropped').sort((a, b) => a.unlock_level - b.unlock_level).map((p) => {
    const ok = s.L >= p.unlock_level;
    return '<div class="row" data-a="byopen" data-id="' + p.id + '"><div class="grow"><div class="t">' + esc(p.name) + '</div><div class="sub">' + (ok ? 'Unlocked. Run it through the purchase gate in Money.' : 'Unlocks at overall level ' + p.unlock_level) + '</div></div><span class="pill ' + (ok ? 'good' : 'u') + '">' + (ok ? 'Unlocked' : 'Level ' + p.unlock_level) + '</span></div>';
  }).join('');
  const k = L.streak(st);
  return '<div class="stack"><div class="grid2">' +
    '<section class="card"><div class="tag">Overall level</div><div class="bigl">' + s.L + '</div><div class="rank">' + esc(L.rankFor(s.L)) + '</div><div class="bar"><span style="width:' + Math.round((s.total - lo) / (hi - lo) * 100) + '%"></span></div><div class="sub">' + s.total + ' XP · ' + (hi - s.total) + ' to level ' + (s.L + 1) + '</div></section>' +
    '<section class="card"><h2>Last 14 days <small>gold = held</small></h2><div class="days14" role="img" aria-label="Daily XP for the last 14 days">' + bars + '</div><div class="sub" style="margin-top:8px">Streak: ' + plural(k, 'day', 'days') + '. A day is held when every habit hits at least its floor.</div>' +
    '<p style="margin-top:10px" class="sub">Weakest stat right now: <b>' + esc(weak.n) + '</b>. Pull one quest that raises it into today’s Top 4.</p></section></div>' +
    '<section class="card"><h2>Character sheet <small>11 stats from your own list</small></h2><div class="stats">' + stats + '</div></section>' +
    (unlocks ? '<section class="card"><h2>Unlocks <small>earned by level</small></h2>' + unlocks + '</section>' : '') + '</div>';
}

/* ---------------- Quests ---------------- */

/** Quest list, filtered by phase and theme. */
export function quests(st, ui) {
  const items = st.quests;
  const inPhase = (q, ph) => (ph === 'done' ? q.done : !q.done && q.phase === ph);
  const list = items.filter((q) => inPhase(q, ui.qPhase) && (ui.qTheme === 'all' || q.theme === ui.qTheme));
  const ph = PHASES.find((p) => p.k === ui.qPhase);
  const rows = list.map((q) => {
    const sd = (q.steps || []).filter((x) => x.d).length, sn = (q.steps || []).length;
    return '<div class="row" data-a="qopen" data-id="' + q.id + '"><button class="ck" aria-pressed="' + !!q.done + '" aria-label="Mark done: ' + esc(q.title) + '" data-a="qdone" data-id="' + q.id + '">' + CK + '</button><div class="grow"><div class="t' + (q.done ? ' done' : '') + '">' + esc(q.title) + '</div><div class="sub">' + esc(themeN(q.theme)) + ' · ' + esc(statN(q.stat)) + (sn ? ' · ' + sd + '/' + sn + ' steps' : '') + '</div></div></div>';
  }).join('');
  return '<div class="stack"><section class="card"><div class="sel" role="group" aria-label="Phase">' +
    PHASES.map((p) => '<button class="chip" aria-pressed="' + (ui.qPhase === p.k) + '" data-a="qphase" data-id="' + p.k + '">' + p.n + ' ' + items.filter((q) => inPhase(q, p.k)).length + '</button>').join('') + '</div>' +
    '<div class="sel" style="margin-top:8px" role="group" aria-label="Theme"><button class="chip" aria-pressed="' + (ui.qTheme === 'all') + '" data-a="qtheme" data-id="all">All</button>' +
    THEMES.map((x) => '<button class="chip" aria-pressed="' + (ui.qTheme === x.k) + '" data-a="qtheme" data-id="' + x.k + '">' + esc(x.n) + '</button>').join('') + '</div></section>' +
    '<section class="card"><h2>' + esc(ph.n) + ' <small>' + esc(ph.h) + '</small></h2>' + (rows || '<p class="empty">Nothing here.</p>') + '<div class="addrow"><button class="btn pri" data-a="qnew">New quest</button></div></section></div>';
}

/** Quest detail sheet. */
export function questSheet(q) {
  const sel = (f, opts, v) => '<select data-qf="' + f + '" data-id="' + q.id + '" aria-label="' + f + '">' + opts.map(([k, n]) => '<option value="' + esc(k) + '"' + (k === v ? ' selected' : '') + '>' + esc(n) + '</option>').join('') + '</select>';
  const steps = (q.steps || []).map((s) => '<div class="row"><button class="ck" aria-pressed="' + !!s.d + '" aria-label="Step done" data-a="qstep" data-id="' + q.id + '" data-t="' + esc(s.id) + '">' + CK + '</button><div class="grow"><div class="t' + (s.d ? ' done' : '') + '">' + esc(s.t) + '</div></div><button class="x" data-a="qstepdel" data-id="' + q.id + '" data-t="' + esc(s.id) + '" aria-label="Remove step">×</button></div>').join('');
  return '<h3>Quest</h3><div class="fld"><label for="qt">Title</label><input id="qt" data-qf="title" data-id="' + q.id + '" value="' + esc(q.title) + '"></div>' +
    '<div class="fld"><label>Theme</label>' + sel('theme', THEMES.map((x) => [x.k, x.n]), q.theme) + '</div>' +
    '<div class="fld"><label>When</label>' + sel('phase', [['now', 'Now'], ['next', 'Next'], ['later', 'Later']], q.phase) + '</div>' +
    '<div class="fld"><label>Stat it raises (+' + XP.step + ' per step, +' + XP.quest + ' when done)</label>' + sel('stat', STATS.map((x) => [x.k, x.n]), q.stat) + '</div>' +
    '<div class="fld"><label for="qn">Notes</label><textarea id="qn" rows="3" data-qf="notes" data-id="' + q.id + '">' + esc(q.notes || '') + '</textarea></div>' +
    '<h3 class="h3s">Steps</h3>' + (steps || '<p class="empty">No steps yet. Break it into the next physical actions.</p>') +
    '<form class="addrow" id="qsadd" data-id="' + q.id + '"><input id="qsn" placeholder="Add a step" maxlength="140" aria-label="New step"><button class="btn" type="submit">Add</button></form>' +
    '<div class="btns"><button class="btn danger" data-a="qdel" data-id="' + q.id + '">Delete</button><span class="sp"></span><button class="btn" data-a="qtoday" data-id="' + q.id + '">Add to Today</button><button class="btn pri" data-a="mclose">Close</button></div>';
}

/* ---------------- Money ---------------- */

/** Text for a bill's next due date. */
export function dueText(nd) {
  if (!nd) return '';
  if (nd.paid) return 'Paid · next ' + fmtD(nd.date);
  if (nd.days < 0) return 'Overdue ' + plural(-nd.days, 'day', 'days');
  if (nd.days === 0) return 'Due today';
  if (nd.days === 1) return 'Due tomorrow';
  return 'Due ' + fmtD(nd.date) + ' · in ' + nd.days + ' days';
}

/** Money screen with its four sections. */
export function moneyView(st, ui) {
  const subs = [['bills', 'Bills'], ['buys', 'Purchases'], ['debts', 'Debts'], ['stats', 'Analytics']];
  const nav = '<section class="card"><div class="sel" role="group" aria-label="Money sections">' + subs.map(([k, n]) => '<button class="chip" aria-pressed="' + (ui.mTab === k) + '" data-a="mtab" data-id="' + k + '">' + n + '</button>').join('') + '</div></section>';
  const body = ui.mTab === 'bills' ? bills(st, ui) : ui.mTab === 'buys' ? buys(st) : ui.mTab === 'debts' ? debts(st) : analytics(st);
  return '<div class="stack">' + nav + body + '</div>';
}

function bills(st, ui) {
  const B = st.bills, f = ui.bFilter;
  const biz = B.reduce((a, b) => a + L.bizPart(b), 0), per = B.reduce((a, b) => a + L.perPart(b), 0);
  const uns = B.filter((b) => b.bucket === 'u').reduce((a, b) => a + L.monthlyEq(b), 0);
  const np = B.filter((b) => b.amount == null).length, nd = B.filter((b) => !b.due_day && b.freq !== 'o' && b.freq !== 'w').length;
  const key = (x) => (!x.nd ? 9999 : x.nd.paid ? 5000 + x.nd.days : x.nd.days);
  const list = B.filter((b) => f === 'all' || b.bucket === f).map((b) => ({ b, nd: L.nextDue(b) })).sort((a, c) => key(a) - key(c));
  const rows = list.map(({ b, nd }) => '<div class="row" data-a="bopen" data-id="' + b.id + '"><div class="grow"><div class="t">' + esc(b.name) + '</div><div class="sub"><span class="pill ' + (b.bucket === 'b' ? 'b' : b.bucket === 'u' ? 'u' : '') + '">' + BUCKETS[b.bucket] + (b.bucket === 's' ? ' ' + L.splitOf(b) + '% biz' : '') + (b.guess ? ' · check' : '') + '</span> ' + FREQS[b.freq] + (b.note ? ' · ' + esc(b.note) : '') + '</div></div>' +
    '<div class="amt' + (b.amount == null ? ' warn' : '') + '">' + (b.amount == null ? 'Set price' : money(b.amount)) + '</div>' +
    '<div class="sub due ' + (nd && nd.days < 0 && !nd.paid ? 'bad' : !nd && b.freq !== 'o' && b.freq !== 'w' ? 'warn' : '') + '">' + (nd ? esc(dueText(nd)) : b.freq === 'w' || b.freq === 'o' ? '' : 'Set due date') + '</div>' +
    (nd ? '<button class="btn sm" data-a="bpaid" data-id="' + b.id + '">' + (nd.paid ? 'Undo paid' : 'Mark paid') + '</button>' : '') + '</div>').join('');
  return '<div class="tiles"><div class="tile"><span>Priced monthly total</span><b>' + money(biz + per + uns) + '</b></div><div class="tile"><span>Business share</span><b>' + money(biz) + '</b></div><div class="tile"><span>Personal share</span><b>' + money(per) + '</b></div><div class="tile"><span>Still to fill in</span><b>' + plural(np, 'price', 'prices') + '</b><span>' + plural(nd, 'due date', 'due dates') + '</span></div></div>' +
    (np || nd ? '<div class="notice">Tap a bill to add its price, due date, and whether it’s personal, business, or shared. “Check” marks a first guess at the bucket.</div>' : '') +
    '<section class="card"><div class="sel" role="group" aria-label="Bucket">' + [['all', 'All'], ['p', 'Personal'], ['b', 'Business'], ['s', 'Shared'], ['u', 'Unsorted']].map(([k, n]) => '<button class="chip" aria-pressed="' + (f === k) + '" data-a="bfilter" data-id="' + k + '">' + n + '</button>').join('') + '</div>' +
    '<div style="margin-top:8px">' + (rows || '<p class="empty">No bills in this view.</p>') + '</div><div class="addrow"><button class="btn pri" data-a="bnew">Add bill or subscription</button></div></section>';
}

function buys(st) {
  const lvl = L.snapshot(st).L, cool = (st.profile.settings || {}).cool || DEFAULT_COOL_DAYS;
  const sec = (status, title) => {
    const xs = st.purchases.filter((p) => p.status === status).sort((a, b) => (a.priority || 2) - (b.priority || 2));
    return '<section class="card"><h2>' + title + ' <small>' + xs.length + '</small></h2>' + (xs.map((p) => {
      const left = L.coolLeft(p, cool), lock = p.unlock_level && lvl < p.unlock_level;
      return '<div class="row" data-a="byopen" data-id="' + p.id + '"><div class="grow"><div class="t">' + esc(p.name) + '</div><div class="sub"><span class="pill ' + (p.bucket === 'b' ? 'b' : '') + '">' + BUCKETS[p.bucket || 'p'] + '</span> ' +
        (status === 'queue' ? (lock ? 'Unlocks at level ' + p.unlock_level : left > 0 ? 'Cool-off ends in ' + plural(left, 'day', 'days') : 'Ready for the gate') : '') + (p.note ? ' · ' + esc(p.note) : '') + '</div></div>' +
        '<div class="amt' + (p.est == null ? ' warn' : '') + '">' + (p.est == null ? 'Price?' : money(p.est)) + '</div>' +
        (status === 'queue' ? '<button class="btn sm" data-a="bygate" data-id="' + p.id + '"' + (lock || left > 0 ? ' disabled' : '') + '>Approve</button>' : status === 'approved' ? '<button class="btn sm" data-a="bybought" data-id="' + p.id + '">Mark bought</button>' : '') + '</div>';
    }).join('') || '<p class="empty">Nothing here.</p>') + '</section>';
  };
  return '<div class="notice calm">Purchase rule: every item waits ' + cool + ' days, then passes three checks before it’s approved. Items with a level unlock stay locked until you earn them.</div>' +
    sec('queue', 'Queue') + sec('approved', 'Approved') + sec('bought', 'Bought') + '<div class="addrow"><button class="btn pri" data-a="bynew">Add to queue</button></div>';
}

function debts(st) {
  const D = st.debts, owed = D.reduce((a, d) => a + (d.owed || 0), 0);
  const paid = D.reduce((a, d) => a + Math.min(L.paidOn(st, d.id), d.owed || 0), 0), unk = D.filter((d) => d.owed == null).length;
  const rows = D.map((d) => {
    const pd = L.paidOn(st, d.id), pct = d.owed ? Math.min(100, Math.round(pd / d.owed * 100)) : 0;
    return '<div class="row" data-a="dopen" data-id="' + d.id + '"><div class="grow"><div class="t">' + esc(d.name) + '</div><div class="sub">' + (d.owed == null ? '<span class="warn">Set the amount owed</span>' : money(pd) + ' paid of ' + money(d.owed)) + (d.note ? ' · ' + esc(d.note) : '') + '</div>' + (d.owed ? '<div class="bar"><span style="width:' + pct + '%"></span></div>' : '') + '</div>' +
      '<div class="amt">' + (d.owed == null ? '—' : money(Math.max(0, d.owed - pd))) + '</div><button class="btn sm" data-a="dpay" data-id="' + d.id + '">Log payment</button></div>';
  }).join('');
  return '<div class="tiles"><div class="tile"><span>Known total owed</span><b>' + money(owed) + '</b></div><div class="tile"><span>Paid so far</span><b>' + money(paid) + '</b></div><div class="tile"><span>Remaining</span><b>' + money(Math.max(0, owed - paid)) + '</b></div><div class="tile"><span>Amount unknown</span><b>' + unk + '</b></div></div>' +
    '<section class="card"><h2>Debts and balances</h2>' + (rows || '<p class="empty">No debts logged.</p>') + '<div class="addrow"><button class="btn pri" data-a="dnew">Add debt</button></div></section>';
}

/**
 * Unywebs earnings per product and how many customers cover the business bills.
 * Products live in profile.settings.products: {name, price, per:'m'|'y', share 0-1}.
 * share = the part of the price the owner keeps (commission or margin).
 */
function unywebsCard(st, biz, price) {
  const prods = (st.profile.settings || {}).products || [];
  const rows = prods.map((p) => {
    const perMonth = (p.per === 'y' ? p.price / 12 : p.price) * p.share;
    const need = perMonth > 0 ? Math.ceil(biz / perMonth) : null;
    return '<tr><td>' + esc(p.name) + '</td><td class="num">' + money(p.price) + (p.per === 'y' ? '/yr' : '/mo') + '</td><td class="num">' + Math.round(p.share * 100) + '%</td><td class="num">' + money(Math.round(perMonth * 100) / 100) + '</td><td class="num">' + (need == null ? '\u2014' : need) + '</td></tr>';
  }).join('');
  return '<section class="card"><h2>Unywebs: what one customer earns you</h2>' +
    (rows ? '<div class="tablewrap"><table class="tbl"><thead><tr><th>Product</th><th class="num">Price</th><th class="num">Keep</th><th class="num">Earns / mo</th><th class="num">Covers bills</th></tr></thead><tbody>' + rows + '</tbody></table></div>' : '<p class="empty">No products set.</p>') +
    '<p class="sub" style="margin-top:8px">Covers bills = customers needed to pay your business bills (about ' + money(biz) + ' a month). At the F5 price of ' + money(price) + ' a month, ' + Math.ceil(biz / price) + ' subscribers cover them.</p><div class="addrow"><button class="btn" data-a="setprice">Change F5 price</button></div></section>';
}

/**
 * The automatic paycheck split. Percentages come from settings.pay.split;
 * dollar amounts appear once settings.pay.net (net pay per check) is set.
 */
function paycheckCard(st) {
  const pay = (st.profile.settings || {}).pay || {};
  const split = pay.split || [];
  if (!split.length) return '';
  const net = pay.net, perMonth = pay.perMonth;
  const rows = split.map((x) => '<tr><td>' + esc(x.name) + '</td><td class="num">' + x.pct + '%</td>' + (net ? '<td class="num">' + money(Math.round(net * x.pct) / 100) + '</td>' + (perMonth ? '<td class="num">' + money(Math.round(net * x.pct * perMonth) / 100) + '</td>' : '') : '') + '</tr>').join('');
  return '<section class="card"><h2>Each paycheck <small>' + (net ? 'net ' + money(net) + ' a check' : 'set your net pay in Settings') + '</small></h2><div class="tablewrap"><table class="tbl"><thead><tr><th>Goes to</th><th class="num">Share</th>' + (net ? '<th class="num">Per check</th>' + (perMonth ? '<th class="num">Per month</th>' : '') : '') + '</tr></thead><tbody>' + rows + '</tbody></table></div>' +
    '<p class="sub" style="margin-top:8px">The split happens automatically. Personal bills come out of the main account; business bills should be covered by business income.</p></section>';
}

function analytics(st) {
  const B = st.bills, biz = B.reduce((a, b) => a + L.bizPart(b), 0), per = B.reduce((a, b) => a + L.perPart(b), 0);
  const uns = B.filter((b) => b.bucket === 'u').reduce((a, b) => a + L.monthlyEq(b), 0), tot = biz + per + uns;
  const price = (st.profile.settings || {}).subPrice || DEFAULT_SUB_PRICE;
  const pc = (v) => (tot ? (v / tot * 100).toFixed(1) : 0);
  const top = B.filter((b) => L.monthlyEq(b) > 0).sort((a, b) => L.monthlyEq(b) - L.monthlyEq(a)).slice(0, 6), mx = top.length ? L.monthlyEq(top[0]) : 1;
  const np = B.filter((b) => b.amount == null).length;
  const D = st.debts, owed = D.reduce((a, d) => a + (d.owed || 0), 0), paid = D.reduce((a, d) => a + Math.min(L.paidOn(st, d.id), d.owed || 0), 0);
  const ym = L.todayStr().slice(0, 7), thisMonth = L.paidInMonth(st, ym);
  return '<div class="grid2"><section class="card"><h2>Where the money goes <small>per month</small></h2><div class="seg" role="img" aria-label="Personal, business and unsorted share of monthly bills"><i class="p" style="width:' + pc(per) + '%"></i><i class="b" style="width:' + pc(biz) + '%"></i><i class="u" style="width:' + pc(uns) + '%"></i></div>' +
    '<div class="legend"><span>Personal<b>' + money(per) + '</b></span><span>Business<b>' + money(biz) + '</b></span><span>Unsorted<b>' + money(uns) + '</b></span></div><p class="sub" style="margin-top:10px">Yearly cost of what’s priced so far: ' + money(tot * 12) + '. ' + (np ? plural(np, 'bill still has', 'bills still have') + ' no price, so the real total is higher.' : 'Every bill has a price.') + '</p></section>' +
    unywebsCard(st, biz, price) + '</div>' +
    paycheckCard(st) +
    '<section class="card"><h2>Biggest recurring costs</h2>' + (top.map((b) => '<div class="row"><div class="grow"><div class="t">' + esc(b.name) + '</div><div class="bar"><span style="width:' + Math.round(L.monthlyEq(b) / mx * 100) + '%"></span></div></div><div class="amt">' + money(L.monthlyEq(b)) + '</div></div>').join('') || '<p class="empty">Add prices to see this.</p>') + '</section>' +
    '<section class="card"><h2>Debt progress</h2><p>' + money(paid) + ' paid of ' + money(owed) + ' known. ' + money(thisMonth) + ' paid this month. ' + plural(D.filter((d) => d.owed == null).length, 'balance still needs', 'balances still need') + ' an amount.</p></section>';
}
