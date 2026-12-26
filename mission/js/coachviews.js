/**
 * =========================================================================
 * coachviews.js — HTML for the Coach screen, the check-ins and the drill
 * =========================================================================
 * PURPOSE
 *   Turns coach.js into screens. The Coach screen is home. A check-in is a
 *   full-screen run of single questions; each goal gets its own color and
 *   icon so nothing reads like a page of notes.
 *
 * SAFETY
 *   Everything from the database goes through esc().
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  I'm stuck button; an invitation to turn on alerts.
 *   v3  2026-12-25  Exact quotes from notes, to-do lines to pick.
 * =========================================================================
 */
import { AREA_LOOK } from './config.js';
import * as L from './logic.js';
import * as G from './goallogic.js';
import * as C from './coach.js';
import { icon, coach } from './icons.js';
import { esc, fmtD, mark, hit } from './views.js';
import { invite } from './alertviews.js';

/** Pitch lines behind the coach: halfway line and center circle. */
const PITCH = '<svg class="pitch" viewBox="0 0 400 300" preserveAspectRatio="xMidYMid slice" aria-hidden="true"><circle cx="200" cy="170" r="118"/><path d="M-200 170H600"/><circle class="spot" cx="200" cy="170" r="5"/></svg>';

/** The coach and what he's saying. */
const talk = (mood, say, big) => '<div class="talk' + (big ? ' big' : '') + '"><div class="who">' + coach(mood) + '</div><div class="bubble" role="status">' + esc(say) + '</div></div>';

/** A goal as a colored tile. */
export function goalTile(st, g) {
  const look = C.goalLook(g), pct = Math.round(G.progress(st, g).pct * 100), h = G.health(st, g);
  return '<button class="gtile c-' + look.color + '" data-a="gopen" data-id="' + g.id + '" aria-label="' + esc(g.statement + ' ' + pct + ' percent. ' + G.healthName(h)) + '">' + icon(look.icon) + '<b>' + esc(C.nick(g)) + '</b><span class="tpct">' + pct + '%</span><span class="tbar"><i style="width:' + pct + '%"></i></span><span class="tst"><i class="dot h-' + h + '"></i>' + esc(G.healthName(h)) + '</span></button>';
}

/** Coach screen: the coach, the next rep, the week, the goals. */
export function home(st, ui) {
  const f = C.facts(st), line = C.homeLine(st, f), due = !f[f.kind], n = C.nextRep(st, f.t), am = f.kind === 'am';
  const goals = G.byStatus(st, 'active'), rest = f.kind === 'pm' && f.pm, wk = G.weekOf(f.t), pri = ((st.weeks[wk] || {}).priorities || []);
  const note = st.coach[0], set = st.profile.settings || {};
  const moved = [...new Set(Object.entries((f.rec.checkin || {}).notes || {}).filter(([, a]) => a === 'changed').map(([id]) => (st.notes.find((x) => x.id === id) || {}).goal_id))].map((id) => goals.find((g) => g.id === id)).filter(Boolean);
  const m = set.moment || {}, when = am ? m.am : m.pm;
  return '<section class="scene' + (due ? '' : ' ok') + '">' + PITCH + talk(line.mood, line.say, true) +
    (due ? '<button class="go" data-a="checkin" data-id="' + f.kind + '">' + icon('whistle') + '<span>' + (am ? 'Start morning check-in' : 'Start evening report') + '</span></button><p class="when">' + (when ? 'Two minutes, ' + esc(when) : 'About two minutes') + '</p>'
      : f.kind === 'am' && n ? '' : '<p class="when">' + (am ? 'Morning check-in done' : 'Evening report done') + '</p>') + '</section>' +
    '<div class="stack home">' +
    (n && !rest ? '<section class="rep c-' + n.color + '"><div class="rtop">' + icon(n.icon, 'xl') + '<div><h2>Next rep</h2><p>' + esc(n.t) + '</p>' + (n.goal ? '<small>For: ' + esc(C.nick(n.goal)) + '</small>' : '') + '</div></div><div class="rbtn">' +
      (n.type === 'habit' ? '' : '<button class="push" data-a="drill" data-id="' + esc(n.key) + '">' + icon('timer') + 'Drill it</button>') + '<button class="push white" data-a="repdone" data-id="' + esc(n.key) + '">' + icon('check') + 'Done</button></div></section>' : '') +
    moved.map((g) => '<button class="strip c-' + C.goalLook(g).color + '" data-a="gopen" data-id="' + g.id + '">' + icon('repeat', 'xl') + '<span><b>' + esc(C.nick(g)) + ': the plan changed</b>Fix the goal while it’s fresh.</span>' + icon('chevron-right') + '</button>').join('') +
    '<button class="stuck" data-a="checkin" data-id="sos">' + icon('life-buoy') + 'I’m stuck</button>' +
    '<section class="wkdots" aria-label="This week">' + C.weekDots(st, f.t).map((d) => '<div class="wd ' + d.state + (d.today ? ' now' : '') + '" title="' + esc(fmtD(d.date)) + '"><span>' + (d.state === 'held' ? icon('star') : d.state === 'in' ? icon('check') : d.state === 'missed' ? icon('x') : '') + '</span><b>' + d.d + '</b><span class="vh">' + { held: 'held', in: 'showed up', missed: 'missed', today: 'today', ahead: 'ahead' }[d.state] + '</span></div>').join('') + '</section>' +
    invite(ui) +
    (f.sunday ? '<button class="strip c-score" data-a="review">' + icon('calendar-check', 'xl') + '<span><b>Sunday review</b>Fifteen minutes to make next week easier.</span>' + icon('chevron-right') + '</button>' : '') +
    '<section><h2 class="sec">Your goals</h2>' + (goals.length ? '<div class="gtiles">' + goals.map((g) => goalTile(st, g)).join('') + '</div>' : '<div class="card"><p class="empty">No big goals yet. Add your first one and the coach can start pushing you.</p><button class="btn pri" data-a="tab" data-id="goals">Set a goal</button></div>') + '</section>' +
    '<section class="card"><h2>' + icon('flag') + 'Win the week</h2>' + (pri.map((p) => { const g = st.goals.find((x) => x.id === p.g), on = p.state === 'done'; return '<div class="rrow' + (on ? ' on' : '') + '">' + mark(g ? C.goalLook(g) : AREA_LOOK.mind) + '<div class="grow t">' + esc(p.t) + '</div>' + (ui.wedit ? '<button class="x" data-a="wdel" data-w="' + wk + '" data-id="' + esc(p.id) + '" aria-label="Remove">' + icon('x') + '</button>' : hit(on, 'Done: ' + p.t, 'wdone', p.id, ' data-w="' + wk + '"')) + '</div>'; }).join('') || '<p class="empty">Pick up to three things that would make this week a win.</p>') +
    '<div class="addrow"><button class="btn" data-a="wadd" data-id="' + wk + '">Add one</button>' + (pri.length ? '<button class="btn" data-a="wedit">' + (ui.wedit ? 'Done' : 'Edit') + '</button>' : '') + '</div></section>' +
    (note ? '<button class="strip c-ink" data-a="lastnote">' + icon('message-circle', 'xl') + '<span><b>Last note from Claude, ' + esc(new Date(note.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })) + '</b>' + esc(String(note.body || '').replace(/\s+/g, ' ').slice(0, 110)) + (String(note.body || '').length > 110 ? '…' : '') + '</span>' + icon('chevron-right') + '</button>' : '') +
    (set.creed ? '<button class="creedblock" data-a="creed" aria-label="Edit your creed">' + esc(set.creed) + '</button>' : '<button class="btn" data-a="creed">Write your creed</button>') + '</div>';
}

/** The color name of a goal. */
export const goalColor = (g) => C.goalLook(g).color;

/** Which check-in is due right now: 'am', 'pm' or null. */
export const isDue = (st) => { const f = C.facts(st); return f[f.kind] ? null : f.kind; };

/** One answer button. */
const answer = (o, small) => '<button class="ans' + (o.quiet ? ' quiet' : '') + (small ? ' half' : '') + '" data-a="answer" data-id="' + esc(o.v) + '">' + (o.color ? mark(o) : o.icon ? icon(o.icon) : '') + '<span>' + esc(o.t) + (o.sub ? '<small>' + esc(o.sub) + '</small>' : '') + '</span></button>';

/** The running check-in, one step at a time. */
export function flow(st, fl) {
  const list = C.steps(fl.kind, st, fl.f, fl.ans), i = Math.max(0, list.findIndex((s) => s.id === fl.id)), s = list[i];
  const q = s.quote ? '<blockquote class="qt" dir="auto"><p>“' + esc(s.quote.text) + '”' + (s.quote.cut ? '<span aria-label="The note goes on"> …</span>' : '') + '</p><button class="link" data-a="flownote" data-id="' + s.note.id + '">' + (s.quote.cut || s.note.body.trim() !== s.quote.text ? 'Read the whole note' : 'See the note') + '</button></blockquote>' : '';
  const main = s.kind === 'note' ? q :
    s.kind === 'pick' ? '<div class="lineup">' + s.items.map((x) => '<button class="lu pickable" role="checkbox" aria-checked="' + x.on + '" data-a="pickidea" data-id="' + esc(x.key) + '">' + mark(x) + '<span dir="auto">' + esc(x.text) + '</span><i class="tick">' + icon('check') + '</i></button>').join('') + '</div>' :
    s.kind === 'quote' ? '<p class="shout">' + esc(s.text) + '</p>' :
    s.kind === 'goal' ? '<div class="big">' + icon(s.icon, 'huge') + '<p class="shout">' + esc(s.goal.statement) + '</p>' + q + (s.ask ? '<p class="ask"><b>Today:</b> ' + esc(s.ask) + '</p>' : '') + '</div>' :
    s.kind === 'rep' ? '<div class="big">' + icon(s.icon, 'huge') + '<p class="shout">' + esc(s.ask) + '</p></div>' :
    s.kind === 'text' ? '<form id="winform"><textarea id="win" rows="3" maxlength="400" placeholder="' + esc(s.ph) + '" aria-label="' + esc(s.say) + '">' + esc(s.v) + '</textarea></form>' :
    s.kind === 'list' ? '<div class="lineup">' + s.list.map((r, k) => '<div class="lu">' + mark(r) + '<span>' + esc(r.t) + '</span>' + (fl.kind === 'am' && k === 0 && s.list.length > 1 ? '<em>First</em>' : '') + '</div>').join('') + '</div>' :
    s.kind === 'score' ? '<div class="full"><div><b>' + s.did + '</b><span>Done</span></div><i></i><div><b>' + s.missed + '</b><span>Missed</span></div></div>' : '';
  const btns = s.opts ? s.opts.map((o) => answer(o)).join('') :
    '<button class="' + (s.quietBtn ? 'ans quiet mid' : 'go') + '" data-a="answer" data-id="ok">' + icon(s.icon || 'check') + '<span>' + esc(s.btn) + '</span></button>' + (s.alt ? '<button class="ans quiet" data-a="answer" data-id="' + s.alt.v + '">' + icon(s.alt.icon) + '<span>' + esc(s.alt.t) + '</span></button>' : '') + (s.kind === 'text' ? '<button class="ans quiet" data-a="answer" data-id="skip"><span>Skip</span></button>' : '');
  return '<div class="flow c-' + s.color + '" role="dialog" aria-modal="true" aria-label="' + ({ am: 'Morning check-in', pm: 'Evening report', sos: 'I’m stuck' }[fl.kind]) + '"><div class="ftop">' +
    '<button class="fbtn" data-a="flowback" aria-label="Back"' + (i ? '' : ' disabled') + '>' + icon('chevron-left') + '</button><div class="segs" role="progressbar" aria-valuenow="' + (i + 1) + '" aria-valuemin="1" aria-valuemax="' + list.length + '"><i style="width:' + Math.round((i + 1) / list.length * 100) + '%"></i></div>' +
    '<button class="fbtn" data-a="voice" aria-pressed="' + !!fl.voice + '" aria-label="Read the coach out loud">' + icon(fl.voice ? 'volume-2' : 'volume-x') + '</button><button class="fbtn" data-a="flowquit" aria-label="Leave the check-in">' + icon('x') + '</button></div>' +
    talk(s.mood, s.say.trim(), s.kind === 'choice' || s.kind === 'score') + '<div class="fmain k-' + s.kind + (q ? ' hasq' : '') + '">' + main + '</div><div class="fans">' + btns + '</div></div>';
}

/** mm:ss for the drill clock. */
export const clock = (ms) => { const s = Math.max(0, Math.ceil(ms / 1000)); return Math.floor(s / 60) + ':' + L.pad(s % 60); };

/** Drill timer: pick minutes, run the clock, report. */
export function drill(d) {
  const left = d.end ? Math.max(0, (d.paused != null ? d.paused : d.end - Date.now())) : d.mins * 60000, over = d.end && !left, C2 = 2 * Math.PI * 88;
  const say = !d.end ? 'How long are we going?' : over ? 'Time. Did you get it done?' : d.paused != null ? 'Quick breath. Then back in.' : d.key ? 'Phone down after this. Just this one thing.' : 'I’m right here. Breathe. Let it pass.';
  return '<div class="flow c-' + d.color + '" role="dialog" aria-modal="true" aria-label="Drill"><div class="ftop"><span class="grow"></span><button class="fbtn" data-a="drillquit" aria-label="Stop the drill">' + icon('x') + '</button></div>' +
    talk(!d.end ? 'ready' : over ? 'proud' : 'shout', say, !d.end) + '<div class="fmain"><p class="shout sm">' + esc(d.t) + '</p>' +
    (d.end ? '<div class="ring"><svg viewBox="0 0 200 200" aria-hidden="true"><circle cx="100" cy="100" r="88"/><circle id="dring" class="on" cx="100" cy="100" r="88" stroke-dasharray="' + C2 + '" stroke-dashoffset="' + C2 * (1 - left / (d.mins * 60000)) + '"/></svg><b id="dclock">' + clock(left) + '</b></div>' : '') + '</div><div class="fans">' +
    (!d.end ? '<div class="mins">' + [5, 15, 25].map((m) => '<button class="ans half" data-a="drillgo" data-id="' + m + '"><span class="mn">' + m + '</span><span>min</span></button>').join('') + '</div>' :
      over ? '<button class="go" data-a="drilldone">' + icon('check') + '<span>Done</span></button><button class="ans quiet" data-a="drillmore">' + icon('timer') + '<span>5 more minutes</span></button>' :
      '<button class="go" data-a="drilldone">' + icon('check') + '<span>Done early</span></button><button class="ans quiet" data-a="drillpause">' + icon(d.paused != null ? 'play' : 'pause') + '<span>' + (d.paused != null ? 'Keep going' : 'Pause') + '</span></button>') + '</div></div>';
}
