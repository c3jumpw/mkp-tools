/**
 * _propose.js — a change Sloane puts in front of MK during a conversation
 * PURPOSE  Turns "move that to Friday" into a card with a "Do it" button, right in the
 *          chat. This file only CHECKS a proposal and describes it. It changes nothing.
 * DATA FLOW
 *   Claude calls propose_change -> check() reads the item as it stands now (MKC Core, or the
 *   team list with MK's own sign-in), runs the rule checks -> the card goes to the browser ->
 *   MK taps Do it -> the browser makes the change through api/clickup.js (or, for a hand-off,
 *   adds a directive), the same way an approved recap change is made, and reads it back.
 * THE LIMITS (they are in this file, not in the prompt)
 *   - KINDS is all there is. There is no kind for sending as MK, paying, signing, deleting,
 *     access, or putting something live.
 *   - What the card shows comes from the item itself, not from what Claude calls it, so a
 *     wrong or misled proposal is visible before the tap.
 *   - A change the rules refuse never becomes a card. A doubtful one says so on the card.
 *   - Nothing here can tap. A tap is the only yes, and only for what the card shows.
 * VERSION HISTORY
 *   v1  2026-12-28  Initial version (MK's ask: act on a request inside the chat).
 */
const { core, coreKey } = require('./clickup');
const { rules, looksSecret, overlap, dayOf } = require('./review').checks;
const { rows, CODE, cut } = require('./_look').helpers;

const KINDS = ['status', 'due_date', 'priority', 'comment', 'new_task', 'hand_off'];
const MAX_CARDS = 3; // in one turn
const REQUESTS = '1600400000011903';
const BUILTIN = { pa: 'Pia' };

const TOOL = {
  name: 'propose_change',
  description: 'Put one change in front of MK as a card with a "Do it" button. It changes nothing by itself: only MK\'s tap does. Use it when MK asks for a change, or agrees to one you suggested. One card per change, at most 3 in a reply. ' +
    'kind: status, due_date, priority or comment on an existing item (item_id from the office data or a look-up); new_task for a new request; hand_off to give work to a teammate, who reads it at the start of their next run. ' +
    'Nothing else can be done from here: no sending as MK, no paying, signing, deleting, access or going live.',
  input_schema: { type: 'object', properties: {
    kind: { type: 'string', enum: KINDS },
    item_id: { type: 'string', description: 'The existing item. Leave out for new_task and hand_off.' },
    value: { type: 'string', description: 'The new status name; a date as YYYY-MM-DD; urgent, high, normal, low or none; the comment; the new request\'s title; or, for hand_off, what the teammate should do, complete enough to act on alone.' },
    to: { type: 'string', description: 'hand_off only: the teammate\'s code' },
    why: { type: 'string', description: 'One short plain sentence for MK' },
    urgent: { type: 'boolean', description: 'true only when waiting would cost something' }
  }, required: ['kind', 'value'], additionalProperties: false }
};

const no = (message) => ({ ok: false, message });

/** Check one proposal. Resolves to { ok:true, card } or { ok:false, message }. Reads only. */
async function check(me, a) {
  const kind = String(a.kind || ''), value = String(a.value == null ? '' : a.value).trim();
  if (!KINDS.includes(kind)) return no('That is not a change that can be made from here.');
  if (!value) return no('Say what the change is.');
  if (looksSecret(value)) return no('It looks like a password or an account number. Those never go on an item or to a teammate.');
  const card = { kind, value: '', item_id: '', item: '', from: '', to: '', toName: '', why: cut(a.why, 200), urgent: a.urgent === true, warn: [] };
  if (kind === 'hand_off') {
    const to = String(a.to || '').toLowerCase();
    if (!CODE.test(to) || to === 'ea') return no('Name the teammate by their code.');
    if (value.length > 520) return no('Keep a hand-off under 520 characters.');
    let name = BUILTIN[to] || '';
    const r = await rows(me, 'office_staff?' + new URLSearchParams({ select: 'code,name,status', user_id: 'eq.' + me.id, code: 'eq.' + to, limit: '1' }));
    if (!r && !name) return no('The team list did not answer.');
    const s = r && r[0];
    if (!s && !name) return no('There is no teammate with that code.');
    if (s && s.status === 'retired') return no(cut(s.name, 40) + ' has left the team.');
    if (s && s.name) name = cut(s.name, 40);
    if (s && s.status !== 'active' && !BUILTIN[to]) card.warn.push(name + ' is ' + (s.status === 'paused' ? 'paused' : 'not running yet') + ', so this waits until that changes.');
    return { ok: true, card: Object.assign(card, { value, to, toName: name }) };
  }
  if (!coreKey()) return no('MKC Core is not linked here, so nothing can be checked or changed.');
  if (kind === 'new_task') {
    const title = cut(value, 180);
    const r = await core({ op: 'team', homes: [], waiting_tag: 'waiting-on-mk', system: 'core' });
    const open = r.ok && r.data && Array.isArray(r.data.tasks) ? r.data.tasks.filter((t) => t && !t.closed && t.list && (String(t.list.id) === REQUESTS || /requests/i.test(String(t.list.name || '')))) : null;
    if (!open) card.warn.push('The open requests could not be read, so duplicates were not checked.');
    else card.warn.push(...rules({ change: kind, value: title }, null, [], { open, accounts: [] }, dayOf(Date.now())).warn);
    return { ok: true, card: Object.assign(card, { value: title }) };
  }
  const id = String(a.item_id || '');
  if (!/^[A-Za-z0-9_-]{5,40}$/.test(id)) return no('Name the item by its id. Look it up first if you do not have it.');
  if (kind === 'due_date' && (!/^\d{4}-\d{2}-\d{2}$/.test(value) || isNaN(Date.parse(value)) || new Date(value).toISOString().slice(0, 10) !== value)) return no('Give the date as YYYY-MM-DD.');
  if (kind === 'priority' && !['urgent', 'high', 'normal', 'low', 'none'].includes(value.toLowerCase())) return no('The priorities are urgent, high, normal, low and none.');
  const r = await core({ op: 'task', id });
  const t = r.ok && r.data && r.data.item;
  if (!t) return no(r.status === 404 ? 'There is no such item.' : 'The item could not be read, so the change could not be checked.');
  // The same rules a recap's changes go through, on the item as MKC Core has it now.
  const statuses = Array.isArray(t.statuses) ? t.statuses.map(String) : [];
  const as = { status: { status: String(t.status || ''), type: t.closed ? 'closed' : 'open' }, due_date: Number(t.due_date) || Date.parse(t.due_date) || null, priority: { priority: t.priority || null } };
  let v = value;
  if (kind === 'status') v = statuses.find((s) => s.toLowerCase() === value.toLowerCase()) || value;
  if (kind === 'priority') v = value.toLowerCase();
  if (kind === 'comment') v = value.slice(0, 1500);
  const f = rules({ change: kind, value: v }, as, statuses, { open: [], accounts: [] }, dayOf(Date.now()));
  if (f.block.length) return no(f.block.join(' '));
  if (kind === 'status' && !statuses.length) f.warn.push('The list\'s statuses could not be read, so this one may be refused.');
  const from = kind === 'status' ? as.status.status : kind === 'due_date' ? dayOf(as.due_date) || 'no date' : kind === 'priority' ? String(t.priority || 'none') : '';
  return { ok: true, card: Object.assign(card, { item_id: id, item: cut(t.name, 140), value: v, from: cut(from, 40), warn: f.warn }) };
}

/**
 * Look-ups plus cards, in the shape api/_lib.js runs. A fresh one is made for every turn,
 * because it counts that turn's cards.
 */
function withCards(look) {
  let made = 0;
  return {
    cards: true,
    tools: look.tools.concat([TOOL]),
    label: (name, input) => name === TOOL.name ? { name, bot: '', text: '' } : look.label(name, input),
    async run(me, name, input) {
      if (name !== TOOL.name) return look.run(me, name, input);
      if (!me || !me.token) return { ok: false, text: 'There is no one signed in.' };
      if (made >= MAX_CARDS) return { ok: false, text: 'No more cards in this reply. Say what is left and ask MK whether to go on.' };
      made++; // counted before the check, so side-by-side calls cannot pass the limit
      let r;
      try { r = await check(me, input && typeof input === 'object' && !Array.isArray(input) ? input : {}); } catch (e) { r = no('The change could not be checked.'); }
      if (!r.ok) { made--; return { ok: false, text: 'No card was made. ' + r.message }; }
      return { ok: true, card: r.card, text: JSON.stringify({ note: 'MK now sees this as a card with Do it and Not now. NOTHING HAS CHANGED YET. Say in one sentence what a tap would do. Do not say it is done.', card: r.card }).slice(0, 4000) };
    }
  };
}

module.exports = { TOOL, KINDS, check, withCards };
