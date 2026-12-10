/**
 * turn.js — POST /api/turn
 * PURPOSE  One turn of a conversation with Pia or Sloane. The person either
 *          typed (text) or spoke (audio: a short WAV recording, base64).
 *          Returns what they said (transcript) and the assistant's reply.
 * DATA FLOW
 *   Browser sends: assistant ('pa'|'ea'), model id, history (earlier turns),
 *   text OR audio {mime,data}, and context (the office data the browser
 *   already holds: items, memory of past conversations, a pinned item).
 *   Spoken turns are transcribed by Gemini. On a Gemini model the same call
 *   also writes the reply; on a Claude model the transcript is handed on.
 *   Nothing is stored here: the browser saves the turn to Supabase.
 * ASSUMPTIONS
 *   - The assistant never changes anything in this route. Changes are
 *     proposed in the recap and applied only when the person approves.
 *   - Audio is capped so the request stays under Vercel's body limit.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version. Recruited bots answer through the persona the browser sends.
 *   v2  2026-12-10  Mission Control: a private turn is answered by Claude only, and the
 *                   plan data is dropped from any turn that is not private.
 *   v3  2026-12-10  Reports the Gemini model that really answered when an overloaded one was skipped.
 *   v4  2026-12-10  A bot with a playbook answers by it.
 */
const { send, member, body, pickModel, claudeFor, models, gemini, ask, parseJson, WHO, personaOf } = require('./_lib');

const MAX_AUDIO_B64 = 4 * 1024 * 1024;

/** The standing instructions for an assistant, with the office data attached. */
function systemFor(w, context, persona) {
  const who = WHO[w] || personaOf(persona);
  const focus = context && context.focus;
  let s = `You are ${who.name}, MK's ${who.title} in his office app. You look after ${who.scope}. ` +
    'Reply in plain text with no markdown, in at most 5 short sentences, in a natural spoken voice: your reply may be read aloud. ' +
    'Use ONLY the office data below and this conversation. If the data does not cover something, say what is missing. ' +
    'Never invent facts. You cannot change anything during the conversation: when MK asks for a change (mark something done, move a date, add a note, create a task), ' +
    'say you will put it in the recap for his approval, and never say it is done. Never claim to have sent, paid, booked or signed anything.';
  if (who.playbook) s += '\n\nHOW YOU WORK (your playbook; follow it):\n' + who.playbook;
  if (focus) {
    s += `\n\nMK is talking about ONE specific item: ${JSON.stringify(focus).slice(0, 5000)}. ` +
      'If he asks what it is or where it stands, explain in plain words: what it is, where it lives, its status and dates, what its description says, and one suggested next step, then ask what he wants to do with it.';
  }
  const rest = Object.assign({}, context || {});
  const mc = rest.missionControl;
  delete rest.missionControl;
  s += `\n\nOFFICE DATA:\n${JSON.stringify(rest).slice(0, 24000)}`;
  if (mc) {
    s += '\n\nMISSION CONTROL (private): this is MK\'s 90-day plan app: his habits, Top 4 for the day, quests, coach log' + (mc.money ? ' and money' : '') + '. ' +
      'For a check-in, start from what is still open today, take one or two things at a time, ask what got in the way, and agree the next action. ' +
      'For a weekly review, look at held days, the streak, Top 4 finished and quests moved, then agree next week\'s focus. ' +
      'You cannot tick a habit or edit the plan from here: he does that in Mission Control. A note worth keeping goes in the recap, where he can save it to the coach log.' +
      `\n${JSON.stringify(mc).slice(0, 18000)}`;
  }
  return s;
}

/** The menu id of the model that really answered (Gemini may have stepped to another model under load). */
function answeredBy(m, r) {
  const hit = r && r.model ? models().find((x) => x.model === r.model) : null;
  return hit ? hit.id : m.id;
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') return send(res, 405, { message: 'Use POST.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const b = body(req);
  const w = /^[a-z0-9_]{2,24}$/.test(String(b.assistant || '')) ? String(b.assistant) : 'ea';
  const ctx = b.context && typeof b.context === 'object' ? b.context : {};
  // A private turn carries Mission Control (or follows one that did). Claude answers it, or nobody does.
  const isPrivate = Boolean(b.private);
  const m = isPrivate ? claudeFor(String(b.model || '')) : pickModel(String(b.model || ''));
  if (!m && isPrivate) return send(res, 409, { message: 'This conversation includes Mission Control, which is shared only with Claude. Add ANTHROPIC_API_KEY to the Vercel project and redeploy.' });
  if (!m) return send(res, 503, { message: 'No model is set up yet. Add GEMINI_API_KEY to the Vercel project, then redeploy.' });
  if (!isPrivate || m.provider !== 'claude') delete ctx.missionControl;
  const history = Array.isArray(b.history) ? b.history.slice(-16) : [];
  const system = systemFor(w, ctx, b.persona);
  const audio = b.audio && typeof b.audio.data === 'string' ? b.audio : null;
  let said = String(b.text || '').trim().slice(0, 4000);

  if (audio) {
    if (audio.data.length > MAX_AUDIO_B64) return send(res, 413, { message: 'That recording is too long. Keep it under about a minute.' });
    const mime = /^audio\/[a-z0-9.+-]+$/i.test(String(audio.mime || '')) ? audio.mime : 'audio/wav';
    const listen = models().find((x) => x.id === 'gemini' && x.available);
    if (!listen) return send(res, 503, { message: 'Voice needs GEMINI_API_KEY in the Vercel project.' });
    if (m.provider === 'gemini') {
      // One call: hear the recording and answer it.
      const contents = history.filter((t) => t && t.content).map((t) => ({ role: t.role === 'assistant' ? 'model' : 'user', parts: [{ text: String(t.content).slice(0, 6000) }] }));
      while (contents.length && contents[0].role !== 'user') contents.shift();
      contents.push({ role: 'user', parts: [
        { inlineData: { mimeType: mime, data: audio.data } },
        { text: 'The audio is what MK just said to you. Return ONLY a JSON object: {"transcript": his exact words, "reply": your reply to him}. If the audio is silent or unintelligible, use an empty transcript and ask him to say it again.' }
      ] });
      const r = await gemini(m.model, { system, contents, json: true, maxTokens: 2048 });
      if (!r.ok) return send(res, 502, { message: r.message });
      const j = parseJson(r.text);
      if (!j || typeof j.reply !== 'string') return send(res, 502, { message: 'The reply came back in a form the app could not read. Try again.' });
      return send(res, 200, { transcript: String(j.transcript || '').slice(0, 4000), reply: j.reply.slice(0, 4000), model: answeredBy(m, r) });
    }
    // Claude cannot hear audio: Gemini writes down what was said first.
    const t = await gemini(listen.model, { contents: [{ role: 'user', parts: [
      { inlineData: { mimeType: mime, data: audio.data } },
      { text: 'Write down exactly what is said in this recording. Reply with the words only. If nothing intelligible is said, reply with nothing.' }
    ] }], maxTokens: 1024 });
    if (!t.ok) return send(res, 502, { message: t.message });
    said = t.text.trim().slice(0, 4000);
    if (!said) return send(res, 200, { transcript: '', reply: "I couldn't make that out. Could you say it again?", model: m.id });
  }

  if (!said) return send(res, 400, { message: 'Say or write something first.' });
  const r = await ask(m, { system, history: history.concat([{ role: 'user', content: said }]), maxTokens: 1500 });
  if (!r.ok) return send(res, 502, { message: r.message });
  return send(res, 200, { transcript: said, reply: r.text.slice(0, 4000), model: answeredBy(m, r) });
};
