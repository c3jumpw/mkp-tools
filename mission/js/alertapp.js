/**
 * =========================================================================
 * alertapp.js — taps on the Alerts screen
 * =========================================================================
 * PURPOSE
 *   The behavior behind alertviews.js: turning this phone on or off, the
 *   nudge switches and times, the lock screen choice, removing old phones.
 *   Choices live in profile.settings.push (shape in nudges.js).
 *
 * VERSION HISTORY
 *   v1  2026-12-25  Initial version.
 *   v2  2026-12-25  Choices carry v:1. Anything saved without it (setup
 *                   testing) is ignored, so the defaults apply.
 * =========================================================================
 */
import * as push from './push.js';
import { prefs } from './nudges.js';

/** @param {object} c {S, ui, store, render, toast} */
export function alertApp(c) {
  const { S, ui, store, render, toast } = c;
  const zone = () => { try { return Intl.DateTimeFormat().resolvedOptions().timeZone || ''; } catch (e) { return ''; } };

  /** Save notification choices, always with this phone's time zone. */
  function save(change) { const p = prefs(S.profile.settings); change(p); p.tz = zone() || p.tz; p.v = 1; S.profile.settings = { ...(S.profile.settings || {}), push: p }; store.saveProfile(); render(); }

  /** The owner's saved choices, or null. Drops leftovers the app didn't write. */
  function own() {
    const s = S.profile.settings || {}; if (s.push && s.push.v) return s.push;
    if (s.push) { const { push: _old, ...rest } = s; S.profile.settings = rest; }
    return null;
  }

  /** Look at this phone again and redraw. */
  async function check(extra = {}) { ui.push = { ...(await push.status()), ...extra }; render(); }

  /** After sign-in: check this phone, keep its row and time zone current. */
  async function start() {
    try { ui.noinvite = localStorage.getItem('mission:noinvite') === '1'; } catch (e) { /* storage blocked */ }
    const had = own();
    push.clearBadge(); await check();
    if (had && zone() && had.tz !== zone()) save(() => {}); // travelling: follow the phone's clock
    if (ui.push.state !== 'on') return;
    const row = S.subs.find((s) => s.endpoint === ui.push.endpoint);
    // Removed from another device: honor it here. Missing: the push service expired it, so sign up fresh.
    if (row && row.removed) { await push.disable(); await check(); } else if (!row) { await push.renew(); await check(); }
  }

  return {
    start, check,
    actions: {
      pushon: async () => {
        ui.push = { ...ui.push, busy: true, err: '' };
        const wait = push.enable(); render(); // the permission question must come straight from the tap
        const err = await wait;
        await check({ err: err || '' });
        if (!err) { if (!own()) save(() => {}); toast('Notifications are on', true); }
      },
      pushoff: async () => { await push.disable(); await check(); toast('Off on this phone'); },
      pushtest: async () => { ui.push.busy = true; render(); const err = await push.test(ui.push.endpoint); ui.push.busy = false; ui.push.err = err || ''; render(); if (!err) toast('Sent. Look for it now.'); },
      nudge: (el, k) => save((p) => { p.n[k].on = !p.n[k].on; }),
      nshow: () => save((p) => { p.show = !p.show; }),
      subdel: async (el, id) => { const s = S.subs.find((x) => x.id === id); if (s) s.removed = true; store.updateRow('mission_push_subs', id, { removed: true }); render(); },
      noinvite: () => { ui.noinvite = true; try { localStorage.setItem('mission:noinvite', '1'); } catch (e) { /* storage blocked */ } render(); toast('It’s under Alerts when you want it'); }
    },
    /** A nudge time changed. */
    change(el) { const k = el.dataset && el.dataset.nt; if (k && el.value) save((p) => { p.n[k].at = el.value; }); }
  };
}
