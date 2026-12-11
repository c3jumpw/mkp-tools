/**
 * recap.js — POST /api/recap
 * PURPOSE  Turns a finished conversation into the slide recap: topics,
 *          questions and answers, proposed updates and comments, context the
 *          assistant still needs, and next steps.
 * DATA FLOW
 *   Browser sends: assistant, model id, transcript [{role,content}], and
 *   items [{id,name,status,list}] it knows about. The model returns JSON;
 *   this route checks every field before sending it back. An update that
 *   names an item the browser did not send is moved to next steps, so the
 *   app can never be led to change something the person cannot see.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-10  Private conversations (Mission Control) are recapped by Claude only and
 *                   may come back with a coach note for the person to save.
 *   v3  2026-12-10  Sloane can propose a new CRM account (change new_account, with detail).
 */
const { send, member, body, pickModel, claudeFor, ask, parseJson, WHO, personaOf } = require('./_lib');
const { validAccount, STATUSES } = require('./_crm');

const CHANGES = ['status', 'due_date', 'priority', 'comment', 'new_task', 'new_account'];
const str = (v, n) => String(v == null ? '' : v).slice(0, n);
const arr = (v) => (Array.isArray(v) ? v.slice(0, 8) : []);

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { message: 'Use POST.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const b = body(req);
  const w = /^[a-z0-9_]{2,24}$/.test(String(b.assistant || '')) ? String(b.assistant) : 'ea';
  const who = WHO[w] || personaOf(b.persona);
  const isPrivate = Boolean(b.private);
  const m = isPrivate ? claudeFor(String(b.model || '')) : pickModel(String(b.model || ''));
  if (!m && isPrivate) return send(res, 409, { message: 'This conversation includes Mission Control, which is shared only with Claude. Add ANTHROPIC_API_KEY to the Vercel project and redeploy.' });
  if (!m) return send(res, 503, { message: 'No model is set up yet. Add GEMINI_API_KEY to the Vercel project, then redeploy.' });
  const transcript = Array.isArray(b.transcript) ? b.transcript.slice(-60) : [];
  if (transcript.length < 2) return send(res, 400, { message: 'There is not enough conversation to recap yet.' });
  const items = Array.isArray(b.items) ? b.items.slice(0, 120).map((i) => ({ id: str(i && i.id, 40), name: str(i && i.name, 100), status: str(i && i.status, 40), list: str(i && i.list, 60) })).filter((i) => i.id) : [];
  const ids = {};
  items.forEach((i) => { ids[i.id] = i; });

  const system = `You analyse a finished conversation between MK and his ${who.title}, ${who.name}. Return ONLY one JSON object with these keys:\n` +
    'title: at most 8 words.\n' +
    'topics: array of {title, summary}, a 1-2 sentence summary each.\n' +
    'qa: array of {q, a} for each question MK asked and the answer he got.\n' +
    'updates: array of {change, item_id, item, value, summary}. change is one of status, due_date, priority, comment, new_task. item_id is an id from ITEMS (empty for new_task). ' +
    "value is the new status name, a date as YYYY-MM-DD, a priority (urgent, high, normal, low, none), the comment text, or the new task's title. summary is one sentence. " +
    'Include only changes MK asked for or clearly agreed to, and notes he wanted recorded on an item.\n' +
    (w === 'ea' ? 'Sloane can also propose change new_account: a new account in the MKC CRM. value is the company name; add detail: {branch: JTG, UNY, MCO or MKC SA; sub_branch: for MCO one of BCM (Consulting), MCO INV (Investing), Anvil (The Anvil); for JTG its sub-branch code; status: one of ' + STATUSES.join(', ') + '; notes: one or two sentences on who they are and the relationship}. Only when MK asked for the account.\n' : '') +
    'context_needed: array of questions MK must answer before the work can continue.\n' +
    'next_steps: array of short strings saying who does what next.\n' +
    (isPrivate ? 'coach_note: null, or {kind, title, body} when the conversation was a check-in, a review or a planning session about his plan, habits, quests or money. ' +
      'kind is daily (a check-in on one day), weekly (a review of a week) or note. title is at most 8 words. body is 3 to 8 plain sentences: what was reviewed, what MK committed to, and what to watch next.\n' : '') +
    `Use only what was said and the ITEMS list. Empty arrays are fine. Today is ${new Date().toISOString().slice(0, 10)}.`;
  const user = `ITEMS:\n${JSON.stringify(items)}\n\nTRANSCRIPT:\n` +
    transcript.map((t) => `${t && t.role === 'assistant' ? who.name : 'MK'}: ${str(t && t.content, 1500)}`).join('\n').slice(-16000);

  const r = await ask(m, { system, history: [{ role: 'user', content: user }], json: true, maxTokens: 4096 });
  if (!r.ok) return send(res, 502, { message: r.message });
  const p = parseJson(r.text);
  if (!p || typeof p !== 'object') return send(res, 502, { message: 'The recap came back in a form the app could not read. Try again.' });

  const next = arr(p.next_steps).map((x) => str(x, 220)).filter(Boolean);
  const updates = [];
  arr(p.updates).forEach((u) => {
    const change = str(u && u.change, 20);
    const id = str(u && u.item_id, 40);
    const value = str(u && u.value, 1500);
    const summary = str(u && u.summary, 220) || value;
    if (!CHANGES.includes(change) || !value) return;
    if (change === 'new_account') {
      // CRM accounts are Sloane's; anyone else's proposal becomes a next step for her.
      if (w !== 'ea') { next.push(`Ask Sloane to create the CRM account "${value}".`); return; }
      const v = validAccount(value, u.detail);
      updates.push({ change, item_id: '', item: '', value: v.account.name, summary, detail: v.account });
      return;
    }
    if (change !== 'new_task' && !ids[id]) { next.push(`${summary} (item not matched, so this one is by hand)`); return; }
    if (change === 'due_date' && !/^\d{4}-\d{2}-\d{2}$/.test(value)) { next.push(`${summary} (no clear date was given)`); return; }
    if (change === 'priority' && !['urgent', 'high', 'normal', 'low', 'none'].includes(value)) { next.push(`${summary} (no clear priority was given)`); return; }
    updates.push({ change, item_id: change === 'new_task' ? '' : id, item: change === 'new_task' ? '' : ids[id].name, value, summary });
  });
  const cn = isPrivate && p.coach_note && typeof p.coach_note === 'object' ? p.coach_note : null;
  const coach = cn && str(cn.body, 2000).trim() ? { kind: ['daily', 'weekly', 'note'].includes(str(cn.kind, 10)) ? str(cn.kind, 10) : 'note', title: str(cn.title, 80) || 'Check-in', body: str(cn.body, 2000).trim(), saved: false } : null;
  return send(res, 200, {
    coach,
    title: str(p.title, 80) || 'Conversation',
    topics: arr(p.topics).map((t) => ({ title: str(t && t.title, 80), summary: str(t && t.summary, 400) })).filter((t) => t.title || t.summary),
    qa: arr(p.qa).map((t) => ({ q: str(t && t.q, 300), a: str(t && t.a, 600) })).filter((t) => t.q),
    updates,
    context: arr(p.context_needed).map((q) => ({ q: str(q, 300), a: '', saved: false })).filter((c) => c.q),
    next,
    model: m.id
  });
};
