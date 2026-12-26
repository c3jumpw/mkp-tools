/**
 * =========================================================================
 * app.js — start-up, screens, taps and forms
 * =========================================================================
 * PURPOSE
 *   Boots the app (service worker, sign-in, cached state, fresh load),
 *   renders the current tab, and turns every tap into a state change plus
 *   a save through store.js.
 *
 * HOW ACTIONS WORK
 *   Any element with data-a="name" runs A[name](element, element.dataset.id).
 *   mutate(fn) wraps changes that can earn XP so level-ups and "+XP" toasts
 *   appear in one place.
 *
 * EDGE CASES
 *   - Deletes are two-tap ("Tap again to delete"); the frame has no confirm().
 *   - The day rolls over at local midnight; a tab left open re-renders when
 *     it comes back into view.
 *
 * VERSION HISTORY
 *   v1  2026-12-04  Initial version.
 *   v2  2026-12-04  Settings: net pay per paycheck and pay frequency.
 *   v3  2026-12-25  Coach home, check-ins (also from #checkin), drill timer.
 *                   Goals, Notes and Score tabs, More sheet, Top 4 items tied
 *                   to a goal and a focus level. Goal behavior in goalapp.js.
 *   v4  2026-12-25  Alerts, notification taps, #review link, I'm stuck.
 *   v5  2026-12-25  Original notes under Notes.
 *   v6  2026-12-25  The coach reads notes.
 * =========================================================================
 */
import * as store from './store.js';
import { S } from './store.js';
import * as V from './views.js';
import * as GV from './goalviews.js';
import * as NV from './noteviews.js';
import { goalApp } from './goalapp.js';
import * as CV from './coachviews.js';
import { coachApp } from './coachapp.js';
import { icon } from './icons.js';
import * as AV from './alertviews.js';
import { alertApp } from './alertapp.js';
import * as push from './push.js';
import * as L from './logic.js';
import { STATS, THEMES, METRICS, TAB_LOOK, DEFAULT_COOL_DAYS, DEFAULT_SUB_PRICE } from './config.js';
import { CHANGELOG } from './changelog.js';

const $ = (s, r) => (r || document).querySelector(s);
/** Short random id for Top 4 items and quest steps (stored inside JSON). */
const sid = () => Math.random().toString(36).slice(2, 10);
/** Full UUID for new table rows. */
const uuid = () => (crypto.randomUUID ? crypto.randomUUID() : 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, (c) => { const r = Math.random() * 16 | 0; return (c === 'x' ? r : (r & 3 | 8)).toString(16); }));
const tday = () => L.todayStr();

/** Screen state that isn't saved to the database. */
const ui = { tab: 'today', redit: false, qPhase: 'now', qTheme: 'all', mTab: 'bills', bFilter: 'all', focus: 'all', wedit: false, open: null, goal: null, gf: { space: 'all', area: 'all', horizon: 'all', q: '' }, flow: null, drill: null, nmode: 'sort', nopen: {}, nf: { state: 'unsorted', space: 'all', area: 'all', q: '', n: 100 }, af: { goal: 'all', area: 'all', source: 'all', state: 'all', q: '', n: 100 }, signErr: '', busy: false, ready: false };
/** The generic form currently open in the sheet, if any. */
let modalCtx = null;
let toastTimer = null;

/* ---------------- rendering ---------------- */

/** Draw the whole app for the current state and tab. */
function render() {
  const signedIn = !!store.user;
  document.body.classList.toggle('out', !signedIn);
  if (!signedIn) { $('#view').innerHTML = V.signIn(ui.signErr, ui.busy); $('#tabs').innerHTML = ''; $('#hdr').innerHTML = ''; $('#head').innerHTML = ''; return; }
  $('#hdr').innerHTML = V.header(S);
  $('#tabs').innerHTML = V.tabs(ui.tab); const og = ui.tab === 'goals' && ui.goal && S.goals.find((x) => x.id === ui.goal);
  document.body.dataset.page = og ? CV.goalColor(og) : TAB_LOOK[ui.tab].color; // an open goal colors the whole screen
  const keep = document.activeElement && document.activeElement.id === 'dn';
  if (keep) return; // never redraw under someone typing today's line
  const nb = $('#nb') ? { v: $('#nb').value, on: document.activeElement === $('#nb') } : null; // keep a half-written note
  $('#head').innerHTML = ui.tab === 'today' || og ? '' : V.pageHead(ui.tab);
  $('#view').innerHTML = !ui.ready ? '<div class="card"><p class="empty">Loading your plan…</p></div>' :
    ui.tab === 'today' ? CV.home(S, ui) : ui.tab === 'drills' ? GV.drills(S, ui) : ui.tab === 'goals' ? GV.goals(S, ui) : ui.tab === 'notes' ? NV.notes(S, ui) : ui.tab === 'world' ? GV.world(S) : ui.tab === 'alerts' ? AV.alerts(S, ui) : ui.tab === 'plan' ? V.plan(S) : ui.tab === 'hero' ? V.hero(S) : ui.tab === 'quests' ? V.quests(S, ui) : V.moneyView(S, ui);
  if (nb && $('#nb')) { $('#nb').value = nb.v; if (nb.on) $('#nb').focus(); }
}

/** Show a short message. `up` styles it as a level-up. */
function toast(msg, up) {
  const t = $('#toast'); t.textContent = msg; t.className = up ? 'up' : ''; t.hidden = false;
  clearTimeout(toastTimer); toastTimer = setTimeout(() => { t.hidden = true; }, up ? 3200 : 2000);
}

/**
 * Apply a change, re-render, and announce XP or level-ups.
 * @param {Function} fn changes S and starts the matching save
 */
function mutate(fn) {
  const b = L.snapshot(S); fn(); const a = L.snapshot(S); render();
  const ups = []; if (a.L > b.L) ups.push('Overall level ' + a.L);
  STATS.forEach((s) => { if (a.sl[s.k] > b.sl[s.k]) ups.push(s.n + ' ' + a.sl[s.k]); });
  if (ups.length) toast('Level up: ' + ups.join(' · '), true);
  else if (a.total > b.total) toast('+' + (a.total - b.total) + ' XP');
}

/* ---------------- sheet (modal) ---------------- */

/** Open the bottom sheet with HTML. */
function openSheet(html, focus = true) {
  const m = $('#modal');
  m.innerHTML = '<div class="scrim" data-a="mclose"></div><div class="sheet" role="dialog" aria-modal="true">' + html + '</div>';
  m.hidden = false;
  if (focus) { const f = m.querySelector('input:not([type=checkbox]),select,textarea'); if (f) try { f.focus({ preventScroll: true }); } catch (e) { /* old browsers */ } }
}
/** Close the sheet. */
function closeSheet() { const m = $('#modal'); m.hidden = true; m.innerHTML = ''; modalCtx = null; }

/** Show or hide fields that depend on another field's value (data-wk/data-wv). */
function syncWhen() {
  document.querySelectorAll('#modal .fld[data-wk]').forEach((w) => { const el = $('#f_' + w.dataset.wk); w.style.display = el && String(el.value) === w.dataset.wv ? '' : 'none'; });
}

/**
 * A simple form in the sheet.
 * @param {{title:string, fields:object[], onSave:Function, del?:Function, save?:string, note?:string}} o
 *   field: {k, label, type: text|number|select|textarea|days|time|date, v, opts:[[value,label]], help, when:[key,value], ph, rows}
 *   html: ready-made markup shown above the fields (must already be escaped)
 */
function formSheet(o) {
  const f = o.fields.map((x) => {
    const id = 'f_' + x.k, v = x.v == null ? '' : x.v;
    let inp;
    if (x.type === 'select') inp = '<select id="' + id + '">' + x.opts.map(([k, n]) => '<option value="' + V.esc(k) + '"' + (String(k) === String(v) ? ' selected' : '') + '>' + V.esc(n) + '</option>').join('') + '</select>';
    else if (x.type === 'textarea') inp = '<textarea id="' + id + '" rows="' + (x.rows || 3) + '">' + V.esc(v) + '</textarea>';
    else if (x.type === 'days') inp = '<div class="days" id="' + id + '">' + ['S', 'M', 'T', 'W', 'T', 'F', 'S'].map((d, i) => '<label><input type="checkbox" value="' + i + '"' + ((x.v || []).includes(i) ? ' checked' : '') + ' aria-label="' + ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][i] + '"><span>' + d + '</span></label>').join('') + '</div>';
    else inp = '<input id="' + id + '" type="' + (x.type || 'text') + '" value="' + V.esc(v) + '"' + (x.type === 'number' ? ' step="any" inputmode="decimal"' : '') + (x.ph ? ' placeholder="' + V.esc(x.ph) + '"' : '') + '>';
    return '<div class="fld"' + (x.when ? ' data-wk="' + x.when[0] + '" data-wv="' + x.when[1] + '"' : '') + '><label for="' + id + '">' + V.esc(x.label) + '</label>' + inp + (x.help ? '<small>' + V.esc(x.help) + '</small>' : '') + '</div>';
  }).join('');
  openSheet('<h3>' + V.esc(o.title) + '</h3>' + (o.note ? '<p class="sub" style="margin-bottom:10px">' + V.esc(o.note) + '</p>' : '') + (o.html || '') + '<form id="mf">' + f +
    '<div class="btns">' + (o.del ? '<button type="button" class="btn danger" data-a="mdel">Delete</button>' : '') + '<span class="sp"></span><button type="button" class="btn" data-a="mclose">Cancel</button><button type="submit" class="btn pri">' + V.esc(o.save || 'Save') + '</button></div></form>');
  modalCtx = o; syncWhen();
}

/** Read the open form's values by field type. */
function formValues(o) {
  const vals = {};
  o.fields.forEach((x) => {
    const el = $('#f_' + x.k);
    if (x.type === 'days') vals[x.k] = [...el.querySelectorAll('input:checked')].map((i) => +i.value);
    else if (x.type === 'number') vals[x.k] = el.value === '' ? null : Number(el.value);
    else vals[x.k] = el.value.trim();
  });
  return vals;
}

/** Two-tap delete: the first tap arms the button, the second runs fn. */
function armOr(el, fn) {
  if (el.dataset.armed) { fn(); return; }
  el.dataset.armed = '1'; el.textContent = 'Tap again to delete';
  setTimeout(() => { if (el.isConnected) { delete el.dataset.armed; el.textContent = 'Delete'; } }, 3000);
}

/* ---------------- editors ---------------- */

const statOpts = STATS.map((s) => [s.k, s.n]);
const bucketOpts = [['p', 'Personal'], ['b', 'Business'], ['s', 'Shared (split)'], ['u', 'Unsorted']];
const dayRec = (d) => (S.days[d] = S.days[d] || { done: {}, top4: [], note: '', blocks: [], checkin: {} });

/** Add or edit a bill. */
function editBill(id) {
  const old = id && S.bills.find((b) => b.id === id);
  const b = old || { id: uuid(), name: '', amount: null, freq: 'm', due_day: null, due_month: null, bucket: 'u', split: null, note: '', paid: {} };
  formSheet({
    title: old ? 'Edit bill' : 'Add bill',
    del: old ? () => mutate(() => { S.bills = S.bills.filter((x) => x.id !== b.id); store.deleteRow('mission_bills', b.id); }) : null,
    fields: [
      { k: 'name', label: 'Name', v: b.name },
      { k: 'amount', label: 'Amount per payment ($)', type: 'number', v: b.amount },
      { k: 'freq', label: 'How often', type: 'select', v: b.freq, opts: [['m', 'Monthly'], ['y', 'Yearly'], ['w', 'Weekly'], ['o', 'One-time']] },
      { k: 'due_day', label: 'Due day of the month (1–31)', type: 'number', v: b.due_day, when: ['freq', 'm'] },
      { k: 'due_month', label: 'Due month (1–12)', type: 'number', v: b.due_month, when: ['freq', 'y'] },
      { k: 'due_day_y', label: 'Due day of that month', type: 'number', v: b.due_day, when: ['freq', 'y'] },
      { k: 'bucket', label: 'Bucket', type: 'select', v: b.bucket, opts: bucketOpts, help: 'Business bills are paid from business income. Shared bills use the split below.' },
      { k: 'split', label: 'Business share of a shared bill (%)', type: 'number', v: b.split == null ? 50 : b.split, when: ['bucket', 's'] },
      { k: 'note', label: 'Account or note', type: 'textarea', v: b.note }
    ],
    onSave: (v) => mutate(() => {
      const row = {
        name: v.name || 'Untitled', amount: v.amount, freq: v.freq,
        due_day: clampInt(v.freq === 'y' ? v.due_day_y : v.due_day, 1, 31), due_month: v.freq === 'y' ? clampInt(v.due_month, 1, 12) : null,
        bucket: v.bucket, split: v.bucket === 's' ? clampInt(v.split == null ? 50 : v.split, 0, 100) : null, note: v.note, guess: false
      };
      Object.assign(b, row);
      if (old) store.updateRow('mission_bills', b.id, row); else { S.bills.push(b); store.insertRow('mission_bills', { id: b.id, ...row, paid: {} }); }
    })
  });
}
/** Whole number within [lo, hi], or null. */
const clampInt = (n, lo, hi) => (n == null || isNaN(n) ? null : Math.min(hi, Math.max(lo, Math.round(n))));

/** Add or edit a debt. Payments are logged separately. */
function editDebt(id) {
  const old = id && S.debts.find((d) => d.id === id);
  const d = old || { id: uuid(), name: '', owed: null, note: '', sort: S.debts.length };
  const pays = old ? S.payments.filter((p) => p.debt_id === d.id) : [];
  formSheet({
    title: old ? 'Edit debt' : 'Add debt',
    note: pays.length ? pays.length + ' payments logged, ' + V.money(L.paidOn(S, d.id)) + ' in total.' : '',
    del: old ? () => mutate(() => { S.debts = S.debts.filter((x) => x.id !== d.id); S.payments = S.payments.filter((p) => p.debt_id !== d.id); store.deleteRow('mission_debts', d.id); }) : null,
    fields: [{ k: 'name', label: 'Who or what', v: d.name }, { k: 'owed', label: 'Amount owed ($)', type: 'number', v: d.owed }, { k: 'note', label: 'Note', type: 'textarea', v: d.note }],
    onSave: (v) => mutate(() => {
      const row = { name: v.name || 'Untitled', owed: v.owed, note: v.note };
      Object.assign(d, row);
      if (old) store.updateRow('mission_debts', d.id, row); else { S.debts.push(d); store.insertRow('mission_debts', { id: d.id, ...row, sort: d.sort }); }
    })
  });
}

/** Add or edit a purchase in the queue. */
function editBuy(id) {
  const old = id && S.purchases.find((p) => p.id === id);
  const p = old || { id: uuid(), name: '', est: null, bucket: 'p', priority: 2, added_on: tday(), status: 'queue', unlock_level: null, note: '' };
  formSheet({
    title: old ? 'Edit purchase' : 'Add to queue',
    del: old ? () => mutate(() => { S.purchases = S.purchases.filter((x) => x.id !== p.id); store.deleteRow('mission_purchases', p.id); }) : null,
    fields: [
      { k: 'name', label: 'Item', v: p.name }, { k: 'est', label: 'Estimated cost ($)', type: 'number', v: p.est },
      { k: 'bucket', label: 'Paid from', type: 'select', v: p.bucket, opts: [['p', 'Personal'], ['b', 'Business'], ['s', 'Shared']] },
      { k: 'priority', label: 'Priority', type: 'select', v: p.priority, opts: [['1', '1 · Soon'], ['2', '2 · Normal'], ['3', '3 · Someday']] },
      { k: 'unlock_level', label: 'Unlock at overall level (optional)', type: 'number', v: p.unlock_level, help: 'Leave blank for no lock. A level makes the item a reward you earn.' },
      { k: 'note', label: 'Note', type: 'textarea', v: p.note }
    ],
    onSave: (v) => mutate(() => {
      const row = { name: v.name || 'Untitled', est: v.est, bucket: v.bucket, priority: +v.priority, unlock_level: clampInt(v.unlock_level, 1, 99), note: v.note };
      Object.assign(p, row);
      if (old) store.updateRow('mission_purchases', p.id, row); else { S.purchases.push(p); store.insertRow('mission_purchases', { id: p.id, ...row, added_on: p.added_on, status: 'queue' }); }
    })
  });
}

/** Add or edit a routine item. */
function editRoutine(id) {
  const old = id && S.routine.find((h) => h.id === id);
  const h = old || { id: uuid(), label: '', at: '', stat: 'cns', xp: 10, days: [1, 2, 3, 4, 5], info: false, wave: S.profile.wave || 1, floor: '', sort: S.routine.length };
  const waves = (S.profile.plan.waves || [{ n: 1 }, { n: 2 }, { n: 3 }, { n: 4 }]).map((w) => [String(w.n), 'Wave ' + w.n + (w.title ? ': ' + w.title : '')]);
  formSheet({
    title: old ? 'Edit routine item' : 'Add routine item',
    del: old ? () => mutate(() => { S.routine = S.routine.filter((x) => x.id !== h.id); store.deleteRow('mission_routine', h.id); }) : null,
    fields: [
      { k: 'label', label: 'What', v: h.label }, { k: 'at', label: 'Time (blank for any time)', type: 'time', v: h.at },
      { k: 'kind', label: 'Type', type: 'select', v: h.info ? 'info' : 'habit', opts: [['habit', 'Habit (scored)'], ['info', 'Info only (like work hours)']] },
      { k: 'floor', label: 'Floor: the minimum that still counts', v: h.floor || '', ph: 'e.g. 20 pushups at home', when: ['kind', 'habit'] },
      { k: 'stat', label: 'Stat it raises', type: 'select', v: h.stat, opts: statOpts, when: ['kind', 'habit'] },
      { k: 'xp', label: 'XP', type: 'number', v: h.xp, when: ['kind', 'habit'] },
      { k: 'wave', label: 'Wave', type: 'select', v: String(h.wave || 1), opts: waves, when: ['kind', 'habit'] },
      { k: 'days', label: 'Days', type: 'days', v: h.days }
    ],
    onSave: (v) => mutate(() => {
      const row = { label: v.label || 'Untitled', at: v.at || null, info: v.kind === 'info', floor: v.floor || null, stat: v.stat, xp: v.xp == null ? 10 : Math.max(0, Math.round(v.xp)), wave: +v.wave || 1, days: v.days };
      Object.assign(h, row, { at: v.at || '' });
      if (old) store.updateRow('mission_routine', h.id, row); else { S.routine.push(h); store.insertRow('mission_routine', { id: h.id, ...row, sort: h.sort }); }
    })
  });
}

/** Start a new quest, then open it. */
function newQuest() {
  formSheet({
    title: 'New quest', save: 'Create',
    fields: [{ k: 'title', label: 'Quest', ph: 'What needs to happen?' }, { k: 'theme', label: 'Theme', type: 'select', v: ui.qTheme === 'all' ? 'rtn' : ui.qTheme, opts: THEMES.map((t) => [t.k, t.n]) },
      { k: 'phase', label: 'When', type: 'select', v: 'now', opts: [['now', 'Now'], ['next', 'Next'], ['later', 'Later']] }, { k: 'stat', label: 'Stat it raises', type: 'select', v: 'cns', opts: statOpts }],
    onSave: (v) => {
      if (!v.title) return;
      const minSort = S.quests.reduce((m, q) => Math.min(m, q.sort || 0), 0);
      const q = { id: uuid(), title: v.title, theme: v.theme, phase: v.phase, stat: v.stat, notes: '', steps: [], done: false, done_at: null, sort: minSort - 1 };
      S.quests.unshift(q); store.insertRow('mission_quests', q); render(); openQuest(q.id);
    }
  });
}

/** Open a quest's detail sheet, keeping the sheet's scroll position. */
function openQuest(id) {
  const q = S.quests.find((x) => x.id === id); if (!q) return;
  const sheet = $('#modal .sheet'), keep = sheet ? sheet.scrollTop : 0;
  openSheet(V.questSheet(q), false);
  const s2 = $('#modal .sheet'); if (s2) s2.scrollTop = keep;
}

/* ---------------- menu ---------------- */

/** The menu sheet: account, What's new, how it works, settings, sign out. */
function openMenu() {
  openSheet('<h3>Mission Control</h3><p class="sub">Signed in as ' + V.esc(store.user.email) + '</p>' +
    '<div class="menu"><button class="btn pick" data-a="howto">How Mission Control works</button><button class="btn pick" data-a="install">Add it to your home screen</button>' +
    '<button class="btn pick" data-a="moreto" data-id="alerts">Notifications</button><button class="btn pick" data-a="changelog">Change log</button><button class="btn pick" data-a="settings">Settings</button><button class="btn pick" data-a="refresh">Reload my data</button><button class="btn pick danger" data-a="signout">Sign out</button></div>' +
    '<div class="btns"><span class="sub">' + V.esc(CHANGELOG[CHANGELOG.length - 1].versions) + '</span><span class="sp"></span><button class="btn" data-a="mclose">Close</button></div>', false);
}

/** Release notes as HTML. */
const releaseHtml = (r) => '<div class="rel"><div class="t">' + V.esc(r.title) + ' <span class="sub">' + V.fmtD(r.id.slice(0, 10)) + '</span></div><ul>' + r.items.map((i) => '<li><span class="pill ' + (i.kind === 'action' ? 'u' : i.kind === 'new' ? 'b' : '') + '">' + V.esc(i.kind) + '</span> ' + V.esc(i.text) + '</li>').join('') + '</ul></div>';

/** Show the newest release once per device. */
function maybeWhatsNew() {
  const last = CHANGELOG[CHANGELOG.length - 1];
  let seen = null; try { seen = localStorage.getItem('mission:seen'); } catch (e) { return; }
  if (seen === last.id) return;
  try { localStorage.setItem('mission:seen', last.id); } catch (e) { /* ignore */ }
  openSheet('<h3>What’s new</h3>' + releaseHtml(last) + '<div class="btns"><span class="sp"></span><button class="btn pri" data-a="mclose">Got it</button></div>', false);
}

/* ---------------- actions ---------------- */

const A = {
  tab: (el, id) => { ui.tab = id; ui.goal = null; if (location.hash !== '#' + id) history.replaceState(null, '', '#' + id); render(); window.scrollTo(0, 0); },
  more: () => openSheet('<h3>More</h3>' + V.MORE.map((k) => '<button class="btn pick" data-a="moreto" data-id="' + k + '"><span class="mark c-' + TAB_LOOK[k].color + '">' + icon(TAB_LOOK[k].icon) + '</span><span class="grow">' + V.TABS.find((t) => t[0] === k)[1] + '<span class="sub">' + { alerts: 'Turn on notifications and pick the times', notes: 'Raw, dated notes to sort later', quests: 'Every project and idea, by phase', money: 'Bills, purchases, debts, analytics', plan: 'The 90-day sprint, rules, coach log', hero: 'Levels, stats and unlocks' }[k] + '</span></span></button>').join('') + '<div class="btns"><span class="sp"></span><button class="btn" data-a="mclose">Close</button></div>', false),
  moreto: (el, id) => { closeSheet(); A.tab(el, id); },
  menu: () => openMenu(),
  mclose: () => closeSheet(),
  mdel: (el) => armOr(el, () => { const f = modalCtx && modalCtx.del; closeSheet(); if (f) f(); }),

  /* Today */
  hfull: (el, id) => { const t = tday(); mutate(() => { const r = dayRec(t); if (r.done[id] === 'full') delete r.done[id]; else r.done[id] = 'full'; store.saveDay(t); }); },
  hfloor: (el, id) => { const t = tday(); mutate(() => { const r = dayRec(t); if (r.done[id] === 'floor') delete r.done[id]; else r.done[id] = 'floor'; store.saveDay(t); }); },
  ptoggle: (el, id) => { const t = tday(); mutate(() => { const p = dayRec(t).top4.find((x) => x.id === id); if (p) p.done = !p.done; store.saveDay(t); }); },
  pdel: (el, id) => { const t = tday(); mutate(() => { const r = dayRec(t); r.top4 = r.top4.filter((x) => x.id !== id); store.saveDay(t); }); },
  pquest: () => {
    const have = dayRec(tday()).top4.length, qs = S.quests.filter((q) => !q.done && q.phase === 'now');
    openSheet('<h3>Pull from Now quests</h3>' + (have >= 4 ? '<p class="empty">Your Top 4 is full.</p>' : '') +
      (qs.map((q) => '<button class="btn pick" data-a="ppick" data-id="' + q.id + '"' + (have >= 4 ? ' disabled' : '') + '>' + V.esc(q.title) + '<div class="sub">' + V.esc((THEMES.find((t) => t.k === q.theme) || {}).n || '') + '</div></button>').join('') || '<p class="empty">No quests in Now.</p>') +
      '<div class="btns"><span class="sp"></span><button class="btn" data-a="mclose">Close</button></div>', false);
  },
  ppick: (el, id) => { const q = S.quests.find((x) => x.id === id), t = tday(); closeSheet(); if (!q) return; mutate(() => { const r = dayRec(t); if (r.top4.length < 4) r.top4.push({ id: sid(), t: q.title, s: q.stat, done: false, q: q.id }); store.saveDay(t); }); },
  redittog: () => { ui.redit = !ui.redit; render(); },
  redit: (el, id) => editRoutine(id),
  radd: () => editRoutine(),
  wavego: () => { const ws = L.waveStatus(S); if (!ws.ready) return; S.profile.wave = ws.next.n; store.saveProfile(); render(); toast('Wave ' + ws.next.n + ' started. New habits are on Today.', true); },

  /* Plan */
  tgt: (el, id) => { const x = (S.profile.plan.targets || []).find((t) => t.id === id); if (!x) return; x.done = !x.done; store.saveProfile(); render(); if (x.done) toast('Target reached', true); },
  mlog: () => formSheet({
    title: 'Log a number', save: 'Log it',
    fields: [{ k: 'metric', label: 'What', type: 'select', v: 'credit_score', opts: METRICS.map((m) => [m.k, m.n + (m.unit ? ' (' + m.unit + ')' : '')]) }, { k: 'value', label: 'Value', type: 'number' }, { k: 'measured_on', label: 'Date', type: 'date', v: tday() }],
    onSave: (v) => { if (v.value == null) return; const r = { id: uuid(), metric: v.metric, value: v.value, measured_on: v.measured_on || tday(), note: '' }; S.metrics.push(r); store.insertRow('mission_metrics', r); render(); toast('Logged'); }
  }),
  copyline: async () => {
    const line = L.weeklyLine(S);
    try { await navigator.clipboard.writeText(line); toast('Copied. Paste it in your text to them.'); }
    catch (e) { const el = $('#wline'); if (el) { const r = document.createRange(); r.selectNodeContents(el); const s = getSelection(); s.removeAllRanges(); s.addRange(r); } toast('Selected. Copy it from the screen.'); }
  },
  partner: () => formSheet({
    title: 'Accountability person', fields: [{ k: 'partner', label: 'Their name', v: (S.profile.settings || {}).partner || '', ph: 'Someone you respect' }],
    note: 'They get one line from you every Sunday. Mission Control never messages anyone for you.',
    onSave: (v) => { S.profile.settings = { ...(S.profile.settings || {}), partner: v.partner }; store.saveProfile(); render(); }
  }),

  /* Quests */
  qphase: (el, id) => { ui.qPhase = id; render(); },
  qtheme: (el, id) => { ui.qTheme = id; render(); },
  qopen: (el, id) => openQuest(id),
  qnew: () => newQuest(),
  qdone: (el, id) => { const q = S.quests.find((x) => x.id === id); mutate(() => { q.done = !q.done; q.done_at = q.done ? new Date().toISOString() : null; store.updateRow('mission_quests', q.id, { done: q.done, done_at: q.done_at }); }); },
  qstep: (el, id) => { const q = S.quests.find((x) => x.id === id), s = (q.steps || []).find((x) => x.id === el.dataset.t); if (!s) return; mutate(() => { s.d = !s.d; store.updateRow('mission_quests', q.id, { steps: q.steps }); }); openQuest(id); },
  qstepdel: (el, id) => { const q = S.quests.find((x) => x.id === id); mutate(() => { q.steps = q.steps.filter((x) => x.id !== el.dataset.t); store.updateRow('mission_quests', q.id, { steps: q.steps }); }); openQuest(id); },
  qdel: (el, id) => armOr(el, () => { closeSheet(); mutate(() => { S.quests = S.quests.filter((x) => x.id !== id); store.deleteRow('mission_quests', id); }); }),
  qtoday: (el, id) => { const q = S.quests.find((x) => x.id === id), t = tday(), r = dayRec(t); if (r.top4.length >= 4) { toast('Your Top 4 is full'); return; } mutate(() => { r.top4.push({ id: sid(), t: q.title, s: q.stat, done: false, q: q.id }); store.saveDay(t); }); toast('Added to today’s Top 4'); },

  /* Money */
  mtab: (el, id) => { ui.mTab = id; render(); },
  bfilter: (el, id) => { ui.bFilter = id; render(); },
  bopen: (el, id) => editBill(id), bnew: () => editBill(),
  bpaid: (el, id) => { const b = S.bills.find((x) => x.id === id), nd = L.nextDue(b); if (!nd) return; mutate(() => { b.paid = { ...(b.paid || {}) }; if (b.paid[nd.key]) delete b.paid[nd.key]; else b.paid[nd.key] = true; store.updateRow('mission_bills', b.id, { paid: b.paid }); }); },
  dopen: (el, id) => editDebt(id), dnew: () => editDebt(),
  dpay: (el, id) => {
    const d = S.debts.find((x) => x.id === id);
    formSheet({ title: 'Log payment: ' + d.name, save: 'Log it', fields: [{ k: 'amount', label: 'Amount paid ($)', type: 'number' }, { k: 'paid_on', label: 'Date', type: 'date', v: tday() }],
      onSave: (v) => { if (!(v.amount > 0)) return; mutate(() => { const p = { id: uuid(), debt_id: d.id, amount: v.amount, paid_on: v.paid_on || tday(), note: '' }; S.payments.push(p); store.insertRow('mission_debt_payments', p); }); toast(V.money(v.amount) + ' logged'); } });
  },
  byopen: (el, id) => editBuy(id), bynew: () => editBuy(),
  bygate: (el, id) => openSheet('<h3>Purchase gate</h3><p style="margin-bottom:12px">Check all three before you approve it.</p><div class="gate"><label><input type="checkbox"><span>It’s in this month’s plan, not an impulse.</span></label><label><input type="checkbox"><span>It raises income, health, looks, or output.</span></label><label><input type="checkbox"><span>I’m paying from the right bucket and this month’s bills are covered.</span></label></div><div class="btns"><span class="sp"></span><button class="btn" data-a="mclose">Not yet</button><button class="btn pri" id="gok" data-a="gateok" data-id="' + id + '" disabled>Approve</button></div>', false),
  gateok: (el, id) => { const p = S.purchases.find((x) => x.id === id); closeSheet(); p.status = 'approved'; store.updateRow('mission_purchases', p.id, { status: 'approved' }); render(); toast('Approved'); },
  bybought: (el, id) => { const p = S.purchases.find((x) => x.id === id); p.status = 'bought'; store.updateRow('mission_purchases', p.id, { status: 'bought' }); render(); },
  setprice: () => formSheet({ title: 'Subscriber price', fields: [{ k: 'p', label: 'Price per subscriber per month ($)', type: 'number', v: (S.profile.settings || {}).subPrice || DEFAULT_SUB_PRICE }],
    onSave: (v) => { if (v.p > 0) { S.profile.settings = { ...(S.profile.settings || {}), subPrice: v.p }; store.saveProfile(); render(); } } }),

  /* Menu */
  howto: () => openSheet('<h3>How it works</h3><ul class="howto">' +
    '<li><b>Check in twice a day.</b> Tap the button under the coach. Mornings he walks you through your creed, your goals and your first move. Evenings you report what got done. About two minutes each.</li>' +
    '<li><b>The coach</b> talks from your own record: days logged, goals, obstacles, and the plans you wrote for them. Tap the speaker to hear him.</li>' +
    '<li><b>Alerts:</b> turn on notifications and pick when he calls you.</li>' +
    '<li><b>I\u2019m stuck:</b> one question, one answer, and a short clock to get you moving.</li>' +
    '<li><b>Next rep:</b> the one thing to do now. Tap Drill it to run a timer.</li>' +
    '<li><b>Goal bars</b> fill as you finish chunks and milestones. Green is on track, yellow is slipping, orange is at risk, red is off track. The color compares your progress with the time used.</li>' +
    '<li><b>Drills:</b> everything for today, starting with one small step per goal. Low on energy? Tap Low focus and do those.</li>' +
    '<li><b>Notes:</b> drop anything in, raw. Later, put it in the plan or archive it.</li>' +
    '<li><b>Score:</b> the whole picture, plus where your effort went (80/20).</li>' +
    '<li><b>Habits</b> show for this wave. Tap the check for the full version, or <b>Floor</b> for the minimum on a hard day. A day is held when every habit gets one of the two.</li>' +
    '<li><b>Waves:</b> new habits open once you hold 10 of the last 14 days, not before the wave’s date. Start a wave from Today or Plan.</li>' +
    '<li><b>Top 4:</b> the four things that matter today. Pull them from your Now quests.</li>' +
    '<li><b>Never miss twice:</b> if yesterday slipped, Today says so. Hit every floor and the streak restarts.</li>' +
    '<li><b>XP and levels:</b> habits, Top 4, quest steps and finished quests all earn XP in a stat. Some purchases unlock at a level.</li>' +
    '<li><b>Money:</b> every bill has a price, due day and bucket. Purchases wait in a queue, then pass a three-question gate.</li>' +
    '<li><b>Sunday:</b> copy your weekly line on Plan and send it to your person, then do your review with Claude. Claude’s notes appear in the coach log.</li></ul>' +
    '<div class="btns"><span class="sp"></span><button class="btn pri" data-a="mclose">Close</button></div>', false),
  install: () => openSheet('<h3>Add to your home screen</h3><ul class="howto"><li><b>iPhone:</b> open this page in Safari, tap Share, then Add to Home Screen.</li><li><b>Android:</b> in Chrome, tap ⋮, then Install app (or Add to Home screen).</li><li>Open it from the icon. You stay signed in.</li></ul><div class="btns"><span class="sp"></span><button class="btn pri" data-a="mclose">Close</button></div>', false),
  changelog: () => openSheet('<h3>Change log</h3>' + CHANGELOG.slice().reverse().map(releaseHtml).join('') + '<div class="btns"><span class="sp"></span><button class="btn pri" data-a="mclose">Close</button></div>', false),
  settings: () => formSheet({
    title: 'Settings',
    fields: [
      { k: 'net', label: 'Net pay per paycheck ($)', type: 'number', v: ((S.profile.settings || {}).pay || {}).net, help: 'Take-home pay before the automatic split.' },
      { k: 'perMonth', label: 'How often you\u2019re paid', type: 'select', v: String(((S.profile.settings || {}).pay || {}).perMonth || ''), opts: [['', 'Not set'], ['4.33', 'Weekly'], ['2.17', 'Every two weeks'], ['2', 'Twice a month'], ['1', 'Monthly']] },
      { k: 'cool', label: 'Purchase cool-off (days)', type: 'number', v: (S.profile.settings || {}).cool || DEFAULT_COOL_DAYS },
      { k: 'subPrice', label: 'F5 subscriber price ($ per month)', type: 'number', v: (S.profile.settings || {}).subPrice || DEFAULT_SUB_PRICE }],
    onSave: (v) => {
      const cur = S.profile.settings || {};
      S.profile.settings = { ...cur, cool: clampInt(v.cool, 0, 90) ?? DEFAULT_COOL_DAYS, subPrice: v.subPrice > 0 ? v.subPrice : DEFAULT_SUB_PRICE,
        pay: { ...(cur.pay || {}), net: v.net > 0 ? v.net : null, perMonth: v.perMonth ? Number(v.perMonth) : null } };
      store.saveProfile(); render();
    }
  }),
  refresh: async () => { closeSheet(); toast('Reloading…'); try { await store.loadAll(); render(); toast('Up to date'); } catch (e) { toast('Couldn’t reach the server.'); } },
  signout: async () => { closeSheet(); await push.disable(); ui.push = null; await store.signOut(); ui.ready = false; render(); }
};

/** Goals, weeks, notes and lists live in goalapp.js; their taps join A. */
const goals = goalApp({ S, ui, store, render, mutate, formSheet, openSheet, toast, sid, uuid, tday, dayRec, $ });
Object.assign(A, goals.actions);
/** The coach's check-ins and drill timer live in coachapp.js. */
const coach = coachApp({ S, ui, store, render, mutate, toast, sid, tday, dayRec, openSheet, esc: V.esc, goals, $ });
Object.assign(A, coach.actions);
/** Phone notifications live in alertapp.js. */
const bells = alertApp({ S, ui, store, render, toast });
Object.assign(A, bells.actions);

/* ---------------- events ---------------- */

document.addEventListener('click', (e) => {
  const el = e.target.closest('[data-a]'); if (!el || el.disabled) return;
  if (el.closest('#mf') && el.type === 'submit') return;
  const f = A[el.dataset.a]; if (f) { e.preventDefault(); f(el, el.dataset.id, e); }
});

document.addEventListener('submit', async (e) => {
  const f = e.target; e.preventDefault();
  if (f.id === 'winform') return A.answer(f, 'ok');
  if (f.id === 'signin') {
    ui.busy = true; ui.signErr = ''; const em = $('#em').value.trim(), pw = $('#pw').value; render();
    const err = await store.signIn(em, pw); ui.busy = false;
    if (err) { ui.signErr = err; render(); $('#em').value = em; return; }
    await afterSignIn();
  } else if (f.id === 'mf' && modalCtx) {
    const o = modalCtx, v = formValues(o); closeSheet(); o.onSave(v);
  } else if (f.id === 'padd') {
    const v = $('#pi').value.trim(); if (!v) return; const t = tday(), to = $('#ps').value, f4 = $('#pf').value;
    const g = to.startsWith('g:') ? S.goals.find((x) => x.id === to.slice(2)) : null, s = g ? g.stat : to;
    mutate(() => { const r = dayRec(t); if (r.top4.length < 4) r.top4.push({ id: sid(), t: v, s, f: f4, ...(g ? { g: g.id } : {}), done: false }); store.saveDay(t); });
  } else if (f.id === 'qsadd') {
    const id = f.dataset.id, q = S.quests.find((x) => x.id === id), tx = $('#qsn').value.trim(); if (!tx || !q) return;
    q.steps = [...(q.steps || []), { id: sid(), t: tx, d: false }]; store.updateRow('mission_quests', q.id, { steps: q.steps }); render(); openQuest(id);
    const n = $('#qsn'); if (n) n.focus();
  } else goals.submit(f);
});

document.addEventListener('change', (e) => {
  const el = e.target;
  if (el.closest('#modal')) {
    syncWhen();
    const g = el.closest('.gate'); if (g) $('#gok').disabled = g.querySelectorAll('input:checked').length < 3;
  }
  goals.change(el); bells.change(el);
  if (el.dataset && el.dataset.qf) {
    const q = S.quests.find((x) => x.id === el.dataset.id); if (!q) return;
    const f = el.dataset.qf, v = el.value; if (f === 'title' && !v.trim()) return;
    q[f] = f === 'title' ? v.trim() : v; store.updateRow('mission_quests', q.id, { [f]: q[f] }); render();
  }
});

document.addEventListener('input', (e) => {
  goals.input(e.target);
  if (e.target.id === 'dn') { const t = tday(); dayRec(t).note = e.target.value; store.saveDay(t, 900); }
});
document.addEventListener('keydown', (e) => { if (e.key === 'Escape' && !$('#modal').hidden) closeSheet(); });
document.addEventListener('visibilitychange', async () => {
  if (document.hidden || !store.user) return;
  push.clearBadge(); if (ui.flow || ui.drill) return; // never reload under a running check-in
  render(); try { await store.loadAll(); render(); bells.check(); } catch (e) { /* stay on cached data */ }
});
window.addEventListener('hashchange', () => { const h = location.hash.slice(1); if (LINKS.includes(h) && ui.ready && store.user) { openLink(h); return; } if (V.TABS.some(([k]) => k === h)) { ui.tab = h; render(); } });

/* ---------------- start-up ---------------- */

/** #checkin in the address (the link in Claude's check-in messages) opens the check-in that's due. */
const LINKS = ['checkin', 'review'];
/** Open what a link points at: the check-in that's due, or the weekly review. */
function openLink(h) { if (h === 'review') { ui.tab = 'today'; history.replaceState(null, '', '#today'); render(); A.review(); } else openCheckin(); }
function openCheckin() {
  ui.tab = 'today'; history.replaceState(null, '', '#today'); render();
  const f = CV.isDue(S); if (f) coach.start(f); else toast('You already checked in. Good.');
}

/** After a session exists: show cache, load fresh data, then What's new. */
async function afterSignIn() {
  ui.ready = store.loadCache(); render();
  try { await store.loadAll(); ui.ready = true; render(); }
  catch (e) { if (!ui.ready) $('#view').innerHTML = '<div class="card"><h2>Can’t reach your data</h2><p class="empty">Check your connection, then reload the page.</p></div>'; return; }
  bells.start();
  if (ui.link) { const h = ui.link; ui.link = ''; openLink(h); } else maybeWhatsNew();
}

/** Boot: service worker, tab from the address, session, data. */
async function boot(client) {
  const h = location.hash.slice(1); if (V.TABS.some(([k]) => k === h)) ui.tab = h; ui.link = LINKS.includes(h) ? h : '';
  // Tapping a notification while the app is open: the service worker says where to go.
  if ('serviceWorker' in navigator) navigator.serviceWorker.addEventListener('message', (e) => { const g = e.data && e.data.go; if (/^#[a-z]+$/.test(g || '')) { closeSheet(); if (location.hash === g) history.replaceState(null, '', '#'); location.hash = g; } });
  if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
  store.setErrorHandler((msg) => { toast(msg); render(); });
  store.initClient(client);
  await store.currentUser();
  if (!store.user) { render(); return; }
  await afterSignIn();
}

// Tests pass a fake client through window.__missionClient before this module runs.
boot(window.__missionClient);
