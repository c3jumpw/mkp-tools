/**
 * harness.mjs — runs the real relay (worker.js + study.js) in Node against the fakes.
 *
 * PURPOSE
 *   Replaces globalThis.fetch with a router: the fake Supabase URL goes to fake-supabase,
 *   Gemini goes to fake-gemini, anything else fails loudly. Used by the unit tests and by
 *   mock-relay.mjs (the local relay the app's browser tests talk to).
 *
 * VERSION HISTORY
 *   v1  2026-12-07  First version.
 */
import worker from "../worker.js";
import { createFakeSupabase } from "./fake-supabase.mjs";
import { createFakeGemini } from "./fake-gemini.mjs";

export const APP_KEY = "app-key-test";

/**
 * Builds a relay with fake services. Returns { call, env, supa, gem }.
 * @param {object} [envOverrides] Extra or replacement Worker variables.
 * @param {{badEvery?: number}} [geminiOpts]
 * @param {{now?: () => number}} [supaOpts] A clock for row timestamps.
 */
export function createRelay(envOverrides, geminiOpts, supaOpts) {
  const supa = createFakeSupabase(supaOpts);
  const gem = createFakeGemini(geminiOpts);
  const env = Object.assign({
    OWNER: "c1jumpw", REPO: "mkp-tools", BRANCH: "main", ALLOWED_PREFIXES: "pdl/media",
    APP_KEY, UPLOAD_APP_KEY: "upload-key-test", GITHUB_TOKEN: "gh-token-test",
    SUPABASE_URL: supa.url, SUPABASE_SERVICE_KEY: "service-key-test", GEMINI_API_KEY: "gemini-key-test",
    STUDY_DAILY_LIMIT: "150", STUDY_STARTER_DAILY_LIMIT: "800", STUDY_EXPLAIN_DAILY_LIMIT: "200"
  }, envOverrides || {});

  const realFetch = globalThis.__realFetch || globalThis.fetch;
  globalThis.__realFetch = realFetch;
  globalThis.fetch = async (input, init) => {
    const req = input instanceof Request ? input : new Request(input, init);
    if (req.url.startsWith(supa.url)) return supa.handle(req);
    if (req.url.startsWith("https://generativelanguage.googleapis.com/")) return gem.handle(req);
    throw new Error(`Unexpected outbound fetch in test: ${req.method} ${req.url}`);
  };

  /**
   * Calls the relay like the app does.
   * @param {string} path e.g. "/study/courses"
   * @param {{method?: string, body?: any, key?: string|null, headers?: object}} [opts]
   * @returns {Promise<{status: number, body: any}>}
   */
  async function call(path, opts) {
    opts = opts || {};
    const headers = Object.assign({}, opts.headers || {});
    if (opts.key !== null) headers["X-App-Key"] = opts.key || APP_KEY;
    let body;
    if (opts.body !== undefined) { headers["Content-Type"] = "application/json"; body = typeof opts.body === "string" ? opts.body : JSON.stringify(opts.body); }
    const res = await worker.fetch(new Request(`https://pdl-relay.test${path}`, { method: opts.method || "GET", headers, body }), env);
    const text = await res.text();
    let parsed = text;
    try { parsed = JSON.parse(text); } catch (e) { /* keep text */ }
    return { status: res.status, body: parsed, headers: res.headers };
  }

  return { call, env, supa, gem };
}
