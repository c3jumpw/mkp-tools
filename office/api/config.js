/**
 * config.js — GET /api/config
 * PURPOSE  Tells the signed-in app what is switched on: which models can be
 *          picked, and whether voice (Gemini) and ClickUp are connected.
 *          It never returns a key, only whether one is set.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 *   v2  2026-12-11  ClickUp counts as connected through MKC Core too (OFFICE_CORE_KEY).
 */
const { send, member, models, secret } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { message: 'Use GET.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  const all = models();
  const def = all.find((m) => m.id === 'gemini' && m.available) || all.find((m) => m.available) || null;
  return send(res, 200, {
    models: all.map((m) => ({ id: m.id, label: m.label, available: m.available })),
    defaultModel: def ? def.id : null,
    voice: Boolean(secret('GEMINI_API_KEY')),
    claude: Boolean(secret('ANTHROPIC_API_KEY')),
    clickup: Boolean(secret('CLICKUP_TOKEN')) || secret('OFFICE_CORE_KEY').length >= 32
  });
};
