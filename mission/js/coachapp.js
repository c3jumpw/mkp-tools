/**
 * =========================================================================
 * coachapp.js — runs the check-ins and the drill timer
 * =========================================================================
 * PURPOSE
 *   The behavior behind coachviews.js: moves through the steps, saves each
 *   answer as it's given, reads the coach aloud when asked, and runs the
 *   drill clock. app.js passes in the shared pieces.
 *
 * DATA FLOW
 *   Tapping an answer writes to today's mission_days row right away, so
 *   leaving halfway keeps what was answered. The check-in counts as done
 *   only when its last step is finished (checkin.am.at / checkin.pm.at).
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  I'm stuck, with a clock that starts by itself.
 *   v3  2026-12-25  Answers about notes, kept so none is asked twice.
 * =========================================================================
 */
import * as L from './logic.js';
import * as C from './coach.js';
import * as CV from './coachviews.js';
import { STUCK } from './config.js';
import * as N from './notelogic.js';
import { noteSheet } from './noteviews.js';

/**
 * @param {object} c {S, ui, store, render, mutate, toast, sid, tday, dayRec, openSheet, esc, $}
 * @returns {{actions:object, start:Function, draw:Function}}
 */
export function coachApp(c) {
  const { S, ui, store, render, mutate, toast, sid, tday, dayRec, openSheet, esc, goals, $ } = c;
  let tick = null, lock = null;

  /** Draw the overlay on top of the app, or clear it. */
  function draw() {
    const box = $('#flow'), on = !!(ui.flow || ui.drill);
    box.hidden = !on; document.body.classList.toggle('busy', on);
    document.querySelectorAll('.top,.tabs,#head,.wrap').forEach((e) => { e.inert = on; }); // keyboards stay in the check-in
    box.innerHTML = ui.drill ? CV.drill(ui.drill) : ui.flow ? CV.flow(S, ui.flow) : '';
  }

  /** Say the coach's line aloud if the speaker is on. Silent where unsupported. */
  function speak() {
    if (!ui.flow || !ui.flow.voice || !window.speechSynthesis) return;
    const b = $('#flow .bubble'), s = $('#flow .shout');
    try { speechSynthesis.cancel(); const u = new SpeechSynthesisUtterance(b.textContent + ' ' + (s && ui.flow.id !== 'creed' ? s.textContent : '')); u.rate = 1.05; speechSynthesis.speak(u); } catch (e) { /* no voice on this device */ }
  }
  const hush = () => { try { speechSynthesis.cancel(); } catch (e) { /* unsupported */ } };

  /** Show a step and move focus to it for keyboards and screen readers. */
  function go(id) { ui.flow.id = id; draw(); $('#flow').scrollTop = 0; speak(); }

  /** Start (or restart) a check-in. */
  function start(kind) {
    let voice = false; try { voice = localStorage.getItem('mission:voice') === '1'; } catch (e) { /* storage blocked */ }
    const f = C.facts(S);
    f.kind = kind || f.kind; f.rec = JSON.parse(JSON.stringify(dayRec(f.t))); // answers are judged against how the day looked at the start
    f.ask = f.kind === 'sos' ? null : N.questions(S, f.t); // what to ask from notes, settled before the first question
    ui.flow = { kind: f.kind, f, ans: {}, voice, id: null };
    go(C.steps(f.kind, S, f, {})[0].id);
  }

  /** Patch today's saved check-in. */
  function keep(patch) {
    const fl = ui.flow, r = dayRec(fl.f.t), cur = r.checkin || {};
    r.checkin = { ...cur, [fl.kind]: { ...(cur[fl.kind] || {}), ...patch } };
    store.saveDay(fl.f.t);
  }

  /** Remember an answer about a note or a line, so it's never asked again. */
  function noted(k, id, v) { const r = dayRec(ui.flow.f.t), cur = r.checkin || {}; r.checkin = { ...cur, [k]: { ...(cur[k] || {}), [id]: v } }; store.saveDay(ui.flow.f.t); }

  /** Put the picked lines on tomorrow's Top 4, replacing an earlier pick from the same check-in. */
  function planIdeas() {
    const fl = ui.flow, tom = L.addDays(fl.f.t, 1), r = dayRec(tom), all = fl.f.ask.ideas, on = all.filter((x) => (fl.ans.pick || {})[x.key]);
    const before = r.top4.length; r.top4 = r.top4.filter((p) => !p.idea || !all.some((x) => x.key === p.idea));
    for (const x of on) if (r.top4.length < 4) { const n = S.notes.find((y) => y.id === x.note), g = S.goals.find((y) => y.id === x.goal); r.top4.push({ id: sid(), t: x.text, s: g ? g.stat : goals.statFor(n && n.area), ...(g ? { g: g.id } : {}), f: 'low', note: x.note, idea: x.key, done: false }); }
    all.forEach((x) => noted('ideas', x.key, on.includes(x) ? 'add' : 'no'));
    if (on.length || before !== r.top4.length) store.saveDay(tom);
  }

  /** Mark a rep on today's record. v: 'full', 'floor' or 'no'. */
  function markRep(key, v) {
    const r = dayRec(tday());
    if (key.startsWith('t:')) { const p = r.top4.find((x) => x.id === key.slice(2)); if (p) p.done = v !== 'no'; }
    else if (v === 'no') delete r.done[key]; else r.done[key] = v;
    store.saveDay(tday());
  }

  /** Close out a check-in: stamp it, count the reading, celebrate. */
  function finish(then) {
    const fl = ui.flow, did = C.reportReps(S, fl.f.t).filter((r) => r.done).length;
    hush();
    mutate(() => { dayRec(fl.f.t).done['m:' + fl.kind] = 'full'; keep({ at: new Date().toISOString(), ...(fl.kind === 'pm' ? { did } : {}) }); });
    ui.flow = null; render(); draw(); window.scrollTo(0, 0);
    if (then) then();
  }

  /** Apply an answer and move on. */
  function answer(v) {
    const fl = ui.flow, id = fl.id, a = fl.ans, list = C.steps(fl.kind, S, fl.f, a), s = list.find((x) => x.id === id);
    if (id === 'stuck') a.stuck = v;
    else if (id === 'unstick') {
      const w = STUCK.find((x) => x.k === a.stuck), n = C.nextRep(S), r = dayRec(fl.f.t);
      r.checkin = { ...(r.checkin || {}), sos: [...((r.checkin || {}).sos || []), { at: new Date().toISOString(), why: a.stuck }] }; store.saveDay(fl.f.t);
      hush(); ui.flow = null; draw(); render();
      if (v === 'ok' && w.mins) { if (w.own || !n) openDrill(null, w.mins, w.own || 'Two quiet minutes'); else openDrill(n.key, w.mins); }
      return;
    }
    else if (id === 'energy') { a.energy = v; keep({ energy: v }); }
    else if (id === 'loose') {
      // Made once: going back and tapping again doesn't make a second one.
      if (a.made) { toast('Already saved. Change it in Goals.'); } else { a.loose = v; if (v === 'goal') { goals.noteToGoal(s.note, s.quote.text); a.made = true; toast('Saved under New goals'); } if (v !== 'step') noted('notes', s.note.id, v); }
    }
    else if (id === 'loosegoal') { if (a.made) toast('Already saved. Change it in Goals.'); else { const n = S.notes.find((x) => x.id === fl.f.ask.loose); goals.noteToStep(n, v, N.quote(n.body).text); a.made = true; noted('notes', n.id, 'step'); toast('Added to that goal'); } }
    else if (id === 'ideas') planIdeas();
    else if (s.kind === 'goal') { if (s.note) noted('notes', s.note.id, v === 'changed' ? 'changed' : 'still'); a.commit = (a.commit || []).filter((k) => k !== s.key); if (v === 'yes' || s.done) a.commit.push(s.key); keep({ commit: a.commit }); }
    else if (id === 'first') { a.first = v; a.commit = [...new Set([v, ...(a.commit || [])])]; keep({ first: v, commit: a.commit }); }
    else if (id === 'block') { a.block = v; keep({ block: v }); }
    else if (s.kind === 'rep') { a.rep = { ...(a.rep || {}), [id.slice(4)]: v }; markRep(id.slice(4), v); keep({ missed: Object.keys(a.rep).filter((k) => a.rep[k] === 'no') }); }
    else if (id === 'why') { a.why = v; keep({ why: v }); }
    else if (id === 'win') { const w = v === 'skip' ? '' : $('#win').value.trim(); a.win = w; if (w) { keep({ win: w }); const r = dayRec(fl.f.t); r.note = w; } }
    else if (id === 'next') planTomorrow(v);
    else if (id === 'lock') { if ((a.commit || []).length === 1) keep({ first: a.commit[0] }); const first = s.list[0]; finish(v === 'drill' && first ? () => openDrill(first.key) : null); return; }
    else if (id === 'score') { finish(); return; }
    const next = C.steps(fl.kind, S, fl.f, a), i = next.findIndex((x) => x.id === id);
    // An answer can remove its own question from the list; then the next one has slid into its place.
    go(next[Math.min(i < 0 ? list.indexOf(s) : i + 1, next.length - 1)].id);
  }

  /** Put tomorrow's first move on tomorrow's Top 4, replacing an earlier pick. */
  function planTomorrow(v) {
    const a = ui.flow.ans, tom = L.addDays(ui.flow.f.t, 1), r = dayRec(tom);
    if (a.next) r.top4 = r.top4.filter((x) => x.id !== a.next);
    a.next = null;
    if (v !== 'none') { const cut = v.indexOf('|'), g = S.goals.find((x) => x.id === v.slice(0, cut)), t = v.slice(cut + 1); if (g && !r.top4.some((x) => x.t === t)) { a.next = sid(); r.top4.unshift({ id: a.next, t, s: g.stat, g: g.id, f: 'deep', done: false }); } }
    store.saveDay(tom); keep({ next: v });
  }

  /* ---------------- drill timer ---------------- */

  /** Open the timer for a rep. */
  function openDrill(key, mins, own) {
    const n = C.nextRep(S), r = own ? { t: own, color: 'ink' } : C.reps(S).find((x) => x.key === key) || (n && n.key === key ? n : null); if (!r) return;
    ui.drill = { key: own ? null : key, t: r.t, color: r.color, mins: mins || 15, end: mins ? Date.now() + mins * 60000 : null, paused: null }; draw();
    if (mins) { run(); awake(true); }
  }
  /** Update only the clock and ring, once a second; redraw when time is up. */
  function run() {
    clearInterval(tick);
    tick = setInterval(() => {
      const d = ui.drill; if (!d || !d.end || d.paused != null) return;
      const left = d.end - Date.now();
      if (left <= 0) { clearInterval(tick); draw(); if (navigator.vibrate) navigator.vibrate([200, 100, 200]); return; }
      $('#dclock').textContent = CV.clock(left); $('#dring').setAttribute('stroke-dashoffset', 2 * Math.PI * 88 * (1 - left / (d.mins * 60000)));
    }, 500);
  }
  /** Keep the screen on while a drill runs, where the phone allows it. */
  async function awake(on) { try { if (on) lock = await navigator.wakeLock.request('screen'); else if (lock) { await lock.release(); lock = null; } } catch (e) { /* unsupported or refused */ } }
  const endDrill = () => { clearInterval(tick); awake(false); ui.drill = null; draw(); };

  return {
    start, draw,
    actions: {
      checkin: (el, id) => start(id),
      answer: (el, id) => answer(id),
      flowback: () => { const fl = ui.flow, l = C.steps(fl.kind, S, fl.f, fl.ans), i = l.findIndex((x) => x.id === fl.id); if (i > 0) go(l[i - 1].id); },
      flowquit: () => { hush(); ui.flow = null; draw(); render(); },
      voice: () => { ui.flow.voice = !ui.flow.voice; try { localStorage.setItem('mission:voice', ui.flow.voice ? '1' : '0'); } catch (e) { /* storage blocked */ } draw(); if (ui.flow.voice) speak(); else hush(); },
      flownote: (el, id) => { const n = S.notes.find((x) => x.id === id); if (n) openSheet(noteSheet(S, n, true), false); },
      pickidea: (el, id) => { const a = ui.flow.ans, p = { ...(a.pick || {}) }, s = C.steps('pm', S, ui.flow.f, a).find((x) => x.id === 'ideas'); if (!p[id] && Object.values(p).filter(Boolean).length >= s.room) { toast('Tomorrow’s list is full at 4'); return; } p[id] = !p[id]; a.pick = p; draw(); },
      repdone: (el, id) => { mutate(() => markRep(id, 'full')); },
      drill: (el, id) => openDrill(id),
      drillgo: (el, id) => { const d = ui.drill; d.mins = +id; d.end = Date.now() + d.mins * 60000; draw(); run(); awake(true); },
      drillpause: () => { const d = ui.drill; if (d.paused != null) { d.end = Date.now() + d.paused; d.paused = null; run(); } else d.paused = d.end - Date.now(); draw(); },
      drillmore: () => { const d = ui.drill; d.mins = 5; d.end = Date.now() + 300000; draw(); run(); },
      drilldone: () => { const d = ui.drill, k = d.key, short = d.mins < 5 && d.end - Date.now() <= 0; endDrill();
        // A two-minute start isn't the whole rep: it counts as some of it.
        if (k) mutate(() => markRep(k, short && k.startsWith('g:') ? 'floor' : 'full')); else toast('You rode it out.', true); },
      drillquit: () => endDrill(),
      lastnote: () => { const n = S.coach[0]; openSheet('<h3>From your last check-in</h3><p class="body">' + esc(n.body) + '</p><div class="btns"><span class="sp"></span><button class="btn pri" data-a="mclose">Close</button></div>', false); }
    }
  };
}
