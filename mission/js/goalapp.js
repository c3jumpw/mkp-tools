/**
 * =========================================================================
 * goalapp.js — taps, forms and saves for goals, weeks, notes and lists
 * =========================================================================
 * PURPOSE
 *   The behavior behind goalviews.js. app.js owns the shared pieces (state,
 *   sheet, toast, render) and passes them in, so this file stays free of
 *   start-up code.
 *
 * DATA FLOW
 *   tap or form -> change S -> render -> save the one row that changed.
 *   Goal checks, checklist checks and readings are keys in today's
 *   mission_days.done (see goallogic.js for the key shapes).
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  Original notes: read, filter, link. A goal, step or
 *                   priority made from a note keeps a link to it.
 *   v3  2026-12-25  The coach can turn a note into a goal or a step.
 * =========================================================================
 */
import { STATS, AREAS, SPACES, HORIZONS, GSTATUS } from './config.js';
import * as L from './logic.js';
import * as G from './goallogic.js';
import * as GV from './goalviews.js';
import * as NV from './noteviews.js';
import * as N from './notelogic.js';

const opt = (list) => list.map((x) => [x.k, x.n]);
const FOCUS = [['deep', 'Deep focus (creative, hard thinking)'], ['low', 'Low focus (emails, errands)']];
/** The stat a new goal raises, by area. */
const AREA_STAT = { finance: 'mon', career: 'ski', business: 'mon', health: 'hea', looks: 'loo', spiritual: 'rel', social: 'lov', mind: 'cns', home: 'cns' };

/**
 * Build the action map and form handlers.
 * @param {object} c {S, ui, store, render, mutate, formSheet, openSheet, closeSheet, toast, armOr, sid, uuid, tday, dayRec, $}
 * @returns {{actions:object, submit:Function, change:Function, input:Function}}
 */
export function goalApp(c) {
  const { S, ui, store, render, mutate, formSheet, openSheet, toast, sid, uuid, tday, dayRec, $ } = c;
  const goal = (id) => S.goals.find((g) => g.id === id);
  const saveGoal = (g, ...keys) => store.updateRow('mission_goals', g.id, Object.fromEntries(keys.map((k) => [k, g[k]])));
  const week = (w) => (S.weeks[w] = S.weeks[w] || { priorities: [], review: {} });
  const saveSettings = (patch) => { S.profile.settings = { ...(S.profile.settings || {}), ...patch }; store.saveProfile(); render(); };
  const goalOpts = (none) => [['', none], ...G.byStatus(S, 'active').map((g) => [g.id, g.statement])];

  /** Redraw only the note lists, so typing and scrolling keep their place. */
  function lists() { if ($('#nlist')) $('#nlist').innerHTML = NV.noteList(S, ui); if ($('#alist')) $('#alist').innerHTML = NV.archiveList(S, ui); }

  /** Flip a key in today's done map and save. */
  const flip = (key) => mutate(() => { const t = tday(), r = dayRec(t); if (r.done[key]) delete r.done[key]; else r.done[key] = 'full'; store.saveDay(t); });

  /** Add something to a week's priorities. @returns {boolean} whether it was added */
  function addToWeek(w, text, goalId, noteId) {
    const x = week(w);
    if (x.priorities.some((p) => p.t === text)) { toast('Already in this week'); return false; }
    x.priorities.push({ id: sid(), t: text, g: goalId || null, state: 'open', ...(noteId ? { note: noteId } : {}) });
    store.saveWeek(w); render();
    toast(x.priorities.length > 3 ? 'Added. That’s ' + x.priorities.length + ' for the week; 3 is plenty.' : 'Added to this week');
    return true;
  }

  /** Insert a goal row. @returns {object} the goal */
  function addGoal(row) {
    const g = { id: uuid(), statement: '', short: '', why: '', space: 'MKP', area: 'mind', horizon: '3m', status: 'new', start_on: tday(), deadline: null, mode: 'milestones', count_now: 0, target: null, unit: '', habit_id: null, health: 'auto', give_up: '', obstacles: [], milestones: [], daily: [], story: '', stat: 'cns', sort: S.goals.reduce((m, x) => Math.max(m, x.sort || 0), 0) + 1, done_at: null, ...row };
    S.goals.push(g); store.insertRow('mission_goals', g); return g;
  }

  /** Move a goal between lists, stamping or clearing its finish time. */
  function moveGoal(g, to) {
    mutate(() => {
      // The clock starts when a goal becomes a big goal, unless a later start is set.
      if (to === 'active' && (g.status === 'new' || g.status === 'upcoming') && !(g.start_on > tday())) g.start_on = tday();
      g.status = to; g.done_at = to === 'done' ? g.done_at || new Date().toISOString() : null;
      saveGoal(g, 'status', 'done_at', 'start_on');
    });
  }

  /** Edit a goal's main facts. */
  function editGoal(id) {
    const g = goal(id); if (!g) return;
    const habits = S.routine.filter((h) => !h.info).map((h) => [h.id, h.label]);
    formSheet({
      title: 'Edit goal',
      fields: [
        { k: 'statement', label: 'The goal in one plain sentence', type: 'textarea', v: g.statement, help: 'Say it so a 6th grader gets it. Include the number and the date if it has one.' },
        { k: 'short', label: 'Nickname (one or two words)', v: g.short, ph: 'Security+' }, { k: 'why', label: 'Why it matters', type: 'textarea', v: g.why },
        { k: 'space', label: 'Personal or business', type: 'select', v: g.space, opts: opt(SPACES) }, { k: 'area', label: 'Area', type: 'select', v: g.area, opts: opt(AREAS) },
        { k: 'horizon', label: 'Time frame', type: 'select', v: g.horizon, opts: opt(HORIZONS) },
        { k: 'start_on', label: 'Start', type: 'date', v: g.start_on }, { k: 'deadline', label: 'Hard deadline', type: 'date', v: g.deadline },
        { k: 'give_up', label: 'What I’ll give up for it', type: 'textarea', v: g.give_up },
        { k: 'mode', label: 'How to measure it', type: 'select', v: g.mode, opts: [['milestones', 'Milestones finished'], ['count', 'A number I update'], ['habit', 'Days I did a habit']] },
        { k: 'habit_id', label: 'Which habit', type: 'select', v: g.habit_id || (habits[0] || [''])[0], opts: habits, when: ['mode', 'habit'] },
        { k: 'target', label: 'Target number', type: 'number', v: g.target, help: 'Used when you measure by a number or a habit.' }, { k: 'unit', label: 'Counted in', v: g.unit, ph: 'days, clients, dollars' },
        { k: 'stat', label: 'Stat it raises', type: 'select', v: g.stat, opts: opt(STATS) }
      ],
      del: () => { ui.goal = null; mutate(() => { S.goals = S.goals.filter((x) => x.id !== g.id); S.notes.forEach((n) => { if (n.goal_id === g.id) n.goal_id = null; }); store.deleteRow('mission_goals', g.id); }); },
      onSave: (v) => mutate(() => {
        const row = { ...v, statement: v.statement || g.statement, start_on: v.start_on || null, deadline: v.deadline || null, habit_id: v.mode === 'habit' ? v.habit_id || null : null, target: v.target > 0 ? v.target : null };
        Object.assign(g, row); store.updateRow('mission_goals', g.id, row);
      })
    });
  }

  /** Add or edit a milestone. */
  function editMilestone(id, mid) {
    const g = goal(id); if (!g) return; const m = (g.milestones || []).find((x) => x.id === mid);
    formSheet({
      title: m ? 'Edit milestone' : 'Add milestone',
      fields: [{ k: 't', label: 'What will be true?', v: m && m.t }, { k: 'due', label: 'By when', type: 'date', v: m && m.due }, { k: 'chunks', label: 'Chunks, one per line', type: 'textarea', v: m ? (m.chunks || []).map((x) => x.t).join('\n') : '', help: 'Each one small enough for a single sitting.' }],
      del: m ? () => mutate(() => { g.milestones = g.milestones.filter((x) => x.id !== mid); saveGoal(g, 'milestones'); }) : null,
      onSave: (v) => {
        if (!v.t) return;
        // Lines that match an existing chunk keep its check.
        const old = (m && m.chunks) || [], chunks = v.chunks.split('\n').map((s) => s.trim()).filter(Boolean).map((t) => old.find((x) => x.t === t) || { id: sid(), t, d: false });
        mutate(() => { if (m) Object.assign(m, { t: v.t, due: v.due || null, chunks }); else g.milestones = [...(g.milestones || []), { id: sid(), t: v.t, due: v.due || null, d: false, chunks }]; saveGoal(g, 'milestones'); });
      }
    });
  }

  /** Add or edit an obstacle and its plan. */
  function editObstacle(id, oid) {
    const g = goal(id); if (!g) return; const o = (g.obstacles || []).find((x) => x.id === oid);
    formSheet({
      title: o ? 'Edit obstacle' : 'What could stop you?', note: 'Main ones only. Each gets a plan you can put on your week or your day.',
      fields: [{ k: 'o', label: 'Obstacle', type: 'textarea', v: o && o.o }, { k: 'p', label: 'Plan: when it happens, I will…', type: 'textarea', v: o && o.p }],
      del: o ? () => mutate(() => { g.obstacles = g.obstacles.filter((x) => x.id !== oid); saveGoal(g, 'obstacles'); }) : null,
      onSave: (v) => { if (!v.o) return; mutate(() => { if (o) Object.assign(o, v); else g.obstacles = [...(g.obstacles || []), { id: sid(), ...v }]; saveGoal(g, 'obstacles'); }); }
    });
  }

  /** Goals a note can link to: any that isn't dropped, or that a note already uses. */
  const linkOpts = () => [['', 'No goal yet'], ...S.goals.filter((g) => g.status !== 'dropped' || S.notes.some((n) => n.goal_id === g.id)).map((g) => [g.id, g.short || g.statement])];

  /** Change what a note is linked to. Its words, date and source stay as they are. */
  function linkNote(id) {
    const n = S.notes.find((x) => x.id === id); if (!n) return;
    formSheet({
      title: 'Goal and area', note: 'The note itself doesn’t change.',
      fields: [{ k: 'g', label: 'Goal', type: 'select', v: n.goal_id || '', opts: linkOpts() }, { k: 'area', label: 'Area', type: 'select', v: n.area || '', opts: [['', 'No area yet'], ...opt(AREAS)] }],
      onSave: (v) => { const row = { goal_id: v.g || null, area: v.area || null }; Object.assign(n, row); store.updateRow('mission_notes', id, row); render(); toast('Saved'); }
    });
  }

  /** Turn a raw note into part of the plan, and link the two. */
  function planNote(id) {
    const n = S.notes.find((x) => x.id === id); if (!n) return;
    const short = N.firstLine(n.body).slice(0, 160), was = n.goal_id && goal(n.goal_id);
    formSheet({
      title: 'Put it in the plan', save: 'Do it', note: was ? 'This note is linked to “' + (was.short || was.statement) + '”. A note links to one goal, so picking another moves it.' : '',
      fields: [{ k: 'how', label: 'Turn this note into', type: 'select', v: 'goal', opts: [['goal', 'A new goal'], ['week', 'A priority this week'], ['daily', 'A small daily step'], ['mile', 'A milestone'], ['attach', 'Just attach it to a goal']] },
        { k: 't', label: 'In plain words', type: 'textarea', v: short }, { k: 'g', label: 'For which goal', type: 'select', v: n.goal_id || '', opts: linkOpts() }],
      onSave: (v) => {
        const t = v.t || short, g = goal(v.g);
        if (['daily', 'mile', 'attach'].includes(v.how) && !g) { toast('Pick a goal for that one'); return; }
        let gid = v.g || null;
        if (v.how === 'goal') gid = addGoal({ statement: t, area: n.area || 'mind', stat: AREA_STAT[n.area] || 'cns' }).id;
        if (v.how === 'week') addToWeek(G.weekOf(tday()), t, gid, n.id);
        if (v.how === 'daily') { g.daily = [...(g.daily || []), { id: sid(), t, b: 'low', note: n.id }]; saveGoal(g, 'daily'); }
        if (v.how === 'mile') { g.milestones = [...(g.milestones || []), { id: sid(), t, due: null, d: false, chunks: [], note: n.id }]; saveGoal(g, 'milestones'); }
        n.state = 'in_plan'; n.goal_id = gid; store.updateRow('mission_notes', n.id, { state: n.state, goal_id: n.goal_id });
        render(); toast('In the plan');
      }
    });
  }

  /** Add raw notes. @param {string[]} bodies */
  function addNotes(bodies, date, goalId) {
    for (const body of bodies) {
      // Typed here, so not an original: typos can be fixed. A back-dated note has no real time.
      const n = { id: uuid(), body, state: goalId ? 'in_plan' : 'unsorted', goal_id: goalId || null, area: null, noted_on: date || tday(), source: 'app', original: false, time_known: !date || date === tday() };
      S.notes.unshift({ ...n, created_at: new Date().toISOString() }); store.insertRow('mission_notes', n);
    }
    render(); toast(bodies.length === 1 ? 'Saved' : bodies.length + ' notes saved');
  }

  /**
   * The weekly review: quarter goals, 80/20, easier, next week. Friday to
   * Sunday it plans next week; earlier in the week it plans the current one.
   */
  function review() {
    const t = tday(), cur = G.weekOf(t), wd = L.parseYmd(t).getDay(), plan = wd === 0 || wd >= 5 ? L.addDays(cur, 7) : cur;
    const r = week(cur).review, next = week(plan).priorities;
    formSheet({
      title: 'Weekly review', save: 'Save the review', html: GV.reviewIntro(S),
      fields: [
        { k: 'keep', label: '80/20: which few things got most of the results?', type: 'textarea', v: r.keep },
        { k: 'cut', label: 'What took time and gave little? Cut or shrink it.', type: 'textarea', v: r.cut },
        { k: 'easier', label: 'How can I make this easier and simpler on myself?', type: 'textarea', v: r.easier },
        { k: 'space', label: 'What can I set up so I don’t need willpower?', type: 'textarea', v: r.space, help: 'Bag by the door, phone in another room, app off the home screen.' },
        { k: 'rule', label: 'One rule to add (optional)', v: r.rule, help: 'It joins The rules on Plan.' },
        ...[0, 1, 2].flatMap((i) => [{ k: 'p' + i, label: (plan === cur ? 'This week' : 'Next week') + ', priority ' + (i + 1), v: next[i] && next[i].t }, { k: 'g' + i, label: 'For which goal', type: 'select', v: (next[i] && next[i].g) || '', opts: goalOpts('No goal') }])
      ],
      onSave: (v) => {
        const isNew = v.rule && v.rule !== r.rule;
        week(cur).review = { keep: v.keep, cut: v.cut, easier: v.easier, space: v.space, rule: v.rule };
        const three = [0, 1, 2].filter((i) => v['p' + i]).map((i) => (next[i] ? { ...next[i], t: v['p' + i], g: v['g' + i] || null } : { id: sid(), t: v['p' + i], g: v['g' + i] || null, state: 'open' }));
        week(plan).priorities = [...three, ...next.slice(3)];
        store.saveWeek(cur); if (plan !== cur) store.saveWeek(plan);
        if (isNew) { S.profile.plan = { ...S.profile.plan, rules: [...(S.profile.plan.rules || []), v.rule] }; store.saveProfile(); }
        render(); toast('Review saved');
      }
    });
  }

  /** Create or edit a reusable checklist. */
  function editList(id) {
    const lists = (S.profile.settings || {}).lists || [], l = lists.find((x) => x.id === id);
    formSheet({
      title: l ? 'Edit checklist' : 'New checklist',
      fields: [{ k: 'n', label: 'Name', v: l && l.n }, { k: 'items', label: 'Steps, one per line', type: 'textarea', v: l ? l.items.map((i) => i.t).join('\n') : '' }],
      del: l ? () => saveSettings({ lists: lists.filter((x) => x.id !== id) }) : null,
      onSave: (v) => {
        const items = v.items.split('\n').map((s) => s.trim()).filter(Boolean).map((t) => ((l && l.items.find((i) => i.t === t)) || { id: sid(), t }));
        if (!v.n || !items.length) { toast('Give it a name and at least one step'); return; }
        const row = { id: l ? l.id : sid(), n: v.n, items };
        ui.open = row.id; saveSettings({ lists: l ? lists.map((x) => (x.id === id ? row : x)) : [...lists, row] });
      }
    });
  }

  const actions = {
    /* Today */
    gact: (el, k) => flip(k),
    lck: (el, k) => flip(k),
    focus: (el, k) => { ui.focus = k; render(); },
    lopen: (el, id) => { ui.open = ui.open === id ? null : id; render(); },
    ledit: (el, id) => editList(id),
    creed: () => { const s = S.profile.settings || {}, m = s.moment || {}; formSheet({
      title: 'My creed', note: 'The few lines you say to yourself every morning and night.',
      fields: [{ k: 'creed', label: 'Creed', type: 'textarea', v: s.creed }, { k: 'am', label: 'Morning: I read it right after…', v: m.am, ph: 'my morning prayer' }, { k: 'pm', label: 'Evening: I read it right after…', v: m.pm, ph: 'I pack my gym bag' }],
      onSave: (v) => saveSettings({ creed: v.creed, moment: { am: v.am, pm: v.pm } }) }); },
    recadd: () => formSheet({
      title: 'Add recovery time', note: 'Protected time with nothing in it, after something that drains you.',
      fields: [{ k: 't', label: 'After what?', type: 'select', v: 'After a long event', opts: ['After a long event', 'After the commute', 'After work', 'After the gym', 'After soccer', 'Between meetings'].map((x) => [x, x]) }, { k: 'at', label: 'Starts at', type: 'time' }, { k: 'min', label: 'How long', type: 'select', v: '30', opts: [['15', '15 minutes'], ['30', '30 minutes'], ['45', '45 minutes'], ['60', '1 hour'], ['90', '1.5 hours']] }],
      onSave: (v) => { const t = tday(), r = dayRec(t); r.blocks = [...(r.blocks || []), { id: sid(), t: v.t, at: v.at || '', min: Number(v.min) }]; store.saveDay(t); render(); } }),
    recdel: (el, id) => { const t = tday(), r = dayRec(t); r.blocks = (r.blocks || []).filter((b) => b.id !== id); store.saveDay(t); render(); },

    /* Week */
    wadd: (el, w) => formSheet({ title: 'Add to this week', fields: [{ k: 't', label: 'What would make this week a win?' }, { k: 'g', label: 'For which goal', type: 'select', v: '', opts: goalOpts('No goal') }], onSave: (v) => { if (v.t) addToWeek(w, v.t, v.g); } }),
    wedit: () => { ui.wedit = !ui.wedit; render(); },
    wdone: (el, id) => { const p = week(el.dataset.w).priorities.find((x) => x.id === id); if (!p) return; p.state = p.state === 'done' ? 'going' : 'done'; store.saveWeek(el.dataset.w); render(); if (p.state === 'done') toast('Priority done'); },
    wgoing: (el, id) => { const p = week(el.dataset.w).priorities.find((x) => x.id === id); if (!p) return; p.state = p.state === 'going' ? 'open' : 'going'; store.saveWeek(el.dataset.w); render(); },
    wdel: (el, id) => { const x = week(el.dataset.w); x.priorities = x.priorities.filter((p) => p.id !== id); store.saveWeek(el.dataset.w); render(); },
    review: () => review(),

    /* Goals */
    gopen: (el, id) => { ui.goal = id; ui.tab = 'goals'; history.replaceState(null, '', '#goals'); render(); window.scrollTo(0, 0); },
    gback: () => { ui.goal = null; render(); window.scrollTo(0, 0); },
    gfilter: (el, id) => { ui.gf[el.dataset.k] = id; render(); },
    gmove: (el, id) => { const g = goal(id); moveGoal(g, el.dataset.to); toast(el.dataset.to === 'active' ? 'Now a big goal' : 'Moved to Upcoming'); },
    gdone: (el, id) => { const g = goal(id); moveGoal(g, 'done'); },
    gedit: (el, id) => editGoal(id),
    gcount: (el, id) => { const g = goal(id); formSheet({ title: 'Update the count', fields: [{ k: 'n', label: 'Where are you now?' + (g.unit ? ' (' + g.unit + ')' : ''), type: 'number', v: g.count_now }], onSave: (v) => { if (v.n == null) return; mutate(() => { g.count_now = v.n; saveGoal(g, 'count_now'); }); } }); },
    gstory: (el, id) => { const g = goal(id); formSheet({ title: 'The day it’s done', note: g.statement, fields: [{ k: 'story', label: 'Write it like it just happened', type: 'textarea', v: g.story, rows: 9, help: 'Where are you? Who’s with you? What did you just do? What’s different now?' }], onSave: (v) => mutate(() => { g.story = v.story; saveGoal(g, 'story'); }) }); },
    gms: (el, id) => { const g = goal(id), m = g.milestones.find((x) => x.id === el.dataset.m); if (!m) return; mutate(() => { m.d = !m.d; m.d_on = m.d ? tday() : null; saveGoal(g, 'milestones'); }); },
    gchunk: (el, id) => {
      const g = goal(id), m = g.milestones.find((x) => x.id === el.dataset.m), k = m && m.chunks.find((x) => x.id === el.dataset.t); if (!k) return;
      // The last chunk finishes the milestone; un-checking one reopens it.
      mutate(() => { k.d = !k.d; const all = m.chunks.every((x) => x.d); if (all !== !!m.d) { m.d = all; m.d_on = all ? tday() : null; } saveGoal(g, 'milestones'); });
    },
    gmsedit: (el, id) => editMilestone(id, el.dataset.m),
    gchunkadd: (el, id) => { const g = goal(id), m = g.milestones.find((x) => x.id === el.dataset.m); formSheet({ title: 'Break it down', note: m.t, fields: [{ k: 'x', label: 'Chunks, one per line', type: 'textarea' }], onSave: (v) => { const add = v.x.split('\n').map((s) => s.trim()).filter(Boolean); if (!add.length) return; mutate(() => { m.chunks = [...(m.chunks || []), ...add.map((t) => ({ id: sid(), t, d: false }))]; saveGoal(g, 'milestones'); }); } }); },
    gactdel: (el, id) => { const g = goal(id); g.daily = g.daily.filter((a) => a.id !== el.dataset.t); saveGoal(g, 'daily'); render(); },
    gobedit: (el, id) => editObstacle(id, el.dataset.t),
    toweek: (el) => addToWeek(G.weekOf(tday()), el.dataset.t, el.dataset.g),
    today4: (el) => { const t = tday(), r = dayRec(t), g = goal(el.dataset.g); if (r.top4.length >= 4) { toast('Your Top 4 is full'); return; } r.top4.push({ id: sid(), t: el.dataset.t, s: g.stat, g: g.id, f: 'deep', done: false }); store.saveDay(t); render(); toast('Added to today’s Top 4'); },
    todaily: (el) => { const g = goal(el.dataset.g); if ((g.daily || []).some((a) => a.t === el.dataset.t)) { toast('Already a daily step'); return; } g.daily = [...(g.daily || []), { id: sid(), t: el.dataset.t, b: 'low' }]; saveGoal(g, 'daily'); render(); toast('Now a daily step'); },

    /* Notes */
    nfilter: (el, id) => { ui.nf[el.dataset.k] = id; ui.nf.n = NV.PAGE; render(); },
    nmode: (el, id) => { ui.nmode = id; render(); },
    nclear: () => { Object.assign(ui.af, { goal: 'all', area: 'all', source: 'all', state: 'all', q: '', n: NV.PAGE }); render(); },
    nmore: (el, id) => { ui[id].n += NV.PAGE; lists(); },
    nshowall: (el, id) => { const card = el.closest('.note'), top = card && card.getBoundingClientRect().top; ui.nopen[id] = !ui.nopen[id]; lists(); if (!ui.nopen[id] && top < 0) { const b = document.querySelector('[data-a=nshowall][data-id="' + id + '"]'); if (b) b.closest('.note').scrollIntoView({ block: 'start' }); } },
    noteopen: (el, id) => { const n = S.notes.find((x) => x.id === id); if (n) openSheet(NV.noteSheet(S, n), false); },
    nlink: (el, id) => linkNote(id),
    nstate: (el, id) => { const n = S.notes.find((x) => x.id === id); n.state = el.dataset.to; store.updateRow('mission_notes', id, { state: n.state }); render(); },
    nplan: (el, id) => planNote(id),
    // Only for notes typed in this app. Originals have no Edit button, and the database refuses the change anyway.
    nedit: (el, id) => { const n = S.notes.find((x) => x.id === id); if (!n || N.locked(n)) return; formSheet({
      title: 'Edit note', fields: [{ k: 'body', label: 'Note', type: 'textarea', v: n.body, rows: 6 }, { k: 'noted_on', label: 'Date', type: 'date', v: String(n.noted_on) }, { k: 'area', label: 'Area', type: 'select', v: n.area || '', opts: [['', 'None'], ...opt(AREAS)] }],
      del: () => { S.notes = S.notes.filter((x) => x.id !== id); store.deleteRow('mission_notes', id); render(); },
      onSave: (v) => { if (!v.body) return; const row = { body: v.body, noted_on: v.noted_on || n.noted_on, area: v.area || null }; Object.assign(n, row); store.updateRow('mission_notes', id, row); render(); } }); },
    rulesedit: () => formSheet({ title: 'The rules', fields: [{ k: 'r', label: 'One rule per line', type: 'textarea', rows: 9, v: (S.profile.plan.rules || []).join('\n') }], onSave: (v) => { S.profile.plan = { ...S.profile.plan, rules: v.r.split('\n').map((s) => s.trim()).filter(Boolean) }; store.saveProfile(); render(); } })
  };

  /** Mark a note as used and link it to a goal. */
  function useNote(n, gid) { n.state = 'in_plan'; n.goal_id = gid; store.updateRow('mission_notes', n.id, { state: n.state, goal_id: gid }); }

  return {
    actions,
    /** The stat an area feeds. */
    statFor: (area) => AREA_STAT[area] || 'cns',
    /** Make a new goal from a note's own words and link the two. */
    noteToGoal(n, text) { useNote(n, addGoal({ statement: text, area: n.area || 'mind', space: n.area === 'business' ? 'MKC' : 'MKP', stat: AREA_STAT[n.area] || 'cns' }).id); },
    /** Add a note's words as a chunk of the goal's next milestone, or as a new milestone when there is none. */
    noteToStep(n, goalId, text) {
      const g = goal(goalId), m = g && G.nextMilestone(g); if (!g) return;
      if (m) m.chunks = [...(m.chunks || []), { id: sid(), t: text, d: false, note: n.id }]; else g.milestones = [...(g.milestones || []), { id: sid(), t: text, due: null, d: false, chunks: [], note: n.id }];
      saveGoal(g, 'milestones'); useNote(n, g.id);
    },
    /** Handle this file's forms. @returns {boolean} whether the form was ours */
    submit(f) {
      if (f.id === 'gquick') { const s = $('#gqi').value.trim(); if (s) { const a = ui.gf.area, area = a === 'all' ? 'mind' : a; addGoal({ statement: s, area, stat: AREA_STAT[area], space: ui.gf.space === 'all' ? 'MKP' : ui.gf.space, horizon: ui.gf.horizon === 'all' ? '3m' : ui.gf.horizon }); render(); toast('Added to New goals'); } return true; }
      if (f.id === 'gactadd') { const g = goal(f.dataset.id), t = $('#gai').value.trim(); if (g && t) { g.daily = [...(g.daily || []), { id: sid(), t, b: $('#gab').value }]; saveGoal(g, 'daily'); render(); } return true; }
      if (f.id === 'nadd') { const t = $('#ni').value.trim(); if (t) addNotes([t], tday(), f.dataset.goal); return true; }
      if (f.id === 'nbulk') { const raw = $('#nb').value.trim(); const lines = $('#nsplit').checked, day = $('#nd').value; $('#nb').value = ''; if (raw) addNotes(lines ? raw.split('\n').map((s) => s.trim()).filter(Boolean) : [raw], day); return true; }
      return false;
    },
    /** Handle this file's selects. */
    change(el) {
      const d = el.dataset || {};
      if (d.ff) { ui.gf[d.k] = el.value; render(); }
      if (d.nf) { ui[d.nf][d.k] = el.value; ui[d.nf].n = NV.PAGE; render(); }
      if (d.gf) { const g = goal(d.id); if (!g) return; if (d.gf === 'status') moveGoal(g, el.value); else { g.health = el.value; saveGoal(g, 'health'); render(); } }
    },
    /** Search boxes redraw only their list, so typing keeps its place. */
    input(el) {
      if (el.id === 'gq') { ui.gf.q = el.value; $('#glist').innerHTML = GV.goalList(S, ui); }
      if (el.id === 'nq' || el.id === 'aq') { const f = el.id === 'nq' ? ui.nf : ui.af; f.q = el.value; f.n = NV.PAGE; lists(); }
    }
  };
}
