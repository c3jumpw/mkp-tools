/**
 * review.js — POST /api/review
 * PURPOSE  The second pair of eyes. Before MK approves anything, a second
 *          assistant checks each change the first one proposed:
 *            - against the item as it stands in ClickUp now: does that status
 *              exist on the item's list, is it already set, has the date
 *              passed, is the item closed, is a new request a duplicate;
 *            - against the conversation: did MK ask for it, and is the value
 *              what he said;
 *            - against the house rules: no passwords or account numbers go
 *              into ClickUp.
 * DATA FLOW
 *   Browser sends { author, reviewer, persona?, model, private, transcript,
 *   updates[] }. This route reads ClickUp (GET only, through the read()
 *   helper in api/clickup.js), runs the rule checks,
 *   then asks the reviewer one question about the conversation, and returns
 *   { by, reviews: [{ verdict: ok|warn|block, notes[] }], rules, model }.
 *   The browser saves each review on its office_actions row.
 * ASSUMPTIONS
 *   - Read-only: nothing is changed here.
 *   - A private conversation (it carried Mission Control) is read by Claude
 *     only, as in turn.js and recap.js. Without a Claude key the
 *     conversation check is skipped and the review says so.
 *   - Without CLICKUP_TOKEN only the conversation check runs.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-10  New CRM accounts: checked against every account already in the CRM, and
 *                   against the CRM's branches, sub-branches and statuses.
 *   v3  2026-12-28  The rule checks are exported for api/_propose.js, so a card in the chat meets the same rules.
 */
const { send, member, body, secret, pickModel, claudeFor, ask, parseJson, WHO, personaOf } = require('./_lib');
// ClickUp is reached only through api/clickup.js; this route uses its read-only helper.
const { read: get } = require('./clickup');
const { ACCOUNTS_LIST, validAccount } = require('./_crm');

const REQUESTS = '1600400000011903';
const okId = (v) => /^[A-Za-z0-9_-]{5,20}$/.test(String(v || ''));
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const low = (v) => String(v || '').trim().toLowerCase();

/** A ClickUp due date (ms) as YYYY-MM-DD in New York, where MK lives; '' when there is none. */
function dayOf(ms) {
  const n = Number(ms);
  if (!n) return '';
  return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date(n));
}

/** Words of a task title, without the team code ("PA · ") and small words, for spotting duplicates. */
function words(name) {
  return new Set(low(name).replace(/^[a-z0-9_]+\s*·\s*/, '').split(/[^a-z0-9]+/).filter((w) => w.length > 2 && !['the', 'and', 'for', 'with', 'from'].includes(w)));
}
function overlap(a, b) {
  const A = words(a), B = words(b);
  if (!A.size || !B.size) return 0;
  let n = 0; A.forEach((w) => { if (B.has(w)) n++; });
  return n / Math.min(A.size, B.size);
}

/** Text that looks like a password, a PIN or an account or card number. */
function looksSecret(text) {
  const t = String(text || '');
  return /\b(password|passcode|passwd|pin|ssn|cvv|routing number|account number)\b\s*(is|:|=)/i.test(t) || /\b(?:\d[ -]?){12,19}\b/.test(t);
}

/**
 * The rule checks for one change. `task` is the item from ClickUp (or null),
 * `statuses` the names on its list, `requests` the open requests.
 * Returns { block[], warn[] }.
 */
function rules(u, task, statuses, requests, today) {
  const block = [], warn = [];
  if (looksSecret(u.value)) block.push('It looks like a password or an account number. Those never go into ClickUp.');
  if (u.change === 'new_account') {
    const a = validAccount(u.value, u.detail);
    a.problems.forEach((p) => block.push(p));
    const same = requests.accounts.find((r) => low(r.name) === low(u.value));
    if (same) block.push('The CRM already has an account named "' + str(same.name, 80) + '".');
    else { const near = requests.accounts.find((r) => overlap(r.name, u.value) >= 0.75); if (near) warn.push('The CRM has a similar account: "' + str(near.name, 80) + '". Check it is not the same company.'); }
    return { block, warn };
  }
  if (u.change === 'new_task') {
    const twin = requests.open.find((r) => overlap(r.name, u.value) >= 0.75);
    if (twin) warn.push('Looks like an open request already: "' + str(twin.name, 80) + '".');
    return { block, warn };
  }
  if (!task) return { block, warn };
  const closed = Boolean(task.status && (task.status.type === 'closed' || task.status.type === 'done'));
  if (u.change === 'status') {
    if (statuses.length && !statuses.some((s) => low(s) === low(u.value))) block.push('"' + str(u.value, 40) + '" is not a status on that list. Its statuses are: ' + statuses.join(', ') + '.');
    else if (task.status && low(task.status.status) === low(u.value)) warn.push('It is already "' + task.status.status + '", so nothing would change.');
  } else if (closed) warn.push('This item is already closed.');
  if (u.change === 'due_date') {
    if (u.value < today) warn.push('That date has already passed.');
    else if (Date.parse(u.value) - Date.parse(today) > 400 * 864e5) warn.push('That date is more than a year away.');
    if (dayOf(task.due_date) === u.value) warn.push('It is already due that day.');
  }
  if (u.change === 'priority') {
    const now = (task.priority && task.priority.priority) || 'none';
    if (low(now) === low(u.value)) warn.push('It is already ' + now + ' priority.');
  }
  return { block, warn };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { message: 'Use POST.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const b = body(req);
  const updates = Array.isArray(b.updates) ? b.updates.slice(0, 8).map((u) => ({ change: str(u && u.change, 20), item_id: str(u && u.item_id, 40), item: str(u && u.item, 120), value: str(u && u.value, 1500), summary: str(u && u.summary, 220), detail: u && typeof u.detail === 'object' ? u.detail : null })) : [];
  if (!updates.length) return send(res, 400, { message: 'Nothing to check.' });
  const reviewer = WHO[String(b.reviewer || '')] || WHO.ea;
  const author = WHO[String(b.author || '')] || personaOf(b.persona);
  const today = dayOf(Date.now());

  // 1. Rule checks against ClickUp, read-only.
  const token = secret('CLICKUP_TOKEN');
  const found = updates.map(() => ({ block: [], warn: [] }));
  if (token) {
    const ids = Array.from(new Set(updates.filter((u) => u.change !== 'new_task' && u.change !== 'new_account' && okId(u.item_id)).map((u) => u.item_id)));
    const tasks = {};
    (await Promise.all(ids.map((id) => get(token, `/task/${id}`)))).forEach((r, i) => { tasks[ids[i]] = r; });
    const listIds = Array.from(new Set(Object.values(tasks).filter((r) => r.ok && r.data && r.data.list).map((r) => String(r.data.list.id))));
    const statuses = {};
    (await Promise.all(listIds.map((id) => get(token, `/list/${id}`)))).forEach((r, i) => { statuses[listIds[i]] = r.ok && r.data && Array.isArray(r.data.statuses) ? r.data.statuses.map((s) => String(s.status || '')).filter(Boolean) : []; });
    const requests = { open: [], accounts: [] };
    if (updates.some((u) => u.change === 'new_task')) {
      const r = await get(token, `/list/${REQUESTS}/task?include_closed=false`);
      requests.open = r.ok && r.data && Array.isArray(r.data.tasks) ? r.data.tasks.map((t) => ({ name: String(t.name || '') })) : [];
    }
    if (updates.some((u) => u.change === 'new_account')) {
      // Every account in the CRM, closed ones too, a page at a time.
      for (let page = 0; page < 10; page++) {
        const r = await get(token, `/list/${ACCOUNTS_LIST}/task?include_closed=true&archived=false&page=${page}`);
        const list = r.ok && r.data && Array.isArray(r.data.tasks) ? r.data.tasks : [];
        list.forEach((t) => requests.accounts.push({ name: String(t.name || '') }));
        if (!r.ok) found.forEach((f, i) => { if (updates[i].change === 'new_account' && !f.warn.length) f.warn.push('The CRM could not be read, so duplicates were not checked.'); });
        if (!r.ok || list.length < 100 || (r.data && r.data.last_page)) break;
      }
    }
    updates.forEach((u, i) => {
      if (u.change !== 'new_task' && u.change !== 'new_account') {
        const r = tasks[u.item_id];
        if (r && r.status === 404) { found[i].block.push('That item no longer exists in ClickUp.'); return; }
        if (!r || !r.ok) { found[i].warn.push('ClickUp did not return the item, so it could not be checked.'); return; }
      }
      const t = u.change === 'new_task' || u.change === 'new_account' ? null : tasks[u.item_id].data;
      const out = rules(u, t, t && t.list ? statuses[String(t.list.id)] || [] : [], requests, today);
      found[i].block.push(...out.block); found[i].warn.push(...out.warn);
    });
  } else {
    updates.forEach((u, i) => {
      if (looksSecret(u.value)) found[i].block.push('It looks like a password or an account number. Those never go into ClickUp.');
      if (u.change === 'new_account') { validAccount(u.value, u.detail).problems.forEach((p) => found[i].block.push(p)); found[i].warn.push('ClickUp is not linked, so the CRM was not checked for duplicates.'); }
    });
  }

  // 2. The reviewer reads the conversation: did MK ask for each change, and is the value his?
  const isPrivate = Boolean(b.private);
  const m = isPrivate ? claudeFor(String(b.model || '')) : pickModel(String(b.model || ''));
  const transcript = Array.isArray(b.transcript) ? b.transcript.slice(-60) : [];
  let used = null, talkNote = '';
  if (!m) talkNote = isPrivate ? 'The conversation was not re-read: it includes Mission Control, which only Claude may read.' : 'The conversation was not re-read: no model is set up.';
  else if (transcript.length < 2) talkNote = 'The conversation was too short to re-read.';
  else {
    const system = `You are ${reviewer.name}, MK's ${reviewer.title}. ${author.name} has proposed changes after a conversation with MK. ` +
      'Your job is quality control. For each numbered change, decide two things from the transcript only: asked (did MK ask for it or clearly agree to it?) and matches (is the item and the value what he said?). ' +
      'Return ONLY one JSON object: {"checks":[{"n":1,"asked":true,"matches":true,"note":""}]}. note is one short plain sentence, written to MK, only when asked or matches is false. Be strict: a change MK never mentioned is not asked.';
    const user = 'CHANGES:\n' + updates.map((u, i) => `${i + 1}. ${u.change} on "${u.item || (u.change === 'new_account' ? '(new CRM account)' : '(new request)')}" -> ${u.value}${u.detail ? ' ' + JSON.stringify(u.detail).slice(0, 300) : ''} (${u.summary})`).join('\n') +
      '\n\nTRANSCRIPT:\n' + transcript.map((t) => `${t && t.role === 'assistant' ? author.name : 'MK'}: ${str(t && t.content, 1200)}`).join('\n').slice(-14000);
    const r = await ask(m, { system, history: [{ role: 'user', content: user }], json: true, maxTokens: 1500 });
    const p = r.ok ? parseJson(r.text) : null;
    if (!p || !Array.isArray(p.checks)) talkNote = 'The conversation could not be re-read just now.';
    else {
      used = m.id;
      p.checks.forEach((c) => {
        const i = Number(c && c.n) - 1; if (!(i >= 0 && i < updates.length)) return;
        const note = str(c.note, 200).trim();
        if (c.asked === false) found[i].warn.push(note || 'MK did not clearly ask for this in the conversation.');
        else if (c.matches === false) found[i].warn.push(note || 'This does not match what MK said.');
      });
    }
  }

  const reviews = found.map((f) => {
    const notes = f.block.concat(f.warn);
    if (talkNote) notes.push(talkNote);
    return { verdict: f.block.length ? 'block' : f.warn.length ? 'warn' : 'ok', notes: notes.slice(0, 5) };
  });
  return send(res, 200, { by: reviewer.name, reviews, rules: Boolean(token), model: used, at: new Date().toISOString() });
};
module.exports.checks = { rules, looksSecret, overlap, dayOf };
