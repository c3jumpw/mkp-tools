/**
 * =========================================================================
 * _lib.js — shared helpers for the MKC office server functions
 * =========================================================================
 * PURPOSE
 *   Sign-in check, JSON replies, and the two model providers (Gemini and
 *   Claude) behind one small interface. Files that start with "_" are not
 *   served as routes by Vercel.
 *
 * DATA FLOW
 *   Browser (signed in with Supabase) -> /api/* with "Authorization: Bearer
 *   <Supabase access token>" -> member() checks the token with Supabase and
 *   that the user is listed in office_members -> the route does its work.
 *
 * ASSUMPTIONS
 *   - SUPABASE_KEY is the project's publishable key (public by design; row
 *     security keeps data private). No secret is ever written in this repo.
 *   - Secrets come from Vercel environment variables only:
 *       GEMINI_API_KEY     voice transcription and Gemini replies
 *       ANTHROPIC_API_KEY  optional; turns on the Claude models
 *       CLICKUP_TOKEN      optional; turns on live ClickUp reads and writes
 *
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-10  claudeFor(): private data (Mission Control) is answered by Claude only.
 *   v3  2026-12-10  Error messages name the key that was rejected; checkKeys() for /api/health.
 *   v4  2026-12-10  Gemini: when a model is overloaded (503), retry once, then try the other
 *                   Gemini models. Seen live: Flash returned 503 while Flash-Lite answered.
 *   v5  2026-12-10  personaOf() carries a bot's playbook (how it works), up to 6000 characters.
 *   v6  2026-12-10  Speed: streamReply() streams a reply as it is written (Gemini and Claude),
 *                   and a system prompt given as { stable, volatile } lets Claude cache the
 *                   stable part between turns (faster first words, cheaper input).
 *   v7  2026-12-11  Exports SUPABASE_URL and SUPABASE_KEY for the Grok bridge (api/bridge.js).
 *   v8  2026-12-14  Sloane is the Operations Director: her remit takes in running the digital team.
 *   v9  2026-12-28  claudeRounds(): a streamed Claude reply that may stop for read-only look-ups
 *                   (api/_look.js) and carry on; every Claude reply reports its token use.
 * =========================================================================
 */

const SUPABASE_URL = 'https://gnhrdsndmjswkmcmoamr.supabase.co';
const SUPABASE_KEY = 'sb_publishable_4152AaKgN3Q_jrKcD-I4Tg_0_sUKNvr';
const GEMINI_ENDPOINT = 'https://generativelanguage.googleapis.com/v1beta/models';

/** Trim a secret and drop quotes pasted around it (both make providers reject a good key). */
function secret(name) {
  return String(process.env[name] || '').trim().replace(/^(['"])(.*)\1$/, '$2');
}

/** Send a JSON reply. */
function send(res, status, body) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json; charset=utf-8');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify(body));
}

/**
 * Who is calling. Returns { id, token } for a signed-in member of the
 * office, or null. Both checks go to Supabase with the caller's own token,
 * so this function needs no service key.
 */
async function member(req) {
  const h = String(req.headers.authorization || '');
  const token = h.startsWith('Bearer ') ? h.slice(7).trim() : '';
  if (!token) return null;
  try {
    const u = await fetch(`${SUPABASE_URL}/auth/v1/user`, { headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` } });
    if (!u.ok) return null;
    const user = await u.json();
    if (!user || !user.id) return null;
    const m = await fetch(`${SUPABASE_URL}/rest/v1/office_members?select=user_id&user_id=eq.${encodeURIComponent(user.id)}`, {
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${token}` }
    });
    if (!m.ok) return null;
    const rows = await m.json();
    return Array.isArray(rows) && rows.length ? { id: user.id, token } : null;
  } catch (e) {
    return null;
  }
}

/** The JSON body of a POST, whether Vercel parsed it or not. */
function body(req) {
  if (req.body && typeof req.body === 'object') return req.body;
  try { return JSON.parse(String(req.body || '{}')); } catch (e) { return {}; }
}

/**
 * The models a person can put an assistant on. `available` depends on which
 * keys are set. Ids are what the browser stores; `model` is the provider's
 * own name and can be overridden per level with an environment variable.
 */
function models() {
  const g = Boolean(secret('GEMINI_API_KEY'));
  const c = Boolean(secret('ANTHROPIC_API_KEY'));
  return [
    { id: 'gemini-fast', label: 'Gemini Flash-Lite · fastest', provider: 'gemini', model: process.env.GEMINI_MODEL_FAST || 'gemini-3.5-flash-lite', available: g },
    { id: 'gemini', label: 'Gemini Flash · everyday', provider: 'gemini', model: process.env.GEMINI_MODEL || 'gemini-3.8-flash', available: g },
    { id: 'gemini-pro', label: 'Gemini Argon · strongest Gemini', provider: 'gemini', model: process.env.GEMINI_MODEL_PRO || 'gemini-4-argon', available: g },
    { id: 'sonnet', label: 'Claude Sonnet 5.5', provider: 'claude', model: process.env.CLAUDE_MODEL_SONNET || 'claude-sonnet-5-5', available: c },
    { id: 'opus', label: 'Claude Opus 5.5', provider: 'claude', model: process.env.CLAUDE_MODEL_OPUS || 'claude-opus-5-5', available: c }
  ];
}

/** The model to use for a request: the one asked for if it is available, else the everyday default. */
function pickModel(id) {
  const all = models();
  return all.find((m) => m.id === id && m.available) || all.find((m) => m.id === 'gemini' && m.available) || all.find((m) => m.available) || null;
}

/**
 * The Claude model for a private conversation: the one asked for if it is a
 * Claude model, else Sonnet. Null when no Claude key is set. Private data
 * (Mission Control) is never sent to another provider.
 */
function claudeFor(id) {
  const all = models();
  return all.find((m) => m.id === id && m.provider === 'claude' && m.available) || all.find((m) => m.id === 'sonnet' && m.available) || null;
}

/** A system prompt as one string, whether it came as text or as { stable, volatile }. */
function flatSystem(sys) { return sys && typeof sys === 'object' ? [sys.stable, sys.volatile].filter(Boolean).join('\n\n') : (sys || ''); }
/**
 * Claude's system prompt. Given { stable, volatile }, the stable part is marked for prompt caching:
 * the next turn within a few minutes starts from the cache, so the first words come sooner and
 * that part costs a tenth as much. The volatile part (the time, the item in focus) stays outside.
 */
function claudeSystem(sys) {
  if (!sys) return undefined;
  if (typeof sys !== 'object') return sys;
  const blocks = [{ type: 'text', text: sys.stable || '', cache_control: { type: 'ephemeral' } }];
  if (sys.volatile) blocks.push({ type: 'text', text: sys.volatile });
  return blocks;
}

/** fetch with a time limit. */
async function timed(url, init, ms) {
  const ctrl = new AbortController();
  const t = setTimeout(() => ctrl.abort(), ms);
  try { return await fetch(url, { ...init, signal: ctrl.signal }); } finally { clearTimeout(t); }
}

/** A short, safe reason from a provider's error body. */
function why(status, text, keyName) {
  let reason = '';
  try { const e = JSON.parse(text).error || {}; reason = e.status || e.type || ''; } catch (e) { /* not JSON */ }
  if (status === 401 || status === 403 || /API_KEY_INVALID|authentication_error|invalid x-api-key/i.test(text)) return `${keyName || 'The API key'} was rejected by the provider. Replace it in the Vercel project settings, then redeploy.`;
  if (status === 404) return 'That model is not available to this key.';
  if (status === 429 || /RESOURCE_EXHAUSTED|quota|rate_limit|billing/i.test(text)) return 'The model is out of quota or rate limited right now. Try again shortly.';
  return `The model returned an error (${status}${reason ? ' ' + reason : ''}).`;
}

/**
 * Ask Gemini.
 * @param {string} model  Gemini model name.
 * @param {{system?:string, contents:Array, json?:boolean, maxTokens?:number, timeoutMs?:number}} o
 *   contents uses Gemini's shape: [{role:'user'|'model', parts:[{text}|{inlineData}]}].
 * @returns {Promise<{ok:true,text:string}|{ok:false,message:string}>}
 */
async function gemini(model, o) {
  const key = secret('GEMINI_API_KEY');
  if (!key) return { ok: false, message: 'GEMINI_API_KEY is not set in the Vercel project.' };
  const payload = {
    contents: o.contents,
    generationConfig: { temperature: 0.4, maxOutputTokens: o.maxTokens || 4096 }
  };
  if (o.system) payload.systemInstruction = { parts: [{ text: flatSystem(o.system) }] };
  if (o.json) payload.generationConfig.responseMimeType = 'application/json';
  /** One attempt on one model. `busy` marks an overload, which is worth another try. */
  async function once(name, ms) {
    let res;
    try {
      res = await timed(`${GEMINI_ENDPOINT}/${encodeURIComponent(name)}:generateContent`, {
        method: 'POST',
        // Key in a header rather than the URL, so it never lands in request logs.
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key },
        body: JSON.stringify(payload)
      }, ms);
    } catch (e) {
      return { ok: false, busy: false, message: e && e.name === 'AbortError' ? 'The model took too long to answer. Try again.' : 'Could not reach Gemini. Try again.' };
    }
    const text = await res.text();
    if (!res.ok) { console.error('gemini failed', res.status, name, text.slice(0, 300)); return { ok: false, busy: res.status === 503 || res.status === 500, message: why(res.status, text, 'GEMINI_API_KEY') }; }
    let data = null;
    try { data = JSON.parse(text); } catch (e) { /* handled below */ }
    const cand = data && data.candidates && data.candidates[0];
    const out = cand && cand.content && Array.isArray(cand.content.parts) ? cand.content.parts.map((p) => p.text || '').join('').trim() : '';
    if (!out) return { ok: false, busy: false, message: 'The model did not write anything. Try again.' };
    return { ok: true, text: out, model: name };
  }
  // The model asked for, once more after a short wait, then the other Gemini models (everyday first).
  const others = models().filter((m) => m.provider === 'gemini' && m.model !== model).sort((x, y) => (x.id === 'gemini' ? -1 : y.id === 'gemini' ? 1 : 0)).map((m) => m.model);
  const started = Date.now();
  let r = await once(model, o.timeoutMs || 50000);
  if (!r.ok && r.busy) { await new Promise((done) => setTimeout(done, 700)); r = await once(model, 20000); }
  for (let i = 0; i < others.length && !r.ok && r.busy && Date.now() - started < 30000; i++) r = await once(others[i], 20000);
  if (!r.ok && r.busy) r.message = 'Gemini is overloaded right now on every model that was tried. Wait a minute and send it again.';
  return r;
}

/**
 * Ask Claude (text only).
 * @param {string} model  Claude model name.
 * @param {{system?:string, messages:Array<{role:'user'|'assistant',content:string}>, maxTokens?:number, timeoutMs?:number}} o
 * @returns {Promise<{ok:true,text:string}|{ok:false,message:string}>}
 */
async function claude(model, o) {
  const key = secret('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, message: 'ANTHROPIC_API_KEY is not set in the Vercel project.' };
  let res;
  try {
    res = await timed('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' },
      body: JSON.stringify({ model, max_tokens: o.maxTokens || 2048, system: claudeSystem(o.system), messages: o.messages })
    }, o.timeoutMs || 50000);
  } catch (e) {
    return { ok: false, message: e && e.name === 'AbortError' ? 'The model took too long to answer. Try again.' : 'Could not reach Claude. Try again.' };
  }
  const text = await res.text();
  if (!res.ok) { console.error('claude failed', res.status, model, text.slice(0, 300)); return { ok: false, message: why(res.status, text, 'ANTHROPIC_API_KEY') }; }
  let data = null;
  try { data = JSON.parse(text); } catch (e) { /* handled below */ }
  const out = data && Array.isArray(data.content) ? data.content.map((b) => (b && b.type === 'text' ? b.text : '')).join('').trim() : '';
  if (!out) return { ok: false, message: 'The model did not write anything. Try again.' };
  return { ok: true, text: out };
}

/**
 * One interface over both providers for a plain conversation.
 * @param {object} m  an entry from models().
 * @param {{system:string, history:Array<{role:'user'|'assistant',content:string}>, json?:boolean, maxTokens?:number}} o
 */
async function ask(m, o) {
  // Both providers want the conversation to start with the user and alternate.
  const turns = [];
  (o.history || []).forEach((t) => {
    const role = t.role === 'assistant' ? 'assistant' : 'user';
    const content = String(t.content || '').slice(0, 6000);
    if (!content) return;
    if (turns.length && turns[turns.length - 1].role === role) turns[turns.length - 1].content += '\n' + content;
    else turns.push({ role, content });
  });
  while (turns.length && turns[0].role !== 'user') turns.shift();
  if (!turns.length) return { ok: false, message: 'Nothing to answer.' };
  if (m.provider === 'claude') {
    const sys = o.json ? flatSystem(o.system) + '\n\nReply with ONLY one JSON object, no prose and no code fence.' : o.system;
    return claude(m.model, { system: sys, messages: turns, maxTokens: o.maxTokens });
  }
  return gemini(m.model, {
    system: o.system, json: o.json, maxTokens: o.maxTokens,
    contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] }))
  });
}

/**
 * Ask each provider whether it accepts the key it was given, with a free
 * read-only call. Returns 'ok', 'missing', 'rejected' or 'unknown' for each.
 * 'ok' means the key is accepted; it does not prove there is credit behind it.
 */
async function checkKeys() {
  async function probe(name, url, headers, bad) {
    if (!secret(name)) return 'missing';
    try {
      const r = await timed(url, { method: 'GET', headers }, 8000);
      if (r.ok) return 'ok';
      return bad.includes(r.status) ? 'rejected' : 'unknown';
    } catch (e) { return 'unknown'; }
  }
  const [g, c, u] = await Promise.all([
    probe('GEMINI_API_KEY', `${GEMINI_ENDPOINT}?pageSize=1`, { 'x-goog-api-key': secret('GEMINI_API_KEY') }, [400, 401, 403]),
    probe('ANTHROPIC_API_KEY', 'https://api.anthropic.com/v1/models?limit=1', { 'x-api-key': secret('ANTHROPIC_API_KEY'), 'anthropic-version': '2023-06-01' }, [401, 403]),
    probe('CLICKUP_TOKEN', 'https://api.clickup.com/api/v2/user', { Authorization: secret('CLICKUP_TOKEN') }, [401, 403])
  ]);
  return { gemini: g, claude: c, clickup: u };
}

/** Read a server-sent-event stream, calling onEvent(eventName, dataText) for each event. */
async function readSse(body, onEvent) {
  const dec = new TextDecoder();
  let buf = '';
  for await (const chunk of body) {
    buf += typeof chunk === 'string' ? chunk : dec.decode(chunk, { stream: true });
    let i;
    while ((i = buf.indexOf('\n\n')) >= 0) {
      const raw = buf.slice(0, i); buf = buf.slice(i + 2);
      let ev = 'message', data = '';
      raw.split('\n').forEach((line) => { if (line.startsWith('event:')) ev = line.slice(6).trim(); else if (line.startsWith('data:')) data += line.slice(5).trim(); });
      if (data) onEvent(ev, data);
    }
  }
}

/** Add one response's token use to a running total. */
function addUse(sum, u) {
  if (!u) return;
  sum.in += u.input_tokens || 0; sum.cacheWrite += u.cache_creation_input_tokens || 0; sum.cacheRead += u.cache_read_input_tokens || 0;
}

const MAX_ROUNDS = 5;       // requests to Claude in one turn, look-ups included
const MAX_LOOKS = 6;        // look-ups in one turn
const LOOK_BUDGET = 32000;  // no new look-ups after this long, so the reply fits the function's 60 seconds

/**
 * One streamed Claude reply. With o.look ({ tools, run, label }, see api/_look.js) Claude may stop to
 * look something up: the look-ups run here, their results go back, and it carries on, a few times at most.
 * o.onLook(label) is called before each one. Without o.look this is one plain request.
 * Returns { ok, text, model, use, looked } or { ok:false, message }.
 */
async function claudeRounds(m, o, turns, onDelta) {
  const key = secret('ANTHROPIC_API_KEY');
  if (!key) return { ok: false, message: 'ANTHROPIC_API_KEY is not set in the Vercel project.' };
  const messages = turns.slice(), look = o.look || null, started = Date.now();
  const use = { in: 0, cacheWrite: 0, cacheRead: 0, out: 0, requests: 0 }, looked = [];
  let text = '', asked = 0;
  for (let round = 1; round <= (look ? MAX_ROUNDS : 1); round++) {
    const payload = { model: m.model, max_tokens: look ? Math.max(o.maxTokens || 0, 4000) : o.maxTokens || 1200, stream: true, system: claudeSystem(o.system), messages };
    if (look) payload.tools = look.tools;
    let res;
    try {
      res = await timed('https://api.anthropic.com/v1/messages', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-api-key': key, 'anthropic-version': '2023-06-01' }, body: JSON.stringify(payload) },
        Math.max(8000, (o.timeoutMs || 55000) - (Date.now() - started)));
    } catch (e) { return { ok: false, message: 'Could not reach Claude. Try again.' }; }
    if (!res.ok) {
      const t = await res.text(); console.error('claude stream failed', res.status, m.model, t.slice(0, 300));
      // A refused request with look-ups in it is asked once more without them, so the conversation goes on.
      if (res.status === 400 && look && !text) return claudeRounds(m, Object.assign({}, o, { look: null, timeoutMs: (o.timeoutMs || 55000) - (Date.now() - started) }), turns, onDelta);
      return { ok: false, message: why(res.status, t, 'ANTHROPIC_API_KEY') };
    }
    // The answer is put back together block by block: thinking blocks must go back exactly as they came.
    const blocks = [];
    let failed = '', stop = '', out = 0, fresh = true;
    await readSse(res.body, (ev, data) => {
      let j = null; try { j = JSON.parse(data); } catch (e) { return; }
      if (j.type === 'message_start') addUse(use, j.message && j.message.usage);
      else if (j.type === 'content_block_start') blocks[j.index] = Object.assign({}, j.content_block, j.content_block && j.content_block.type === 'tool_use' ? { json: '' } : null);
      else if (j.type === 'content_block_delta' && j.delta) {
        const b = blocks[j.index] || (blocks[j.index] = { type: 'text', text: '' }), d = j.delta;
        if (d.type === 'text_delta' && d.text) {
          b.text = (b.text || '') + d.text;
          const piece = fresh && text && !/\s$/.test(text) ? ' ' + d.text : d.text; // a second round starts a new sentence
          fresh = false; text += piece; onDelta(piece);
        }
        else if (d.type === 'thinking_delta') b.thinking = (b.thinking || '') + (d.thinking || '');
        else if (d.type === 'signature_delta') b.signature = (b.signature || '') + (d.signature || '');
        else if (d.type === 'input_json_delta') b.json = (b.json || '') + (d.partial_json || '');
      }
      else if (j.type === 'message_delta') { stop = (j.delta && j.delta.stop_reason) || stop; out = (j.usage && j.usage.output_tokens) || out; }
      else if (j.type === 'error') failed = (j.error && j.error.type) || 'error';
    });
    use.out += out; use.requests++;
    if (failed && !text) return { ok: false, message: 'Claude stopped with an error (' + failed + '). Try again.' };
    const calls = blocks.filter((b) => b && b.type === 'tool_use');
    if (failed || !look || stop !== 'tool_use' || !calls.length) break;
    // Every call gets an answer, in one message, also when the limit is reached or its values can't be read.
    const results = await Promise.all(calls.map(async (b) => {
      let input = null; try { input = JSON.parse(b.json || '{}'); } catch (e) { /* answered below */ }
      b.input = input && typeof input === 'object' ? input : {};
      if (!input) return { type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'Those values could not be read. Ask again.' };
      if (asked >= MAX_LOOKS || round >= MAX_ROUNDS - 1 || Date.now() - started > LOOK_BUDGET) return { type: 'tool_result', tool_use_id: b.id, is_error: true, content: 'No more look-ups in this turn. Answer with what you have, and say what you could not check.' };
      asked++;
      const l = look.label(b.name, input); if (l.text) { looked.push(l); if (o.onLook) o.onLook(l); }
      const r = await look.run(o.me, b.name, input);
      if (r.card && o.onCard) o.onCard(r.card); // a proposal for MK to tap; nothing has changed
      return { type: 'tool_result', tool_use_id: b.id, is_error: !r.ok || undefined, content: r.text };
    }));
    messages.push({ role: 'assistant', content: blocks.filter(Boolean).map((b) => { const c = Object.assign({}, b); delete c.json; return c; }).filter((b) => b.type !== 'text' || b.text) });
    messages.push({ role: 'user', content: results });
  }
  console.log('claude use', JSON.stringify(use), 'look-ups', looked.length); // counts only, never words
  return text ? { ok: true, text: text.trim(), model: m.model, use, looked } : { ok: false, message: 'The model did not write anything. Try again.' };
}

/**
 * Stream one reply. onDelta(text) is called with each new piece as the model writes it.
 * Gemini steps past an overloaded model as gemini() does, but only before the first words.
 * Returns { ok, text, model } or { ok:false, message }.
 */
async function streamReply(m, o, onDelta) {
  const turns = [];
  (o.history || []).forEach((t) => {
    const role = t.role === 'assistant' ? 'assistant' : 'user';
    const content = String(t.content || '').slice(0, 6000);
    if (!content) return;
    if (turns.length && turns[turns.length - 1].role === role) turns[turns.length - 1].content += '\n' + content;
    else turns.push({ role, content });
  });
  while (turns.length && turns[0].role !== 'user') turns.shift();
  if (!turns.length) return { ok: false, message: 'Nothing to answer.' };
  let text = '';
  if (m.provider === 'claude') return claudeRounds(m, o, turns, onDelta);
  const key = secret('GEMINI_API_KEY');
  if (!key) return { ok: false, message: 'GEMINI_API_KEY is not set in the Vercel project.' };
  const payload = { contents: turns.map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: t.content }] })), generationConfig: { temperature: 0.4, maxOutputTokens: o.maxTokens || 1200 } };
  if (o.system) payload.systemInstruction = { parts: [{ text: flatSystem(o.system) }] };
  const order = [m.model].concat(models().filter((x) => x.provider === 'gemini' && x.model !== m.model).sort((x, y) => (x.id === 'gemini' ? -1 : y.id === 'gemini' ? 1 : 0)).map((x) => x.model));
  for (let i = 0; i < order.length; i++) {
    let res;
    try {
      res = await timed(`${GEMINI_ENDPOINT}/${encodeURIComponent(order[i])}:streamGenerateContent?alt=sse`, { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-goog-api-key': key }, body: JSON.stringify(payload) }, o.timeoutMs || 55000);
    } catch (e) { return { ok: false, message: 'Could not reach Gemini. Try again.' }; }
    if (!res.ok) {
      const t = await res.text(); console.error('gemini stream failed', res.status, order[i], t.slice(0, 300));
      if (res.status === 503 || res.status === 500) continue; // overloaded: next model
      return { ok: false, message: why(res.status, t, 'GEMINI_API_KEY') };
    }
    await readSse(res.body, (ev, data) => {
      let j = null; try { j = JSON.parse(data); } catch (e) { return; }
      const parts = j && j.candidates && j.candidates[0] && j.candidates[0].content && j.candidates[0].content.parts;
      const piece = Array.isArray(parts) ? parts.map((p) => p.text || '').join('') : '';
      if (piece) { text += piece; onDelta(piece); }
    });
    return text ? { ok: true, text: text.trim(), model: order[i] } : { ok: false, message: 'The model did not write anything. Try again.' };
  }
  return { ok: false, message: 'Gemini is overloaded right now on every model that was tried. Wait a minute and send it again.' };
}

/** The first JSON object in a model's answer, or null. */
function parseJson(text) {
  try { const m = /\{[\s\S]*\}/.exec(String(text || '')); return m ? JSON.parse(m[0]) : null; } catch (e) { return null; }
}

const WHO = {
  pa: { name: 'Pia', title: 'personal assistant', scope: 'his day plan and daily check-ins, habits and Top 4, notes, personal money, personal appointments and people' },
  ea: { name: 'Sloane', title: 'Operations Director', scope: 'running his digital team (the morning brief, the daily syncs, the evening wrap, dispatching work to the bots, their checklists and the Friday scorecard), his tasks and projects, the 90-day plan with its quests and the weekly review, clients, calls, meetings, mail triage and reports' }
};

/** A recruited bot's own name, title and remit, as sent by the browser from its profile. */
function personaOf(p) {
  const s = (v, n, d) => String((p && p[v]) || d).replace(/[\r\n]+/g, ' ').slice(0, n);
  const playbook = String((p && p.playbook) || '').slice(0, 6000);
  return { name: s('name', 40, 'The assistant'), title: s('title', 60, 'assistant'), scope: s('scope', 600, 'the work described in its profile'), playbook };
}

module.exports = { SUPABASE_URL, SUPABASE_KEY, secret, send, member, body, models, pickModel, claudeFor, checkKeys, streamReply, readSse, flatSystem, gemini, claude, ask, parseJson, WHO, personaOf };
