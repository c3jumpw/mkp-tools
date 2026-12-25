/**
 * =========================================================================
 * alertviews.js — the Alerts screen: turn notifications on, pick the times
 * =========================================================================
 * PURPOSE
 *   One switch for this phone, one row per nudge with its own switch and
 *   time, a choice about the lock screen with a live example, and the list
 *   of phones that are signed up.
 *
 * SAFETY
 *   Everything from the database goes through esc().
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 * =========================================================================
 */
import { NUDGES, prefs, message } from './nudges.js';
import { icon, coach } from './icons.js';
import { esc, fmtD, fmtT, mark } from './views.js';

/** An on/off switch. */
const sw = (on, label, a, id = '') => '<button class="switch" role="switch" aria-checked="' + !!on + '" aria-label="' + esc(label) + '" data-a="' + a + '" data-id="' + esc(id) + '"><i></i></button>';
const step = (ic, html) => '<li>' + icon(ic) + '<span>' + html + '</span></li>';

/** The top card: what this phone can do right now and the one next step. */
function phoneCard(p) {
  const say = { on: 'Good. I can reach you.', off: 'Let me call you. You pick when.', install: 'First, put me on your Home Screen.', blocked: 'Your phone is blocking me.', none: 'This browser can’t get alerts.' }[p.state] || 'One second.';
  const body = p.state === 'on' ? '<div class="addrow"><button class="btn pri" data-a="pushtest"' + (p.busy ? ' disabled' : '') + '>Send me a test</button><button class="btn" data-a="pushoff">Turn off on this phone</button></div>' :
    p.state === 'off' ? '<button class="go" data-a="pushon"' + (p.busy ? ' disabled' : '') + '>' + icon('bell-ring') + '<span>' + (p.busy ? 'Turning on…' : 'Turn on notifications') + '</span></button><p class="sub">Your phone will ask. Tap Allow.</p>' :
    p.state === 'install' ? '<p>iPhone only sends alerts from apps on your Home Screen. It takes ten seconds:</p><ol class="steps">' + step('share', 'In Safari, tap <b>Share</b>.') + step('square-plus', 'Tap <b>Add to Home Screen</b>, then <b>Add</b>.') + step('bell-ring', 'Open Mission Control from that icon, come back to Alerts, and turn it on.') + '</ol>' :
    p.state === 'blocked' ? '<ol class="steps">' + step('smartphone', '<b>iPhone:</b> Settings, Notifications, Mission, then Allow Notifications.') + step('bell', '<b>Android or computer:</b> tap the icon left of the web address, then allow notifications.') + step('repeat', 'Come back here and reload the app.') + '</ol>' :
    p.state === 'none' ? '<p>Open mission.mkcworkspace.com in Safari on iPhone or Chrome on Android, then come back to Alerts.</p>' : '';
  return '<section class="card phone ' + p.state + '"><div class="pc"><div class="who">' + coach(p.state === 'on' ? 'proud' : p.state === 'blocked' ? 'stern' : 'ready') + '</div><h2>' + esc(say) + '</h2></div>' + body + (p.err && p.state !== 'blocked' ? '<p class="bad" role="alert">' + esc(p.err) + '</p>' : '') + '</section>';
}

/** An example of the next morning message, as it would look on a lock screen. */
function example(st, show) {
  const m = message({ ...st, days: {} }, 'am', new Date(2026, 0, 5, 6), show);
  return '<div class="lock"><span class="appic">' + icon('whistle') + '</span><div><b>New day. Two minutes with me, then you move.</b><p>' + esc(m.body) + '</p></div></div>';
}

/** Alerts screen. */
export function alerts(st, ui) {
  const p = ui.push || { state: '' }, set = prefs(st.profile.settings), subs = st.subs.filter((s) => !s.removed), on = p.state === 'on' || subs.length > 0;
  const rows = NUDGES.map((x) => { const n = set.n[x.k]; return '<div class="rrow nudge' + (n.on ? '' : ' offn') + '">' + mark(x) + '<div class="grow"><div class="t">' + esc(x.n) + '</div><div class="sub">' + esc(x.h) + '</div></div>' + (n.on ? '<input type="time" class="ntime" data-nt="' + x.k + '" value="' + n.at + '" aria-label="Time for ' + esc(x.n) + '">' : '') + sw(n.on, x.n, 'nudge', x.k) + '</div>'; }).join('');
  const others = subs.filter((s) => s.endpoint !== p.endpoint);
  return '<div class="stack">' + phoneCard(p) +
    '<section class="card"><h2>' + icon('alarm-clock') + 'When to call you</h2>' + (on ? '' : '<p class="sub nfirst">These start once notifications are on.</p>') + rows + '<p class="sub">Each one comes within five minutes of its time, in the time zone of your phone. A check-in you already did stays quiet.</p></section>' +
    '<section class="card"><h2>' + icon('smartphone') + 'On your lock screen</h2><div class="rrow"><div class="grow"><div class="t">Show my goals</div><div class="sub">Off hides goals, bills and habits from anyone who sees your phone.</div></div>' + sw(set.show, 'Show my goals on the lock screen', 'nshow') + '</div>' + example(st, set.show) + '</section>' +
    (others.length ? '<section class="card"><h2>' + icon('bell') + 'Also on</h2>' + others.map((s) => '<div class="rrow"><span class="mark c-ink">' + icon('smartphone') + '</span><div class="grow"><div class="t">' + esc(s.device || 'Another device') + '</div><div class="sub">Since ' + fmtD(new Date(s.created_at || Date.now())) + '</div></div><button class="btn sm" data-a="subdel" data-id="' + s.id + '">Remove</button></div>').join('') + '</section>' : '') + '</div>';
}

/** One-line reminder on the Coach screen while notifications are off here. */
export const invite = (ui) => (ui.push && ['off', 'install'].includes(ui.push.state) && !ui.noinvite ? '<div class="strip c-spiritual"><button class="sopen" data-a="tab" data-id="alerts">' + icon('bell-ring', 'xl') + '<span><b>Want me to call you?</b>Turn on notifications and pick the times.</span></button><button class="x" data-a="noinvite" aria-label="Not now">' + icon('x') + '</button></div>' : '');
/** Times that are on, for the menu line. */
export const summary = (st) => { const s = prefs(st.profile.settings); return NUDGES.filter((x) => s.n[x.k].on).map((x) => fmtT(s.n[x.k].at)).join(' and '); };
