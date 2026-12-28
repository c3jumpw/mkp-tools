// A stand-in for Supabase with invented people. For the pictures branch only.
import http from "node:http";
import { randomUUID, webcrypto } from "node:crypto";
export const USER = { id: "00000000-0000-4000-8000-000000000001", aud: "authenticated", role: "authenticated", email: "sample@example.com", created_at: "2026-01-01T00:00:00Z", app_metadata: {}, user_metadata: {} };
const now = new Date().toISOString();
const person = (full_name, more = {}) => ({ id: randomUUID(), user_id: USER.id, full_name, nickname: null, phones: [], phone: null, phone2: null, phone2_label: null, source: "import", reviewed_at: now, review_ok: [], not_in_latest_list: false, instagram_handle: null, tiktok_handle: null, email: null, notes: "", status: "active", visible: true, created_at: now, updated_at: now, ...more });
const eastern = new Date(new Date().toLocaleString("en-US", { timeZone: "America/New_York" }));
const md = (n) => { const d = new Date(eastern.getFullYear(), eastern.getMonth(), eastern.getDate() + n); return { month: d.getMonth() + 1, day: d.getDate() }; };
const c = { jordan: person("Jordan Ellis", { phone: "(555) 201-4410" }), ana1: person("Ana Reyes", { phone: "(555) 228-9051" }), ana2: person("Ana Reyes", { phone: "(555) 640-1177" }), dan: person("Dan Smith", { phone: "(555) 781-5521" }), leo: person("Leo Park", { phone: "(555) 517-6623" }), priya: person("Priya Raman", { phone: "(555) 448-2290" }) };
const occ = (o) => ({ id: randomUUID(), user_id: USER.id, contact_id: null, kind: "birthday", label: "", year: null, source: "manual", feed_id: null, external_uid: null, dismissed: false, last_wished_year: null, ...o });
export const db = {
  pingpath_contacts: [...Object.values(c), ...Array.from({ length: 2130 }, (_, i) => person(`Sample${i} Person${i % 97}`))],
  pingpath_occasions: [
    occ({ contact_id: c.jordan.id, ...md(2), year: 1994 }), occ({ contact_id: c.priya.id, ...md(2) }),
    occ({ contact_id: c.leo.id, month: 3, day: 4 }), occ({ label: "Maya Rodriguez", month: 1, day: 9, source: "calendar", feed_id: "f1", external_uid: "u1" }),
  ],
  pingpath_calendar_feeds: [{ id: "f1", user_id: USER.id, name: "Birthdays", url: "https://calendar.google.com/calendar/ical/sample%40group.calendar.google.com/private-x/basic.ics", last_synced_at: now, last_error: null, last_result: { found: 1, linked: 0, unlinked: 1, removed: 0 }, created_at: now }],
  pingpath_push_subs: [], pingpath_push_log: [], pingpath_roles: [], pingpath_icloud_links: [], pingpath_contact_tags: [],
  pingpath_user_prefs: [{ user_id: USER.id, seen_version: "9.9.9" }], pingpath_tags: [], pingpath_events: [], pingpath_event_contacts: [], pingpath_activity_log: [],
};
const val = (s) => (s === "null" ? null : s);
function match(row, params) {
  for (const [k, raw] of params) {
    if (["select", "order", "limit", "offset", "columns", "on_conflict"].includes(k)) continue;
    let [op, ...rest] = raw.split("."); let v = rest.join("."); let neg = false;
    if (op === "not") { neg = true; [op, ...rest] = rest; v = rest.join("."); }
    const x = row[k];
    const ok = op === "eq" ? String(x) === v : op === "is" ? x === val(v) : op === "in" ? v.slice(1, -1).split(",").map((s) => s.replace(/^"|"$/g, "")).includes(String(x)) : op === "like" ? String(x).startsWith(v.replace(/[%*]$/, "")) : op === "gte" ? String(x) >= v : true;
    if (ok === neg) return false;
  }
  return true;
}
const key = await webcrypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, ["sign"]);
const pub = Buffer.from(await webcrypto.subtle.exportKey("raw", key.publicKey)).toString("base64url");
export let failNext = { n: 0 };
export const start = (port) => http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x"); let body = ""; for await (const ch of req) body += ch;
  const cors = { "Access-Control-Allow-Origin": req.headers.origin || "*", "Access-Control-Allow-Headers": "*, authorization, apikey, content-type, x-client-info, prefer, accept-profile, content-profile", "Access-Control-Allow-Methods": "*, PATCH, DELETE" };
  const send = (o, s = 200) => { res.writeHead(s, { ...cors, "Content-Type": "application/json" }); res.end(o === undefined ? "" : JSON.stringify(o)); };
  if (req.method === "OPTIONS") return send({});
  if (url.pathname === "/__db") return send(Object.fromEntries(Object.entries(db).map(([k, v]) => [k, k === "pingpath_contacts" ? v.filter((x) => !x.full_name.startsWith("Sample")) : v])));
  if (url.pathname === "/__fail") { failNext.n = 1; return send({}); }
  if (url.pathname.startsWith("/auth/v1/user")) return /Bearer .+\./.test(req.headers.authorization || "") ? send(USER) : send({ msg: "no" }, 401);
  if (url.pathname === "/functions/v1/pingpath-push") { const op = JSON.parse(body || "{}").op; return op === "key" ? send({ key: pub }) : send({ ok: true }); }
  const m = url.pathname.match(/^\/rest\/v1\/(\w+)$/); if (!m || !db[m[1]]) { console.log("unhandled", req.method, req.url); return send({ message: "unhandled" }, 404); }
  const table = db[m[1]], params = [...url.searchParams], one = (req.headers.accept || "").includes("pgrst.object");
  if (req.method === "GET") {
    let rows = table.filter((r) => match(r, params));
    if (url.searchParams.get("order")?.startsWith("id")) rows = [...rows].sort((a, b) => a.id.localeCompare(b.id));
    const off = Number(url.searchParams.get("offset") || 0), lim = Number(url.searchParams.get("limit") || 1000); rows = rows.slice(off, off + Math.min(lim, 1000));
    if ((url.searchParams.get("select") || "").includes("contact:")) rows = rows.map((r) => ({ ...r, contact: db.pingpath_contacts.find((x) => x.id === r.contact_id) || null }));
    return one ? (rows[0] ? send(rows[0]) : send({ code: "PGRST116", message: "0 rows" }, 406)) : send(rows);
  }
  if (req.method === "POST") {
    if (m[1] === "pingpath_occasions" && failNext.n-- > 0) return send({ message: "made to fail" }, 500); if (failNext.n < 0) failNext.n = 0;
    for (const r of [JSON.parse(body)].flat()) table.push(m[1] === "pingpath_contacts" ? { ...person(""), ...r } : m[1] === "pingpath_occasions" ? { ...occ({}), ...r } : { id: randomUUID(), user_id: USER.id, ...r });
    return send(undefined, 201);
  }
  if (req.method === "PATCH") { table.filter((r) => match(r, params)).forEach((r) => Object.assign(r, JSON.parse(body))); return send(undefined, 204); }
  if (req.method === "DELETE") { db[m[1]] = table.filter((r) => !match(r, params)); res.writeHead(204, cors); return res.end(); }
}).listen(port);
if (process.argv[1].endsWith("mock.mjs")) start(54321);
