/**
 * clickup.js — POST /api/clickup
 * PURPOSE  The office's only door to ClickUp (directly, or through MKC Core,
 *          which keeps a copy of the same lists). Reads the digital team's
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
 *     create_account -> a new account in the CRM's Companies & Accounts list, set up the
 *                 way the CRM sets one up (branch, sub-branch, status, a [LOG] comment)
 *                 { name, branch, sub_branch, status, notes }  (Sloane's proposals only)
 *     comments -> the latest comments on one item, read-only { id }  (a client account's activity)
 *   team also returns reports[]: the Reports list in the Digital Team folder, if it exists,
 *   and waiting[]: open items anywhere in the workspace marked as waiting on MK (the tag in
 *   the browser's waiting_tag, from the office_routes row "waiting"; default waiting-on-mk).
 * THE ONE ADAPTER
 *   This file is the office's only door to the task system. The routing map bots use lives in
 *   office_routes; moving from ClickUp to MKC Core means changing those rows and this file.
 *   Every change is read back from ClickUp afterwards: the answer carries
 *   verified (true when ClickUp shows what was asked for) and now (what it shows).
 *   read() is exported for api/review.js, which only reads.
 *   Without CLICKUP_TOKEN or OFFICE_CORE_KEY every op answers { linked:false }
 *   and the app queues approved changes instead.
 * MKC CORE
 *   When OFFICE_CORE_KEY is set (the same value as on Frontrow Manager, at
 *   least 32 characters), team, task, comments, update, comment and create
 *   go to MKC Core's office door (MKC_CORE_URL, default Frontrow Manager's
 *   address, + /api/core-office). Reads then come from Core's copy, so the
 *   office stops spending ClickUp's daily call limit on them; Core writes to
 *   ClickUp and reads the change back from its copy. The answers keep the
 *   shapes above. ClickUp is used directly when Core is not set up, cannot be
 *   reached for a read, has not copied the item (404) or turns a change away
 *   before making it (401, 429, 503, linked:false). create_account stays on
 *   ClickUp: Core's account op does not set the sub-branch or status yet.
 * ASSUMPTIONS
 *   - Workspace, list and user ids are fixed below; none is a secret.
 *   - New tasks can only be created in the Requests list.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-10  Read-back after every change; date_created on items; read() for reviews.
 *   v3  2026-12-10  Bots' home lists in the team read.
 *   v4  2026-12-10  CRM accounts (create_account), comments (read), the Reports list.
 *   v5  2026-12-11  MKC Core first when OFFICE_CORE_KEY is set; ClickUp stays the fallback.
 *   v6  2026-12-12  waiting[] in team: items marked as waiting on MK, from Core when it sends
 *                   them, otherwise read from ClickUp.
 *   v7  2026-12-12  The task system from the routing map: the browser sends system ('clickup'
 *                   or 'core', from the office_routes row "waiting"), passed on to MKC Core with
 *                   team and create. A uuid id is an item in MKC Core's Work space. On MKC Core
 *                   nothing falls back to ClickUp: if Core can't answer, the office says so.
 *   v7.1 2026-12-14 On MKC Core, a team answer without waiting[] means none, not a ClickUp read.
 *   v8  2026-12-15 needs and answer: the Needs you inbox and MK's answers, through MKC Core's door
 *                   (sql/025). The office always sends them on MKC Core; ClickUp never answers them.
 */
const { send, member, body, secret } = require('./_lib');
const CRM = require('./_crm');

const API = 'https://api.clickup.com/api/v2';
const TEAM = '25724879';
const MK = '63106208';
const LISTS = { run: '1600400000011900', sync: '1600400000011899', proj: '1600400000011901', req: '1600400000011903' };
const TEAM_FOLDER = '1600400000005101'; // SA - Digital Team: where bots keep their home lists
const PRIORITY = { urgent: 1, high: 2, normal: 3, low: 4, none: null };
const okId = (v) => /^[A-Za-z0-9_-]{5,20}$/.test(String(v || '')) || isCoreId(v);
/** An item made in MKC Core's Work space (a uuid); ClickUp's ids are shorter. */
function isCoreId(v) { return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(String(v || '')); }
/** The task system the routing map names, as the browser sends it: 'core' or 'clickup'. */
function taskSystem(b) { return b && b.system === 'core' ? 'core' : 'clickup'; }

/** The marker for "waiting on MK" the browser sends, or the default. */
function waitingTag(b) { const t = String((b && b.waiting_tag) || '').toLowerCase(); return /^[a-z0-9-]{2,40}$/.test(t) ? t : 'waiting-on-mk'; }

/** Open items anywhere in the workspace that carry the waiting tag. Read-only; [] without a token. */
async function waitingItems(token, tag) {
  if (!token) return [];
  const r = await cu(token, 'GET', `/team/${TEAM}/task?tags[]=${encodeURIComponent(tag)}&include_closed=false&subtasks=true&order_by=updated`);
  return r.ok && r.data && Array.isArray(r.data.tasks) ? r.data.tasks.slice(0, 100).map(slim) : [];
}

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

/** MKC Core's office door. On only when OFFICE_CORE_KEY is set. */
const CORE_OPS = ['team', 'task', 'comments', 'update', 'comment', 'create', 'needs', 'answer'];
function coreKey() { const k = secret('OFFICE_CORE_KEY'); return k.length >= 32 ? k : ''; }
function coreUrl() { return (secret('MKC_CORE_URL') || 'https://frontrow-manager.mkcworkspace.com').replace(/\/+$/, '') + '/api/core-office'; }

/** One call to MKC Core. Returns { ok, status, data }; status 0 when Core did not answer. */
async function core(payload) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), 25000);
  try {
    const r = await fetch(coreUrl(), {
      method: 'POST', signal: ctrl.signal,
      headers: { Authorization: `Bearer ${coreKey()}`, 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    let data = null;
    try { data = await r.json(); } catch (e) { /* empty body */ }
    return { ok: r.ok, status: r.status, data };
  } catch (e) {
    return { ok: false, status: 0, data: null };
  } finally { clearTimeout(t); }
}

/**
 * Answers an op from MKC Core. Returns { status, body } to send, or null to
 * use ClickUp directly instead. A write is only handed to ClickUp when Core
 * turned it away before making it, so a change is never made twice.
 */
async function viaCore(op, b, me) {
  const actor = 'office ' + String(me.id || '').slice(0, 8);
  if (op === 'team') {
    const tag = waitingTag(b);
    const onCore = taskSystem(b) === 'core';
    const r = await core({ op: 'team', homes: Array.isArray(b.homes) ? b.homes.slice(0, 12) : [], waiting_tag: tag, system: taskSystem(b) });
    if (!r.ok || !r.data || !r.data.linked) return onCore ? { status: 502, body: { message: 'MKC Core did not return the team’s work. It will be tried again.' } } : null;
    // Core sends waiting[] once it keeps the marker. On the ClickUp routing it is read from ClickUp until then;
    // on MKC Core it never is.
    const waiting = Array.isArray(r.data.waiting) ? r.data.waiting.slice(0, 100) : onCore ? [] : await waitingItems(secret('CLICKUP_TOKEN'), tag);
    // Core sends the Reports list with the team lists; the app reads it apart.
    const isReport = (t) => /^reports$/i.test(String((t.list && t.list.name) || '').trim());
    const all = Array.isArray(r.data.tasks) ? r.data.tasks : [];
    const reports = all.filter(isReport).sort((x, y) => Number(x.date_created || 0) - Number(y.date_created || 0)).slice(0, 100);
    const reportsList = reports.length ? String(reports[0].list.id || '') || null : null;
    return { status: 200, body: { linked: true, source: 'mkc-core', tasks: all.filter((t) => !isReport(t)), todos: r.data.todos || [], todos_scope: r.data.todos_scope || '', staff: r.data.staff || [], reports, reportsList, waiting, more: false } };
  }
  if (op === 'task' || op === 'comments') {
    if (!okId(b.id)) return { status: 400, body: { message: 'That item has no usable id.' } };
    const r = await core({ op: 'task', id: String(b.id) });
    if (!r.ok || !r.data || !r.data.item) return isCoreId(b.id) ? { status: r.status === 404 ? 404 : 502, body: { message: 'MKC Core did not return that item.' } } : null;
    if (op === 'task') return { status: 200, body: { linked: true, source: 'mkc-core', item: r.data.item } };
    const list = Array.isArray(r.data.item.comments) ? r.data.item.comments.slice().reverse() : [];
    return { status: 200, body: { linked: true, source: 'mkc-core', comments: list.slice(0, 50).map((x) => ({ text: String(x.body || '').slice(0, 2000), date: Date.parse(x.at) || null, by: String(x.author || '') })) } };
  }
  // Needs you (MKC Core sql/025): every open question and approval, and MK's answers to them.
  if (op === 'needs') {
    const r = await core({ op: 'needs' });
    if (!r.ok || !r.data || !Array.isArray(r.data.items)) return { status: r.status && r.status !== 200 ? r.status : 502, body: { message: (r.data && r.data.message) || 'MKC Core did not return what needs you. It will be tried again.' } };
    return { status: 200, body: { linked: true, source: 'mkc-core', ready: Boolean(r.data.ready), items: r.data.items.slice(0, 300) } };
  }
  if (op === 'answer') {
    if (!isCoreId(b.id)) return { status: 400, body: { message: 'That isn’t a question in MKC Core.' } };
    const r = await core({ op: 'answer', id: String(b.id), action: String(b.action || 'answer').slice(0, 12), text: String(b.text || '').slice(0, 4000), actor });
    if (r.status === 0) return { status: 502, body: { message: 'MKC Core did not answer, so it is not known whether your answer was saved. Check the item before trying again.' } };
    return { status: r.status, body: Object.assign({ source: 'mkc-core' }, r.data || { message: 'MKC Core gave no answer.' }) };
  }
  // update, comment, create
  const payload = op === 'update' ? { op, id: String(b.id || ''), change: String(b.change || ''), value: String(b.value || ''), actor }
    : op === 'comment' ? { op, id: String(b.id || ''), text: String(b.text || ''), actor }
    : { op, name: String(b.name || ''), description: String(b.description || ''), actor, system: taskSystem(b) };
  const r = await core(payload);
  if (r.status === 0) return { status: 502, body: { message: 'MKC Core did not answer, so it is not known whether the change was made. Check the item before trying again.' } };
  const turnedAway = [401, 404, 429, 503].includes(r.status) || (r.ok && r.data && r.data.linked === false);
  // On MKC Core, or for an item that lives there, ClickUp is never the fallback.
  if (turnedAway && (taskSystem(b) === 'core' || isCoreId(b.id))) return { status: r.status === 404 ? 404 : 503, body: { message: (r.data && r.data.message) || 'MKC Core turned the change away. Nothing was changed.' } };
  if (turnedAway) return null;
  return { status: r.status, body: Object.assign({ source: 'mkc-core' }, r.data || { message: 'MKC Core gave no answer.' }) };
}

const handler = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { message: 'Use POST.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const token = secret('CLICKUP_TOKEN');
  const b = body(req);
  const op = String(b.op || '');
  if (coreKey() && CORE_OPS.includes(op)) {
    const out = await viaCore(op, b, me);
    if (out) return send(res, out.status, out.body);
  }
  // Past this point only ClickUp is asked, which knows nothing of MKC Core's items.
  if (isCoreId(b.id) || (taskSystem(b) === 'core' && CORE_OPS.includes(op))) return send(res, 503, { message: 'The office is on MKC Core, and MKC Core’s door isn’t set up here (OFFICE_CORE_KEY).' });
  if (!token) return send(res, 200, { linked: false });

  if (op === 'team') {
    const week = Date.now() + 7 * 864e5;
    const calls = Object.keys(LISTS).map((k) => cu(token, 'GET', `/list/${LISTS[k]}/task?include_closed=true&subtasks=true&order_by=updated`));
    calls.push(cu(token, 'GET', `/team/${TEAM}/task?assignees[]=${MK}&due_date_lt=${week}&include_closed=false&order_by=due_date&subtasks=true`));
    const [out, waiting] = await Promise.all([Promise.all(calls), waitingItems(token, waitingTag(b))]);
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
    let reportsList = null;
    if (folder.ok && folder.data && Array.isArray(folder.data.lists)) {
      folder.data.lists.forEach((l) => {
        if (/^reports$/i.test(String(l.name || '').trim())) reportsList = String(l.id);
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
    // Reports: one task per report, named "CODE · Report · title", the report itself in the description.
    let reports = [];
    if (reportsList) {
      const r = await cu(token, 'GET', `/list/${reportsList}/task?include_closed=true&order_by=created&reverse=false`);
      reports = r.ok && r.data && Array.isArray(r.data.tasks) ? r.data.tasks.slice(0, 100).map(slim) : [];
    }
    return send(res, 200, { linked: true, tasks, todos, staff, reports, reportsList, waiting, more: todos.length >= 100 });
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

  if (op === 'comments') {
    if (!okId(b.id)) return send(res, 400, { message: 'That item has no usable id.' });
    const r = await cu(token, 'GET', `/task/${b.id}/comment`);
    if (!r.ok || !r.data) return send(res, 502, { message: 'ClickUp did not return the comments.' });
    const comments = (Array.isArray(r.data.comments) ? r.data.comments : []).slice(0, 50).map((x) => ({ text: String(x.comment_text || '').slice(0, 2000), date: Number(x.date) || null, by: String((x.user && x.user.username) || '') }));
    return send(res, 200, { linked: true, comments });
  }

  if (op === 'create_account') {
    // A new kind of write, asked for by MK: Sloane's CRM accounts, approved in the office, made the way the CRM makes them.
    const v = CRM.validAccount(b.name, b);
    if (!v.ok) return send(res, 400, { message: v.problems.join(' ') });
    const a = v.account;
    const r = await cu(token, 'POST', `/list/${CRM.ACCOUNTS_LIST}/task`, { name: a.name, description: a.notes || undefined });
    if (!r.ok || !r.data || !okId(r.data.id)) return send(res, 502, { message: 'The CRM account was not created.' });
    const id = String(r.data.id);
    const field = (fid, value) => cu(token, 'POST', `/task/${id}/field/${fid}`, { value });
    const steps = [await field(CRM.FIELDS.BRANCH, [CRM.BRANCHES[a.branch]])];
    if (a.sub_index !== null) steps.push(await field(a.branch === 'MCO' ? CRM.FIELDS.SUB_BRANCH_MCO : CRM.FIELDS.SUB_BRANCH_JTG, a.sub_index));
    steps.push(await field(CRM.FIELDS.ACCOUNT_STATUS, CRM.STATUSES.indexOf(a.status)));
    const ts = new Intl.DateTimeFormat('en-US', { timeZone: 'America/New_York', month: 'short', day: 'numeric', year: 'numeric', hour: 'numeric', minute: '2-digit' }).format(new Date());
    await cu(token, 'POST', `/task/${id}/comment`, { comment_text: `[LOG] Entry created — Sloane (MKC office), approved by MK | ${ts}`, notify_all: false });
    // Read it back: the right list, the branch label and the status.
    const back = await cu(token, 'GET', `/task/${id}`);
    const t = back.ok && back.data ? back.data : null;
    const cf = t && Array.isArray(t.custom_fields) ? t.custom_fields : [];
    const has = (fid) => cf.find((f) => f.id === fid);
    const inList = Boolean(t && t.list && String(t.list.id) === CRM.ACCOUNTS_LIST);
    const branchOk = Boolean(has(CRM.FIELDS.BRANCH) && JSON.stringify(has(CRM.FIELDS.BRANCH).value || '').includes(CRM.BRANCHES[a.branch]));
    const fieldsOk = steps.every((x) => x.ok);
    return send(res, 200, { linked: true, done: true, id, url: String((t && t.url) || r.data.url || ''), verified: inList && branchOk && fieldsOk, now: { list: inList ? 'Companies & Accounts' : String((t && t.list && t.list.name) || ''), branch: branchOk ? a.branch : 'not set', fields: fieldsOk ? 'all set' : 'some fields were not set' } });
  }

  return send(res, 400, { message: 'Unknown request.' });
};

module.exports = handler;
module.exports.read = read;
