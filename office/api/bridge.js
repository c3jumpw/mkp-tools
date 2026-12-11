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
 *   GET                              -> { bot, scope, profile, directives: [{ id, body, from, answers, at }], team, events }
 *   POST { action: "directives" }    -> the same, for tools that cannot set headers
 *   POST { event: { kind, job, what, entity, link } } -> { id, bot }
 *   POST { directive: { to, body, answers } }          -> { id, to, from }   (review keys only)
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
 *   v2  2026-12-11  Shared helpers in _bridge.js; profile and team feed; review kind; directives
 *                   from a review-scope key. Browser-only bots use /api/desk instead.
 * =========================================================================
 */
const { send, body } = require('./_lib');
const { KEY_SHAPE, rpc, eventArgs, directiveArgs } = require('./_bridge');

/** The bridge key from the Authorization header, or from a POST body. Never from the query string. */
function keyOf(req, b) {
  const h = String(req.headers.authorization || '');
  if (h.startsWith('Bearer ')) return h.slice(7).trim();
  return b && typeof b.key === 'string' ? b.key.trim() : '';
}

module.exports = async (req, res) => {
  if (req.method !== 'GET' && req.method !== 'POST') return send(res, 405, { message: 'Use GET or POST.' });
  if (req.query && (req.query.key || req.query.token || req.query.k)) return send(res, 400, { message: 'Send the key in the Authorization header or the POST body. A bot with only a browser uses /api/desk.' });
  const b = req.method === 'POST' ? body(req) : {};
  const key = keyOf(req, b);
  if (!KEY_SHAPE.test(key)) return send(res, 401, { message: 'Bridge key missing or not in the right shape.' });

  if (req.method === 'GET' || b.action === 'directives') {
    const r = await rpc('office_bridge_directives', { p_key: key });
    return send(res, r.status, r.data);
  }
  if (b.directive && typeof b.directive === 'object') {
    const d = directiveArgs(key, b.directive);
    if (d.error) return send(res, 400, { message: d.error });
    const r = await rpc('office_bridge_directive', d.args);
    return send(res, r.status, r.data);
  }
  const e = b.event && typeof b.event === 'object' ? b.event : null;
  if (!e) return send(res, 400, { message: 'POST {"action": "directives"}, {"event": {...}} or, with a review key, {"directive": {...}}.' });
  const v = eventArgs(key, e);
  if (v.error) return send(res, 400, { message: v.error });
  const r = await rpc('office_bridge_event', v.args);
  return send(res, r.status, r.data);
};
