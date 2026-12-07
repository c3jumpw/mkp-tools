/**
 * fake-supabase.mjs — an in-memory stand-in for the parts of Supabase's REST API (PostgREST)
 * that study.js uses, so the relay can be tested without a database.
 *
 * PURPOSE
 *   Unit tests (study.test.mjs) and the app's offline tests (pdl/guide-src/study_test.py via
 *   mock-relay.mjs) run the real Worker code against this fake.
 *
 * WHAT IT SUPPORTS
 *   Tables pdl_study_* (with the same defaults, unique keys and check constraints as the
 *   migrations), the two views (answer facts, question stats) and rpc/pdl_study_bump_usage.
 *   Query: select (with alias:col->>key), eq/neq/gt/gte/lt/lte/in/not.in filters, order,
 *   limit, offset. Writes: POST (insert, upsert with on_conflict + resolution=merge-duplicates
 *   or ignore-duplicates), PATCH, DELETE, Prefer return=representation|minimal.
 *
 * ASSUMPTIONS
 *   Only what study.js sends. Unknown tables or syntax answer 400 so a new query shape in
 *   study.js fails loudly here instead of silently passing.
 *
 * VERSION HISTORY
 *   v1  2026-12-07  First version; opts.now pins the clock for row timestamps.
 */

const TYPES = ["single", "multi", "truefalse", "scenario", "fill", "matching", "ordering"];

/** Table definitions: defaults, required columns, unique keys and simple checks. */
const TABLES = {
  pdl_study_courses: {
    unique: [["id"]],
    required: ["id", "title", "sections"],
    defaults: () => ({ schema: "mypd.course/v1", target_pct: 85, exam_date: null, imported_at: now(), updated_at: now() }),
    check: r => /^[a-z0-9][a-z0-9-]{1,80}$/.test(r.id) && r.target_pct >= 50 && r.target_pct <= 100
  },
  pdl_study_lectures: {
    unique: [["course_id", "number"]],
    required: ["course_id", "number", "section", "title"],
    defaults: () => ({ kind: "lecture", transcript_status: "ok" }),
    check: r => ["ok", "missing"].includes(r.transcript_status)
  },
  pdl_study_questions: {
    unique: [["id"], ["course_id", "stem_hash"]],
    required: ["course_id", "section", "lecture", "type", "difficulty", "body", "stem_hash"],
    defaults: () => ({ id: crypto.randomUUID(), status: "active", origin: "generated", parent_id: null, created_at: now() }),
    check: r => TYPES.includes(r.type) && ["easy", "medium", "hard"].includes(r.difficulty) &&
      ["active", "flagged", "retired"].includes(r.status) && ["generated", "regenerated", "edited", "starter"].includes(r.origin)
  },
  pdl_study_quizzes: {
    unique: [["id"]],
    required: ["course_id", "config", "question_ids", "seed"],
    defaults: () => ({ id: crypto.randomUUID(), origin: "builder", title: null, created_at: now() })
  },
  pdl_study_attempts: {
    unique: [["id"]],
    required: ["quiz_id", "course_id", "mode"],
    defaults: () => ({ id: crypto.randomUUID(), started_at: now(), finished_at: null, duration_sec: null, correct: null, total: null, score_pct: null, breakdown: null }),
    check: r => ["practice", "exam", "flashcards"].includes(r.mode)
  },
  pdl_study_answers: {
    unique: [["id"], ["attempt_id", "question_id"]],
    required: ["attempt_id", "question_id", "position", "is_correct"],
    defaults: () => ({ id: crypto.randomUUID(), flagged: false, answered_at: now() }),
    check: r => r.confidence == null || ["sure", "unsure", "guess"].includes(r.confidence)
  },
  pdl_study_usage: {
    unique: [["day", "kind"]],
    required: ["day", "kind"],
    defaults: () => ({ n: 0 })
  }
};

let clock = 0;
let baseNow = () => Date.now();
/** A strictly increasing ISO timestamp (at least 1 s apart), so ordering in tests is deterministic. */
function now() {
  clock = Math.max(clock + 1000, baseNow());
  return new Date(clock).toISOString();
}

/**
 * Creates a fake Supabase. `handle(request)` answers like PostgREST; `db` exposes the rows.
 * @param {{url?: string}} [opts]
 */
export function createFakeSupabase(opts) {
  const url = (opts && opts.url) || "https://fake-supabase.test";
  // opts.now: a clock for row timestamps (the mock relay pins it for repeatable screenshots).
  if (opts && typeof opts.now === "function") baseNow = opts.now;
  const db = {};
  Object.keys(TABLES).forEach(t => { db[t] = []; });
  const calls = [];

  /** Builds the computed views from the base tables. */
  function view(name) {
    if (name === "pdl_study_answer_facts") {
      const qs = new Map(db.pdl_study_questions.map(q => [q.id, q]));
      const at = new Map(db.pdl_study_attempts.map(a => [a.id, a]));
      return db.pdl_study_answers.filter(a => qs.has(a.question_id) && at.has(a.attempt_id)).map(a => {
        const q = qs.get(a.question_id);
        return {
          id: a.id, attempt_id: a.attempt_id, question_id: a.question_id, is_correct: a.is_correct, partial: a.partial ?? null,
          time_sec: a.time_sec ?? null, confidence: a.confidence ?? null, answered_at: a.answered_at,
          course_id: q.course_id, section: q.section, lecture: q.lecture, objective: q.objective ?? null, domain: q.domain ?? null,
          type: q.type, mode: at.get(a.attempt_id).mode
        };
      });
    }
    if (name === "pdl_study_question_stats") {
      return db.pdl_study_questions.map(q => {
        const as = db.pdl_study_answers.filter(a => a.question_id === q.id);
        const max = list => list.length ? list.reduce((m, a) => a.answered_at > m ? a.answered_at : m, "") : null;
        return {
          question_id: q.id, course_id: q.course_id, lecture: q.lecture,
          times_answered: as.length, times_correct: as.filter(a => a.is_correct).length,
          last_seen: max(as), last_missed: max(as.filter(a => !a.is_correct))
        };
      });
    }
    return null;
  }

  /** Parses one PostgREST filter value ("eq.x", "in.(a,b)", "not.in.(..)") into a predicate. */
  function predicate(col, raw) {
    let neg = false;
    let v = raw;
    if (v.startsWith("not.")) { neg = true; v = v.slice(4); }
    const dot = v.indexOf(".");
    const op = v.slice(0, dot);
    const arg = v.slice(dot + 1);
    let fn;
    const num = x => (typeof x === "number" ? x : Number(x));
    if (op === "eq") fn = r => String(r[col]) === arg;
    else if (op === "neq") fn = r => String(r[col]) !== arg;
    else if (op === "gt") fn = r => (typeof r[col] === "number" ? r[col] > num(arg) : String(r[col]) > arg);
    else if (op === "gte") fn = r => (typeof r[col] === "number" ? r[col] >= num(arg) : String(r[col]) >= arg);
    else if (op === "lt") fn = r => (typeof r[col] === "number" ? r[col] < num(arg) : String(r[col]) < arg);
    else if (op === "lte") fn = r => (typeof r[col] === "number" ? r[col] <= num(arg) : String(r[col]) <= arg);
    else if (op === "in") {
      if (!/^\(.*\)$/.test(arg)) throw new Error(`bad in() list for ${col}`);
      const set = new Set(arg.slice(1, -1).split(",").map(s => decodeURIComponent(s)));
      fn = r => set.has(String(r[col]));
    } else throw new Error(`unsupported operator ${op}`);
    return neg ? r => !fn(r) : fn;
  }

  /** Splits a query string into filters and options. */
  function parseQuery(search) {
    const params = new URLSearchParams(search);
    const out = { filters: [], select: "*", order: null, limit: null, offset: 0, onConflict: null };
    for (const [k, v] of params) {
      if (k === "select") out.select = v;
      else if (k === "order") out.order = v;
      else if (k === "limit") out.limit = Number(v);
      else if (k === "offset") out.offset = Number(v);
      else if (k === "on_conflict") out.onConflict = v.split(",");
      else out.filters.push(predicate(k, v));
    }
    return out;
  }

  /** Applies select (with alias:col->>key) to a row. */
  function project(row, select) {
    if (select === "*") return JSON.parse(JSON.stringify(row));
    const out = {};
    select.split(",").forEach(part => {
      let alias = null;
      let expr = part;
      if (part.includes(":")) [alias, expr] = part.split(":");
      if (expr.includes("->>")) {
        const [col, key] = expr.split("->>");
        const v = row[col] && row[col][key];
        out[alias || key] = v === undefined || v === null ? null : String(v);
      } else {
        if (!(expr in row) && !(expr in {})) { /* missing columns come back null */ }
        out[alias || expr] = row[expr] === undefined ? null : JSON.parse(JSON.stringify(row[expr]));
      }
    });
    return out;
  }

  /** Sorts rows by a PostgREST order string. */
  function sortRows(rows, order) {
    if (!order) return rows;
    const keys = order.split(",").map(s => { const [c, d] = s.split("."); return { c, desc: d === "desc" }; });
    return rows.slice().sort((a, b) => {
      for (const k of keys) {
        const x = a[k.c], y = b[k.c];
        if (x === y) continue;
        const cmp = x === null || x === undefined ? -1 : y === null || y === undefined ? 1 : x < y ? -1 : 1;
        return k.desc ? -cmp : cmp;
      }
      return 0;
    });
  }

  /** Throws a 409-like error when a row breaks a unique key. */
  function checkUnique(table, row, ignore) {
    for (const cols of TABLES[table].unique) {
      const clash = db[table].find(r => r !== ignore && cols.every(c => String(r[c]) === String(row[c])));
      if (clash) { const e = new Error(`duplicate key value violates unique constraint (${cols.join(",")})`); e.status = 409; e.code = "23505"; throw e; }
    }
  }

  /** Throws a 400-like error when a row misses required columns or fails a check. */
  function checkRow(table, row) {
    const def = TABLES[table];
    for (const c of def.required) if (row[c] === undefined || row[c] === null) { const e = new Error(`null value in column "${c}"`); e.status = 400; throw e; }
    if (def.check && !def.check(row)) { const e = new Error(`new row for relation "${table}" violates check constraint`); e.status = 400; throw e; }
  }

  /** Answers one REST request like PostgREST would. */
  async function handle(request) {
    const u = new URL(request.url);
    const path = u.pathname.replace(/^\/rest\/v1\//, "");
    const method = request.method;
    const prefer = request.headers.get("Prefer") || "";
    const bodyText = method === "GET" || method === "DELETE" ? "" : await request.text();
    calls.push({ method, path, search: u.search });
    const reply = (obj, status) => new Response(obj === undefined ? null : JSON.stringify(obj), { status: status || 200, headers: { "Content-Type": "application/json" } });
    if (request.headers.get("apikey") !== "service-key-test") return reply({ message: "Invalid API key" }, 401);
    try {
      if (path === "rpc/pdl_study_bump_usage" && method === "POST") {
        const { p_kind, p_n, p_limit } = JSON.parse(bodyText);
        const day = new Date(baseNow()).toISOString().slice(0, 10);
        let row = db.pdl_study_usage.find(r => r.day === day && r.kind === p_kind);
        const cur = row ? row.n : 0;
        if (cur + p_n > p_limit) return reply(null);
        if (!row) { row = { day, kind: p_kind, n: 0 }; db.pdl_study_usage.push(row); }
        row.n = cur + p_n;
        return reply(row.n);
      }
      const table = path;
      const q = parseQuery(u.search);
      const isView = !TABLES[table];
      const source = isView ? view(table) : db[table];
      if (!source) return reply({ message: `relation "${table}" does not exist` }, 404);

      if (method === "GET") {
        let rows = source.filter(r => q.filters.every(f => f(r)));
        rows = sortRows(rows, q.order);
        if (q.offset) rows = rows.slice(q.offset);
        if (q.limit !== null) rows = rows.slice(0, q.limit);
        return reply(rows.map(r => project(r, q.select)));
      }
      if (isView) return reply({ message: "cannot write to a view" }, 400);
      const wantRows = prefer.includes("return=representation");

      if (method === "POST") {
        const input = JSON.parse(bodyText);
        const list = Array.isArray(input) ? input : [input];
        const merge = prefer.includes("resolution=merge-duplicates");
        const ignore = prefer.includes("resolution=ignore-duplicates");
        const out = [];
        for (const item of list) {
          const conflictCols = q.onConflict || (merge || ignore ? TABLES[table].unique[0] : null);
          const existing = conflictCols && db[table].find(r => conflictCols.every(c => String(r[c]) === String(item[c])));
          if (existing && ignore) continue;
          if (existing && merge) {
            const next = Object.assign({}, existing, JSON.parse(JSON.stringify(item)));
            checkRow(table, next);
            checkUnique(table, next, existing);
            Object.assign(existing, next);
            out.push(existing);
            continue;
          }
          const row = Object.assign(TABLES[table].defaults(), JSON.parse(JSON.stringify(item)));
          checkRow(table, row);
          checkUnique(table, row, null);
          db[table].push(row);
          out.push(row);
        }
        return wantRows ? reply(out.map(r => project(r, q.select)), 201) : reply(undefined, 201);
      }
      if (method === "PATCH") {
        const patch = JSON.parse(bodyText);
        const rows = db[table].filter(r => q.filters.every(f => f(r)));
        for (const r of rows) {
          const next = Object.assign({}, r, patch);
          checkRow(table, next);
          checkUnique(table, next, r);
          Object.assign(r, patch);
        }
        return wantRows ? reply(rows.map(r => project(r, q.select))) : reply(undefined, 204);
      }
      if (method === "DELETE") {
        const keep = db[table].filter(r => !q.filters.every(f => f(r)));
        const gone = db[table].length - keep.length;
        db[table] = keep;
        return reply(undefined, 204, gone);
      }
      return reply({ message: "method not supported" }, 405);
    } catch (e) {
      return reply({ message: e.message, code: e.code || null }, e.status || 400);
    }
  }

  return { url, db, calls, handle };
}
