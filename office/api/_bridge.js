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
 *   v2  2026-12-15  The Hanger's finds and gate (migration office_hanger): findArgs,
 *                   gateArgs, and the gate's messages passed on to the bot.
 *   v3  2026-12-15  runArgs: a whole run in one call (migration office_bridge_run).
 * =========================================================================
 */
const { SUPABASE_URL, SUPABASE_KEY } = require('./_lib');

const KINDS = ['start', 'step', 'draft', 'done', 'fail', 'flag', 'ack', 'review'];
const KEY_SHAPE = /^mkpb_[A-Za-z0-9]{40}$/;
/** Messages the database raises on purpose; safe and useful to show the bot. */
const OWN = /today|three deep|itself|not on the team|only log its own|was not found|at the gate|not approved|no such ask|expired/i;
const FIND_KINDS = ['lead', 'idea', 'issue', 'opportunity', 'content', 'other'];
const RISKS = ['low', 'normal', 'high'];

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

/** An https link, or '' (the Hanger keeps no other kind of link). */
function httpsOr(v, n) { const u = cut(v, n); return /^https:\/\/[^\s]+$/i.test(u) ? u : ''; }

/** Check and trim a find from a scout bot. Returns { error } or { args } for office_bridge_find. */
function findArgs(key, f) {
  const kind = cut(f.kind, 12).toLowerCase() || 'idea';
  const title = cut(f.title, 140);
  const score = /^[0-9]{1,3}$/.test(String(f.score == null ? '' : f.score)) && Number(f.score) <= 100 ? Number(f.score) : null;
  if (FIND_KINDS.indexOf(kind) < 0) return { error: 'kind must be one of ' + FIND_KINDS.join(', ') + '.' };
  if (!title) return { error: 'title is required: what you found, in a line.' };
  return { args: { p_key: key, p_kind: kind, p_title: title, p_summary: String(f.summary == null ? '' : f.summary).trim().slice(0, 1000), p_source: httpsOr(f.source, 300), p_score: score } };
}

/** Check and trim an ask at the gate. Returns { error } or { args } for office_bridge_gate. */
function gateArgs(key, g) {
  const action = cut(g.action, 200);
  const risk = cut(g.risk, 8).toLowerCase() || 'normal';
  if (!action) return { error: 'action is required: what you want to do, in a line.' };
  if (RISKS.indexOf(risk) < 0) return { error: 'risk must be low, normal or high.' };
  return { args: { p_key: key, p_action: action, p_target: cut(g.target, 120), p_detail: String(g.detail == null ? '' : g.detail).trim().slice(0, 2000), p_proof: httpsOr(g.proof, 300), p_job: cut(g.job, 80), p_risk: risk } };
}

const RUN_STATUS = ['ok', 'nothing', 'failed', 'skipped'];
const ITEM_KINDS = ['draft', 'flag', 'step', 'ack', 'review', 'done', 'fail'];

/** Check and trim a whole run for office_bridge_run: the job, how it went, a line, and at most 12 items. */
function runArgs(key, r) {
  const status = cut(r.status, 10).toLowerCase();
  const summary = cut(r.summary, 240);
  if (RUN_STATUS.indexOf(status) < 0) return { error: 'status must be ok, nothing, failed or skipped.' };
  if (!summary) return { error: 'summary is required: one line saying what the run did.' };
  const items = (Array.isArray(r.items) ? r.items : []).slice(0, 12).map((it) => ({
    kind: ITEM_KINDS.indexOf(cut(it && it.kind, 10).toLowerCase()) >= 0 ? cut(it.kind, 10).toLowerCase() : 'step',
    what: cut(it && it.what, 200), job: cut(it && it.job, 80), entity: cut(it && it.entity, 60), link: cut(it && it.link, 40)
  })).filter((it) => it.what);
  const n = (v) => (/^[0-9]{1,3}$/.test(String(v == null ? '' : v)) ? Number(v) : 0);
  const started = r.started_at && !Number.isNaN(Date.parse(r.started_at)) ? new Date(Date.parse(r.started_at)).toISOString() : null;
  return { args: { p_key: key, p_job: cut(r.job, 80), p_status: status, p_summary: summary, p_waiting: n(r.waiting), p_changed: n(r.changed), p_items: items, p_started: started } };
}

module.exports = { KINDS, FIND_KINDS, RISKS, RUN_STATUS, ITEM_KINDS, KEY_SHAPE, rpc, cut, eventArgs, directiveArgs, findArgs, gateArgs, runArgs };
