/**
 * clickup.js — POST /api/clickup
 * PURPOSE  The office's only door to ClickUp. Reads the digital team's
 *          lists and MK's dated tasks, reads one item in full, and makes the
 *          changes MK approved (status, due date, priority, comment, new
 *          request). The ClickUp token stays on the server.
 * DATA FLOW
 *   Browser sends { op, ... }. Ops:
 *     team     -> { linked, tasks[], todos[], staff[] }  the four team lists, MK's tasks due within 7 days,
 *                 and each bot's home list: the ids the browser sends ({ homes: [{code,id}] }) plus
 *                 any list in the Digital Team folder named "… (CODE)"
 *     task     -> { item }                      one item with description and its list's statuses
 *     update   -> change one field on one task  { id, change, value }
 *     comment  -> add a comment                 { id, text }
 *     create   -> new task in the Requests list { name, description? }
 *   Every change is read back from ClickUp afterwards: the answer carries
 *   verified (true when ClickUp shows what was asked for) and now (what it shows).
 *   read() is exported for api/review.js, which only reads.
 *   Without CLICKUP_TOKEN every op answers { linked:false } and the app
 *   queues approved changes instead.
 * ASSUMPTIONS
 *   - Workspace, list and user ids are fixed below; none is a secret.
 *   - New tasks can only be created in the Requests list.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-10  Read-back after every change; date_created on items; read() for reviews.
 *   v3  2026-12-10  Bots' home lists in the team read.
 */
const { send, member, body, secret } = require('./_lib');

const API = 'https://api.clickup.com/api/v2';
const TEAM = '25724879';
const MK = '63106208';
const LISTS = { run: '1600400000011900', sync: '1600400000011899', proj: '1600400000011901', req: '1600400000011903' };
const TEAM_FOLDER = '1600400000005101'; // SA - Digital Team: where bots keep their home lists
const PRIORITY = { urgent: 1, high: 2, normal: 3, low: 4, none: null };
const okId = (v) => /^[A-Za-z0-9_-]{5,20}$/.test(String(v || ''));

/** One ClickUp call. Returns { ok, status, data }. */
async function cu(token, method, path, payload) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 20000);
  try {
    const r = await fetch(API + path, {
      method, signal: ctrl.signal,
      headers: { Authorization: token, 'Content-Type': 'application/json' },
      body: payload ? JSON.stringify(payload) : undefined
    });
    let data = null;
    try { data = await r.json(); } catch (e) { /* empty body */ }
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: null };
  } finally { clearTimeout(t); }
}

/** The fields the app uses, in the shape it expects. */
function slim(t) {
  return {
    id: String(t.id || ''), name: String(t.name || ''), status: String((t.status && t.status.status) || ''),
    closed: Boolean(t.status && (t.status.type === 'closed' || t.status.type === 'done')),
    url: String(t.url || ''), due_date: t.due_date || null, date_updated: t.date_updated || null, date_created: t.date_created || null,
    priority: (t.priority && t.priority.priority) || null,
    list: { id: String((t.list && t.list.id) || ''), name: String((t.list && t.list.name) || '') },
    tags: Array.isArray(t.tags) ? t.tags.map((x) => ({ name: String(x.name || '') })) : []
  };
}

/** A GET-only call, for routes that check ClickUp but must never change it. */
function read(token, path) { return cu(token, 'GET', path); }

/** The day of a ClickUp due date in New York, as YYYY-MM-DD. */
function dayOf(ms) { const n = Number(ms); return n ? new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(n)) : ''; }

const handler = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { message: 'Use POST.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const token = secret('CLICKUP_TOKEN');
  if (!token) return send(res, 200, { linked: false });
  const b = body(req);
  const op = String(b.op || '');

  if (op === 'team') {
    const week = Date.now() + 7 * 864e5;
    const calls = Object.keys(LISTS).map((k) => cu(token, 'GET', `/list/${LISTS[k]}/task?include_closed=true&subtasks=true&order_by=updated`));
    calls.push(cu(token, 'GET', `/team/${TEAM}/task?assignees[]=${MK}&due_date_lt=${week}&include_closed=false&order_by=due_date&subtasks=true`));
    const out = await Promise.all(calls);
    if (out.some((r) => r.status === 401)) return send(res, 502, { message: 'ClickUp rejected the token. Check CLICKUP_TOKEN in the Vercel project.' });
    if (out.every((r) => !r.ok)) return send(res, 502, { message: 'ClickUp did not answer. It will be tried again.' });
    const tasks = [];
    out.slice(0, 4).forEach((r) => { if (r.ok && r.data && Array.isArray(r.data.tasks)) r.data.tasks.forEach((t) => tasks.push(slim(t))); });
    const mine = out[4];
    const todos = mine.ok && mine.data && Array.isArray(mine.data.tasks) ? mine.data.tasks.map(slim) : [];
    // Home lists: the ones the registry names, then any "… (CODE)" list in the Digital Team folder.
    const homes = {};
    (Array.isArray(b.homes) ? b.homes : []).slice(0, 12).forEach((h) => {
      const code = String((h && h.code) || '').toLowerCase(), id = String((h && h.id) || '');
      if (/^[a-z0-9_]{2,24}$/.test(code) && /^[0-9]{5,20}$/.test(id)) homes[code] = { id, name: '' };
    });
    const folder = await cu(token, 'GET', `/folder/${TEAM_FOLDER}/list`);
    if (folder.ok && folder.data && Array.isArray(folder.data.lists)) {
      folder.data.lists.forEach((l) => {
        const m = /\(([A-Za-z0-9_]{2,24})\)\s*$/.exec(String(l.name || ''));
        if (!m) return;
        const code = m[1].toLowerCase();
        if (!homes[code]) homes[code] = { id: String(l.id), name: String(l.name) };
        else if (homes[code].id === String(l.id)) homes[code].name = String(l.name);
      });
    }
    const codes = Object.keys(homes).slice(0, 12);
    const lists = await Promise.all(codes.map((k) => cu(token, 'GET', `/list/${homes[k].id}/task?include_closed=true&subtasks=true&order_by=updated`)));
    const staff = codes.map((k, i) => ({ code: k, list: homes[k], tasks: lists[i].ok && lists[i].data && Array.isArray(lists[i].data.tasks) ? lists[i].data.tasks.slice(0, 60).map(slim) : [] }));
    return send(res, 200, { linked: true, tasks, todos, staff, more: todos.length >= 100 });
  }

  if (op === 'task') {
    if (!okId(b.id)) return send(res, 400, { message: 'That item has no usable id.' });
    const r = await cu(token, 'GET', `/task/${b.id}?include_markdown_description=true`);
    if (!r.ok || !r.data) return send(res, 502, { message: 'ClickUp did not return that item.' });
    const t = r.data;
    let statuses = [];
    if (t.list && t.list.id) {
      const l = await cu(token, 'GET', `/list/${t.list.id}`);
      if (l.ok && l.data && Array.isArray(l.data.statuses)) statuses = l.data.statuses.map((s) => String(s.status || '')).filter(Boolean);
    }
    const item = slim(t);
    item.description = String(t.markdown_description || t.text_content || t.description || '').slice(0, 5000);
    item.assignees = Array.isArray(t.assignees) ? t.assignees.map((a) => String(a.username || '')).filter(Boolean) : [];
    item.statuses = statuses;
    return send(res, 200, { linked: true, item });
  }

  if (op === 'update') {
    if (!okId(b.id)) return send(res, 400, { message: 'That item has no usable id.' });
    const change = String(b.change || '');
    const value = String(b.value || '');
    let payload = null;
    if (change === 'status' && value) payload = { status: value };
    else if (change === 'due_date' && /^\d{4}-\d{2}-\d{2}$/.test(value)) payload = { due_date: Date.parse(value + 'T17:00:00Z'), due_date_time: false };
    else if (change === 'priority' && value in PRIORITY) payload = { priority: PRIORITY[value] };
    if (!payload) return send(res, 400, { message: 'That change is not one the office can make.' });
    const r = await cu(token, 'PUT', `/task/${b.id}`, payload);
    if (!r.ok) return send(res, 502, { message: change === 'status' ? 'ClickUp refused it. That status may not exist on the item\'s list.' : 'ClickUp refused the change.' });
    // Read it back: the change only counts as confirmed when ClickUp shows it.
    const back = await cu(token, 'GET', `/task/${b.id}`);
    if (!back.ok || !back.data) return send(res, 200, { linked: true, done: true, verified: false, now: null });
    const t = back.data;
    const now = { status: String((t.status && t.status.status) || ''), due: dayOf(t.due_date), priority: (t.priority && t.priority.priority) || 'none' };
    const verified = change === 'status' ? now.status.toLowerCase() === value.toLowerCase() : change === 'due_date' ? now.due === value : String(now.priority).toLowerCase() === value.toLowerCase();
    return send(res, 200, { linked: true, done: true, verified, now });
  }

  if (op === 'comment') {
    const text = String(b.text || '').trim().slice(0, 4000);
    if (!okId(b.id) || !text) return send(res, 400, { message: 'A comment needs an item and some text.' });
    const r = await cu(token, 'POST', `/task/${b.id}/comment`, { comment_text: text, notify_all: false });
    if (!r.ok) return send(res, 502, { message: 'ClickUp did not save the comment.' });
    return send(res, 200, { linked: true, done: true, verified: Boolean(r.data && (r.data.id || r.data.hist_id)) });
  }

  if (op === 'create') {
    const name = String(b.name || '').trim().slice(0, 200);
    if (!name) return send(res, 400, { message: 'A request needs a title.' });
    const r = await cu(token, 'POST', `/list/${LISTS.req}/task`, { name, markdown_content: String(b.description || '').slice(0, 8000) || undefined });
    if (!r.ok || !r.data) return send(res, 502, { message: 'ClickUp did not create the request.' });
    const id = String(r.data.id || '');
    const back = okId(id) ? await cu(token, 'GET', `/task/${id}`) : { ok: false };
    const inList = Boolean(back.ok && back.data && back.data.list && String(back.data.list.id) === LISTS.req);
    return send(res, 200, { linked: true, done: true, id, verified: inList, now: inList ? null : { list: back.ok && back.data && back.data.list ? String(back.data.list.name || '') : '' } });
  }

  return send(res, 400, { message: 'Unknown request.' });
};

module.exports = handler;
module.exports.read = read;
