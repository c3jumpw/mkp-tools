/**
 * =========================================================================
 * bridge.js — GET or POST /api/bridge: the door for bots that are not Claude
 * =========================================================================
 * PURPOSE
 *   Lets a Grok bot (or an outside tool) take part in the team hub without
 *   anyone's sign-in. It can do exactly two things, for its own bot only:
 *   read its open directives, and write an event to the live feed.
 *
 * DATA FLOW
 *   Bot -> "Authorization: Bearer mkpb_..." (or {"key": ...} in a POST body)
 *       -> this route checks the shape and the size of the request
 *       -> Supabase RPC office_bridge_directives / office_bridge_event, called
 *          with the publishable key. Those functions hash the bridge key, find
 *          its live row in office_bot_keys, check the bot is not paused and its
 *          owner is still an office member, and only then read or write.
 *   GET                              -> { bot, directives: [{ id, body, from, answers, at }] }
 *   POST { action: "directives" }    -> the same, for tools that cannot set headers
 *   POST { event: { kind, job, what, entity, link } } -> { id, bot }
 *
 * ASSUMPTIONS
 *   - No service key: every check lives in the database (migration
 *     office_bot_loop), so this route holds no secret and adds none.
 *   - A key is never accepted in the address, so it does not land in logs.
 *   - Nothing here reads ClickUp, conversations or Mission Control, and
 *     nothing sends, pays, approves or deletes (office/CLAUDE.md rules 2, 2a).
 *   - Until office_bot_loop is applied the functions do not exist and the
 *     route answers 503.
 *
 * VERSION HISTORY
 *   v1  2026-12-11  Initial version.
 * =========================================================================
 */
const { SUPABASE_URL, SUPABASE_KEY, send, body } = require('./_lib');

const KINDS = ['start', 'step', 'draft', 'done', 'fail', 'flag', 'ack'];
const KEY_SHAPE = /^mkpb_[A-Za-z0-9]{40}$/;

/** The bridge key from the Authorization header, or from a POST body. Never from the query string. */
function keyOf(req, b) {
  const h = String(req.headers.authorization || '');
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return b && typeof b.key === 'string' ? b.key.trim() : '';
}

/** Call one of the two bridge functions. Returns { status, data }. */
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
  if (code === '42501' || /not accepted/i.test(msg)) return { status: 401, data: { message: 'Bridge key not accepted. Ask MK for a new one.' } };
  if (code === '23514') return { status: 400, data: { message: /today/.test(msg) ? msg : 'The event did not fit the office format (kind, a short job, one line under 200 characters).' } };
  return { status: 502, data: { message: 'The office could not take that just now.' } };
}

/** Trim a text field to the length the database allows. */
function cut(v, n) { return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, n); }

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { message: 'Use GET or POST.' });
  if (req.query && (req.query.key || req.query.token)) return send(res, 400, { message: 'Send the key in the Authorization header or the POST body, never in the address.' });
  const b = req.method === 'POST' ? body(req) : {};
  const key = keyOf(req, b);
  if (!KEY_SHAPE.test(key)) return send(res, 401, { message: 'Bridge key missing or not in the right shape.' });

  if (req.method === 'GET' || b.action === 'directives') {
    const r = await rpc('office_bridge_directives', { p_key: key });
    return send(res, r.status, r.data);
  }

  const e = b.event && typeof b.event === 'object' ? b.event : null;
  if (!e) return send(res, 400, { message: 'POST either {"action": "directives"} or {"event": {...}}.' });
  const kind = cut(e.kind, 10).toLowerCase();
  const what = cut(e.what, 200);
  if (KINDS.indexOf(kind) < 0) return send(res, 400, { message: 'kind must be one of ' + KINDS.join(', ') + '.' });
  if (!what) return send(res, 400, { message: 'what is required: one line saying what happened.' });
  const r = await rpc('office_bridge_event', { p_key: key, p_kind: kind, p_job: cut(e.job, 80), p_what: what, p_entity: cut(e.entity, 60), p_link: cut(e.link, 40) });
  return send(res, r.status, r.data);
};
