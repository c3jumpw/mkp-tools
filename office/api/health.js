/**
 * health.js — GET /api/health
 * PURPOSE  Says whether each provider accepts the key it was given, so a
 *          wrong key shows up when the office opens rather than at the
 *          first spoken message. Never returns a key or any part of one.
 * DATA FLOW
 *   Signed-in member -> one free read-only call to Gemini, Anthropic and
 *   ClickUp -> { gemini, claude, clickup }, each 'ok', 'missing',
 *   'rejected' or 'unknown'.
 * VERSION HISTORY
 *   v1  2026-12-10  Initial version.
 */
const { send, member, checkKeys } = require('./_lib');

module.exports = async (req, res) => {
  if (req.method !== 'GET') return send(res, 405, { message: 'Use GET.' });
  const me = await member(req);
  if (!me) return send(res, 401, { message: 'Sign in to use the office.' });
  return send(res, 200, await checkKeys());
};
