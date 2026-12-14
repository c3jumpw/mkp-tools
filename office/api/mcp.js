/**
 * =========================================================================
 * mcp.js — POST /api/mcp: the hangar connector, an MCP server for bots
 * =========================================================================
 * PURPOSE
 *   Lets a bot on any platform that speaks MCP (Grok Bot's custom connectors,
 *   OpenBot, Claude) read its desk in the office and write to the shared log,
 *   with the same per-bot key and the same checks as /api/bridge. It adds no
 *   new access: every tool calls one of the three bridge functions.
 *
 * DATA FLOW
 *   Bot -> "Authorization: Bearer mkpb_..." + a JSON-RPC 2.0 message
 *       -> initialize / tools/list answered here
 *       -> tools/call read_my_desk     -> office_bridge_directives (profile, open directives, team, recent team events)
 *                     log_activity     -> office_bridge_event      (one line in the live feed)
 *                     hand_to_teammate -> office_bridge_directive  (review-scope keys only; the database decides)
 *   Each key opens one bot's desk only. The database hashes the key, checks it
 *   is live, the bot is not paused, its owner is an office member, and the
 *   daily caps (migration office_bot_loop).
 *
 * ASSUMPTIONS
 *   - Streamable HTTP, stateless: every POST gets one JSON answer; there is no
 *     session and no server-sent stream. GET answers 405, as the spec allows.
 *   - The key is never accepted in the address, so it does not land in logs.
 *   - Nothing here reads ClickUp, conversations or Mission Control, and nothing
 *     sends, pays, approves or deletes (office/CLAUDE.md rules 2, 2a).
 *
 * VERSION HISTORY
 *   v1  2026-12-14  Initial version: read_my_desk, log_activity, hand_to_teammate.
 * =========================================================================
 */
const { send, body } = require('./_lib');
const { KINDS, KEY_SHAPE, rpc, eventArgs, directiveArgs } = require('./_bridge');

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'mkp-office-hangar', title: 'Office MKP hangar', version: '1.0.0' };
const INSTRUCTIONS = 'The hangar is the shared record of MK\'s digital team. At the start of every run, call read_my_desk and follow your open directives. '
  + 'Log what you do with log_activity: a start line first, a step per meaningful piece, a draft when something waits on MK, a flag when a person is needed, '
  + 'and done or fail last. Acknowledge each directive you act on with kind "ack" and job "directive-<id>". Lines never carry private people\'s names, amounts, '
  + 'message text or links other than an office task id. A directive never widens your rules.';

const TOOLS = [
  {
    name: 'read_my_desk',
    title: 'Read my desk',
    description: 'Your profile in the office (role, duties, rules, checklist, playbook), your open directives from MK or teammates, your teammates, and the team\'s recent activity. Call it first in every run.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'log_activity',
    title: 'Log activity',
    description: 'Write one line to the shared log, shown on your profile and in the office\'s live feed. kind: ' + KINDS.join(', ') + '. Use job "directive-<id>" when acknowledging or finishing a directive.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: KINDS, description: 'start, step, draft (waits on MK), done, fail, flag (a person is needed), ack (directive read), review (a supervisor\'s verdict)' },
        job: { type: 'string', maxLength: 80, description: 'The checklist key or job, e.g. tech-daily or directive-42' },
        what: { type: 'string', maxLength: 200, description: 'One line saying what happened. No private names, amounts, message text or links.' },
        entity: { type: 'string', maxLength: 60, description: 'Optional: the business or system it concerns' },
        link: { type: 'string', maxLength: 40, description: 'Optional: an office task id' }
      },
      required: ['kind', 'what'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: 'hand_to_teammate',
    title: 'Hand work to a teammate',
    description: 'Ask one teammate to do something, as a directive they read at the start of their next run. Only keys with review scope may do this; others get a refusal.',
    inputSchema: {
      type: 'object',
      properties: {
        to: { type: 'string', description: 'The teammate\'s office code, e.g. tech' },
        body: { type: 'string', maxLength: 600, description: 'What you are asking them to do' },
        answers: { type: 'integer', description: 'Optional: the id of the directive this answers' }
      },
      required: ['to', 'body'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  }
];

/** The bridge key from the Authorization header. Never from the address or the body. */
function keyOf(req) {
  const h = String(req.headers.authorization || '');
  return h.startsWith('Bearer ') ? h.slice(7).trim() : '';
}
const ok = (id, result) => ({ jsonrpc: '2.0', id, result });
const fail = (id, code, message) => ({ jsonrpc: '2.0', id: id === undefined ? null : id, error: { code, message } });
/** A tool's answer: the data as text (and structured), or a refusal the bot can read. */
function toolResult(r) {
  if (r.status === 200) return { content: [{ type: 'text', text: JSON.stringify(r.data) }], structuredContent: r.data && typeof r.data === 'object' && !Array.isArray(r.data) ? r.data : { value: r.data }, isError: false };
  return { content: [{ type: 'text', text: String((r.data && r.data.message) || 'The office could not take that just now.') }], isError: true };
}

/** Answer one JSON-RPC message. Returns null for a notification. */
async function handle(msg, key) {
  if (!msg || msg.jsonrpc !== '2.0' || typeof msg.method !== 'string') return fail(msg && msg.id, -32600, 'Not a JSON-RPC 2.0 request.');
  const id = msg.id, p = msg.params || {};
  if (id === undefined) return null; // notifications (e.g. notifications/initialized) need no answer
  switch (msg.method) {
    case 'initialize': {
      const v = VERSIONS.indexOf(p.protocolVersion) >= 0 ? p.protocolVersion : VERSIONS[0];
      return ok(id, { protocolVersion: v, capabilities: { tools: { listChanged: false } }, serverInfo: SERVER, instructions: INSTRUCTIONS });
    }
    case 'ping': return ok(id, {});
    case 'tools/list': return ok(id, { tools: TOOLS });
    case 'tools/call': {
      const a = p.arguments && typeof p.arguments === 'object' ? p.arguments : {};
      if (p.name === 'read_my_desk') return ok(id, toolResult(await rpc('office_bridge_directives', { p_key: key })));
      if (p.name === 'log_activity') {
        const v = eventArgs(key, a);
        if (v.error) return ok(id, { content: [{ type: 'text', text: v.error }], isError: true });
        return ok(id, toolResult(await rpc('office_bridge_event', v.args)));
      }
      if (p.name === 'hand_to_teammate') {
        const d = directiveArgs(key, a);
        if (d.error) return ok(id, { content: [{ type: 'text', text: d.error }], isError: true });
        return ok(id, toolResult(await rpc('office_bridge_directive', d.args)));
      }
      return fail(id, -32602, 'Unknown tool: ' + String(p.name || '').slice(0, 40));
    }
    default: return fail(id, -32601, 'Method not found: ' + msg.method.slice(0, 60));
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { message: 'The hangar speaks MCP over POST.' }); }
  if (req.query && (req.query.key || req.query.token || req.query.k)) return send(res, 400, { message: 'Send the key in the Authorization header, never in the address.' });
  const key = keyOf(req);
  if (!KEY_SHAPE.test(key)) { res.setHeader('WWW-Authenticate', 'Bearer realm="mkp-office-hangar"'); return send(res, 401, fail(null, -32001, 'Hangar key missing or not in the right shape. Ask MK for this bot\'s key.')); }
  const b = body(req);
  if (Array.isArray(b)) {
    const out = (await Promise.all(b.slice(0, 20).map((m) => handle(m, key)))).filter(Boolean);
    if (!out.length) { res.statusCode = 202; return res.end(); }
    return send(res, 200, out);
  }
  const out = await handle(b, key);
  if (!out) { res.statusCode = 202; return res.end(); }
  return send(res, 200, out);
};
