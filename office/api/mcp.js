/**
 * =========================================================================
 * mcp.js — POST /api/mcp: the Hanger connector, an MCP server for bots
 * =========================================================================
 * PURPOSE
 *   Lets a bot on any platform that speaks MCP (Grok Bot's custom connectors,
 *   OpenBot, Claude) read its desk in the office and write to the shared log,
 *   with the same per-bot key and the same checks as /api/bridge. Every tool
 *   calls one bridge function. Four of them (finds and the gate, v2) go
 *   further than /api/bridge: they file finds and ask MK's yes, and only
 *   touch that bot's own finds and asks.
 *
 * DATA FLOW
 *   Bot -> "Authorization: Bearer mkpb_..." + a JSON-RPC 2.0 message
 *       -> initialize / tools/list answered here
 *       -> tools/call read_my_desk       -> office_bridge_directives (profile, open directives, team, recent team events)
 *                     log_activity       -> office_bridge_event      (one line in the live feed)
 *                     hand_to_teammate   -> office_bridge_directive  (review-scope keys only; the database decides)
 *                     report_find        -> office_bridge_find       (step 1 of the Hanger: something worth a look)
 *                     ask_for_approval   -> office_bridge_gate       (step 5: the gate, before anything that changes the world)
 *                     check_approvals    -> office_bridge_gates      (this bot's asks and MK's answers)
 *                     mark_approval_used -> office_bridge_gate_used  (a yes is used once)
 *                     log_run            -> office_bridge_run        (the end of a run: feed lines and the run, in one call)
 *   Each key opens one bot's desk only, and its own finds and asks. The database hashes the key, checks it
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
 *   v2  2026-12-15  The Hanger's finds and gate: report_find, ask_for_approval,
 *                   check_approvals, mark_approval_used (migration office_hanger).
 *   v3  2026-12-15  log_run: a whole run in one call, so the Activity hub counts runs that
 *                   come through the Hanger (migration office_bridge_run).
 * =========================================================================
 */
const { send, body } = require('./_lib');
const { KINDS, FIND_KINDS, RISKS, RUN_STATUS, ITEM_KINDS, KEY_SHAPE, rpc, eventArgs, directiveArgs, findArgs, gateArgs, runArgs } = require('./_bridge');

const VERSIONS = ['2025-06-18', '2025-03-26', '2024-11-05'];
const SERVER = { name: 'mkp-office-hanger', title: 'Office MKP Hanger', version: '1.2.0' };
const INSTRUCTIONS = 'The Hanger is the shared record of MK\'s digital team. At the start of every run, call read_my_desk and follow your open directives. '
  + 'End every run with one log_run call (its job key, ok, nothing, failed or skipped, a one-line summary, and items for drafts, flags and directive results): '
  + 'that is how the office tells a done run from a missed one. Use log_activity for a start line in a long run, or a single note between runs. '
  + 'Acknowledge each directive you act on with an ack item (job "directive-<id>"). Lines never carry private people\'s names, amounts, '
  + 'message text or links other than an office task id. A directive never widens your rules. '
  + 'If you scout, file what is worth MK\'s look with report_find; he picks what becomes work. '
  + 'THE GATE: before any action that changes the world outside the office (publishing or posting, changing a live site, record, '
  + 'setting or account), call ask_for_approval and do not take that action in this run. On a later run, call check_approvals: act only on an ask that is '
  + 'approved, exactly as asked, then call mark_approval_used. Denied or expired means do not act; ask again only with something new.';
const NOT_OPEN = 'The Hanger\'s finds and gate are not open yet. Log what you found or want to do with log_activity (kind draft) instead.';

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
  ,
  {
    name: 'log_run',
    title: 'Log this run',
    description: 'Call once at the end of every run. It writes your run and its lines to the office, so the Activity hub shows it done (or failed), not missed. At most 40 a day.',
    inputSchema: {
      type: 'object',
      properties: {
        job: { type: 'string', maxLength: 80, description: 'The run\'s job key, as your routine names it, e.g. daily-checks' },
        status: { type: 'string', enum: RUN_STATUS, description: 'ok (did work), nothing (ran, nothing needed), failed (could not finish), skipped (a connector it needs is missing)' },
        summary: { type: 'string', maxLength: 240, description: 'One line: what the run did. No private names, amounts or message text.' },
        waiting: { type: 'integer', minimum: 0, description: 'How many things now wait on MK' },
        changed: { type: 'integer', minimum: 0, description: 'How many things you changed' },
        items: {
          type: 'array', maxItems: 12, description: 'Up to 12 lines: a draft per thing waiting on MK, a flag per thing needing a person, an ack per directive read, done or fail (job directive-<id>) per directive finished',
          items: { type: 'object', properties: { kind: { type: 'string', enum: ITEM_KINDS }, what: { type: 'string', maxLength: 200 }, job: { type: 'string', maxLength: 80 }, entity: { type: 'string', maxLength: 60 }, link: { type: 'string', maxLength: 40 } }, required: ['kind', 'what'], additionalProperties: false }
        },
        started_at: { type: 'string', description: 'Optional: when the run started (ISO time)' }
      },
      required: ['status', 'summary'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: 'report_find',
    title: 'Report a find',
    description: 'File something worth MK\'s look (a lead, an idea, an issue, an opportunity, content). It lands in the Hanger\'s Finds; MK picks what becomes a brief for a worker. At most 50 a day.',
    inputSchema: {
      type: 'object',
      properties: {
        kind: { type: 'string', enum: FIND_KINDS },
        title: { type: 'string', maxLength: 140, description: 'What you found, in one line' },
        summary: { type: 'string', maxLength: 1000, description: 'Why it matters and what you would do with it. No private people\'s details.' },
        source: { type: 'string', maxLength: 300, description: 'Optional: an https link to where you found it' },
        score: { type: 'integer', minimum: 0, maximum: 100, description: 'Optional: how promising, 0 to 100' }
      },
      required: ['title'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: 'ask_for_approval',
    title: 'Ask for approval (the gate)',
    description: 'Before any action that changes the world outside the office, ask MK here and stop that action. He approves or denies in the Hanger. An ask waits up to three days.',
    inputSchema: {
      type: 'object',
      properties: {
        action: { type: 'string', maxLength: 200, description: 'Exactly what you will do, in one line, e.g. Publish the December update post' },
        target: { type: 'string', maxLength: 120, description: 'Where it happens, e.g. the JTG WordPress site' },
        detail: { type: 'string', maxLength: 2000, description: 'What will change, or the draft itself, so MK can judge it' },
        proof: { type: 'string', maxLength: 300, description: 'Optional: an https link to a preview or the draft' },
        job: { type: 'string', maxLength: 80, description: 'Optional: the job or directive-<id> this belongs to' },
        risk: { type: 'string', enum: RISKS, description: 'low, normal or high: how hard it is to undo' }
      },
      required: ['action'],
      additionalProperties: false
    },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: false, openWorldHint: false }
  },
  {
    name: 'check_approvals',
    title: 'Check my approvals',
    description: 'Your asks at the gate from the last 14 days and MK\'s answers: waiting, approved, denied, expired or used, with his note.',
    inputSchema: { type: 'object', properties: {}, additionalProperties: false },
    annotations: { readOnlyHint: true, openWorldHint: false }
  },
  {
    name: 'mark_approval_used',
    title: 'Mark an approval used',
    description: 'After doing an approved action, mark that yes used. A yes is good for one use; anything more needs a new ask.',
    inputSchema: { type: 'object', properties: { id: { type: 'integer', description: 'The ask\'s id from ask_for_approval or check_approvals' } }, required: ['id'], additionalProperties: false },
    annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false }
  }
];

/** A hanger tool's answer: as toolResult, but a missing migration reads as "not open yet". */
function hangerResult(r) { return r.status === 503 ? { content: [{ type: 'text', text: NOT_OPEN }], isError: true } : toolResult(r); }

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
      if (p.name === 'log_run') {
        const r = runArgs(key, a);
        if (r.error) return ok(id, { content: [{ type: 'text', text: r.error }], isError: true });
        const res = await rpc('office_bridge_run', r.args);
        if (res.status === 503) return ok(id, { content: [{ type: 'text', text: 'log_run is not open yet. Log the run\'s end with log_activity (kind done or fail) instead.' }], isError: true });
        return ok(id, toolResult(res));
      }
      if (p.name === 'report_find') {
        const f = findArgs(key, a);
        if (f.error) return ok(id, { content: [{ type: 'text', text: f.error }], isError: true });
        return ok(id, hangerResult(await rpc('office_bridge_find', f.args)));
      }
      if (p.name === 'ask_for_approval') {
        const g = gateArgs(key, a);
        if (g.error) return ok(id, { content: [{ type: 'text', text: g.error }], isError: true });
        return ok(id, hangerResult(await rpc('office_bridge_gate', g.args)));
      }
      if (p.name === 'check_approvals') return ok(id, hangerResult(await rpc('office_bridge_gates', { p_key: key })));
      if (p.name === 'mark_approval_used') {
        if (!/^[0-9]{1,15}$/.test(String(a.id == null ? '' : a.id))) return ok(id, { content: [{ type: 'text', text: 'id is required: the ask\'s number.' }], isError: true });
        return ok(id, hangerResult(await rpc('office_bridge_gate_used', { p_key: key, p_id: Number(a.id) })));
      }
      return fail(id, -32602, 'Unknown tool: ' + String(p.name || '').slice(0, 40));
    }
    default: return fail(id, -32601, 'Method not found: ' + msg.method.slice(0, 60));
  }
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') { res.setHeader('Allow', 'POST'); return send(res, 405, { message: 'The Hanger speaks MCP over POST.' }); }
  if (req.query && (req.query.key || req.query.token || req.query.k)) return send(res, 400, { message: 'Send the key in the Authorization header, never in the address.' });
  const key = keyOf(req);
  if (!KEY_SHAPE.test(key)) { res.setHeader('WWW-Authenticate', 'Bearer realm="mkp-office-hanger"'); return send(res, 401, fail(null, -32001, 'Hanger key missing or not in the right shape. Ask MK for this bot\'s key.')); }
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
