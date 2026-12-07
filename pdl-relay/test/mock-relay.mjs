/**
 * mock-relay.mjs — serves the real relay over HTTP with fake Supabase and Gemini behind it.
 *
 * PURPOSE
 *   Lets My PD run in a browser without touching live services: the app's Study Buddy tests
 *   (pdl/guide-src/study_test.py) and the guide's screenshots point CONFIG.WORKER_URL here.
 *
 * USAGE
 *   node pdl-relay/test/mock-relay.mjs [port] [--sample] [--demo] [--now=ISO-time]
 *     --sample  imports the invented sample course (test/fixtures/sample-course.json)
 *     --demo    also fills a question bank and a few weeks of attempts (for screenshots)
 *   The app key is "app-key-test". GitHub routes are not served (library calls fail).
 *
 * VERSION HISTORY
 *   v1  2026-12-07  First version.
 */
import http from "node:http";
import { readFileSync } from "node:fs";
import worker from "../worker.js";
import { createRelay } from "./harness.mjs";

const port = Number(process.argv.find(a => /^\d+$/.test(a)) || 8787);
// --now=2026-12-07T13:00:00-05:00 pins the clock (it then runs on from there), so seeded
// history and new answers line up with a browser whose clock is fixed to the same moment.
const nowArg = (process.argv.find(a => a.startsWith("--now=")) || "").slice(6);
const startedAt = Date.now();
const clockNow = nowArg ? () => Date.parse(nowArg) + (Date.now() - startedAt) : () => Date.now();
const relay = createRelay({}, {}, { now: clockNow });

/**
 * Serves one Node request through the Worker.
 * @param {http.IncomingMessage} req
 * @param {http.ServerResponse} res
 */
async function serve(req, res) {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = chunks.length ? Buffer.concat(chunks) : undefined;
  const headers = new Headers();
  Object.entries(req.headers).forEach(([k, v]) => { if (typeof v === "string") headers.set(k, v); });
  const request = new Request(`http://localhost:${port}${req.url}`, {
    method: req.method, headers, body: req.method === "GET" || req.method === "HEAD" ? undefined : body
  });
  let out;
  try {
    out = await worker.fetch(request, relay.env);
  } catch (e) {
    out = new Response(JSON.stringify({ message: e.message }), { status: 500, headers: { "Access-Control-Allow-Origin": "*" } });
  }
  const outHeaders = {};
  out.headers.forEach((v, k) => { outHeaders[k] = v; });
  res.writeHead(out.status, outHeaders);
  res.end(Buffer.from(await out.arrayBuffer()));
}

if (process.argv.includes("--sample") || process.argv.includes("--demo")) {
  const sample = JSON.parse(readFileSync(new URL("./fixtures/sample-course.json", import.meta.url), "utf8"));
  const r = await relay.call("/study/courses", { method: "POST", body: sample });
  if (r.status !== 200) throw new Error(`sample import failed: ${JSON.stringify(r.body)}`);
  if (process.argv.includes("--demo")) {
    const { seedDemo } = await import("./seed-demo.mjs");
    await seedDemo(relay, sample, clockNow());
  }
}

http.createServer((req, res) => { serve(req, res).catch(e => { res.writeHead(500); res.end(String(e)); }); })
  .listen(port, () => console.log(`mock relay on http://localhost:${port}`));
