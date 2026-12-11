/**
 * =========================================================================
 * _bridge.js — shared helpers for the two doors bots use without a sign-in
 * =========================================================================
 * PURPOSE
 *   bridge.js (JSON, key in a header or POST body) and desk.js (a plain web
 *   page for a bot that only has a browser) both call the same three database
 *   functions from migration office_bot_loop. This file holds that call, the
 *   key shape, the event kinds and the field trimming, so the two stay alike.
 *   Files that start with "_" are not served as routes by Vercel.
 *
 * ASSUMPTIONS
 *   - Called with the publishable key only. Every check (key fingerprint,
 *     paused bot, office member, scope, daily caps) lives in the database.
 *   - Messages raised by those functions are written for people, so they are
 *     passed on as they are; anything else becomes a plain sentence.
 *
 * VERSION HISTORY
 *   v1  2026-12-11  Moved out of bridge.js for the browser desk; adds the review kind
 *                   and the directive call.
 * =========================================================================
 */
const { SUPABASE_URL, SUPABASE_KEY } = require('./_lib');

const KINDS = ['start', 'step', 'draft', 'done', 'fail', 'flag', 'ack', 'review'];
const KEY_SHAPE = /^mkpb_[A-Za-z0-9]{40}$/;
/** Messages the database raises on purpose; safe and useful to show the bot. */
const OWN = /today|three deep|itself|not on the team|only log its own|was not found/i;

/** Call one bridge function. Returns { status, data } with data.message on errors. */
async function rpc(name, args) {
  let r;
  try {
    r = await fetch(SUPABASE_URL + '/rest/v1/rpc/' + name, {
      method: 'POST',
      headers: { apikey: SUPABASE_KEY, Authorization: 'Bearer ' + SUPABASE_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify(args),
      signal: AbortSignal.timeout(15000)
    });
  } catch (e) {
    return { status: 502, data: { message: 'The office database did not answer. Try again in a minute.' } };
  }
  const text = await r.text();
  let data = null;
  try { data = JSON.parse(text); } catch (e) { data = null; }
  if (r.ok) return { status: 200, data };
  const msg = String((data && data.message) || '');
  const code = String((data && data.code) || '');
  if (code === 'PGRST202' || r.status === 404) return { status: 503, data: { message: 'The bridge is not switched on yet.' } };
  if (/not accepted/i.test(msg)) return { status: 401, data: { message: 'Bridge key not accepted. Ask MK for a new one.' } };
  if (OWN.test(msg)) return { status: code === '42501' ? 403 : 400, data: { message: msg } };
  if (code === '42501') return { status: 401, data: { message: 'Bridge key not accepted. Ask MK for a new one.' } };
  if (code === '23514' || code === '23503') return { status: 400, data: { message: 'That did not fit the office format (a kind, a short job, one line under 200 characters; a directive under 600).' } };
  return { status: 502, data: { message: 'The office could not take that just now.' } };
}

/** Trim a text field to the length the database allows, on one line. */
function cut(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }

/** Check and trim an event. Returns { error } or { args } ready for office_bridge_event. */
function eventArgs(key, e) {
  const kind = cut(e.kind, 10).toLowerCase();
  const what = cut(e.what, 200);
  if (KINDS.indexOf(kind) < 0) return { error: 'kind must be one of ' + KINDS.join(', ') + '.' };
  if (!what) return { error: 'what is required: one line saying what happened.' };
  return { args: { p_key: key, p_kind: kind, p_job: cut(e.job, 80), p_what: what, p_entity: cut(e.entity, 60), p_link: cut(e.link, 40) } };
}

/** Check and trim a directive from a review-scope bot. Returns { error } or { args }. */
function directiveArgs(key, d) {
  const to = cut(d.to, 24).toLowerCase();
  const text = String(d.body == null ? '' : d.body).trim().slice(0, 600);
  const parent = /^[0-9]{1,15}$/.test(String(d.answers || '')) ? Number(d.answers) : null;
  if (!/^[a-z0-9_]{2,24}$/.test(to)) return { error: 'to must be one teammate\'s code.' };
  if (!text) return { error: 'body is required: what you are asking the teammate to do.' };
  return { args: { p_key: key, p_to: to, p_body: text, p_parent: parent } };
}

module.exports = { KINDS, KEY_SHAPE, rpc, cut, eventArgs, directiveArgs };
