/* Test stand-in for the database, with invented people only. Used by the checks; never part of the live app. */
(function () {
  var UID = '00000000-0000-4000-8000-000000000001';
  var F = [
    { key: 'lobby', level: 1, name: 'Lobby and operations', short: 'LOBBY', blurb: 'The leads, MK\'s own team and the people who keep the office running.', room: 'Front desk', look: 'lobby', color: 4, desks: 16, words: [], active: true },
    { key: 'revenue', level: 2, name: 'Revenue', short: 'REVENUE', blurb: 'Finding leads, following up, closing deals and keeping the books.', room: 'Deal room', look: 'revenue', color: 3, desks: 12, words: ['sales', 'lead finder'], active: true },
    { key: 'media', level: 3, name: 'Attention and media', short: 'MEDIA', blurb: 'Posts, video, copy and channels that get the brands seen.', room: 'Studio', look: 'media', color: 5, desks: 12, words: ['copy', 'video'], active: true },
    { key: 'delivery', level: 4, name: 'Client delivery', short: 'CLIENTS', blurb: 'Work done for clients: onboarding, projects, design and reports.', room: 'Client room', look: 'delivery', color: 2, desks: 12, words: ['client'], active: true },
    { key: 'tech', level: 5, name: 'Tech', short: 'TECH', blurb: 'Builds, fixes, bots and the systems everything runs on.', room: 'Server room', look: 'tech', color: 1, desks: 12, words: ['tech', 'bot'], active: true }
  ];
  if (typeof location !== 'undefined' && /dark/.test(location.search + location.pathname)) { var mm0 = window.matchMedia.bind(window); window.matchMedia = function (q) { return /prefers-color-scheme: dark/.test(q) ? { matches: true } : mm0(q); }; }
  var n = 0;
  function P(code, name, title, floor, o) { n++; return Object.assign({ id: 'id-' + code, user_id: UID, code: code, name: name, title: title, purpose: 'Test person ' + n + '.', duties: ['Daily: a test duty'], platform: 'claude_scheduled', platform_detail: '', tools: ['MKC Core'], schedule: 'Weekdays at 9 am for a test run', rules: '', reports_to: 'ea', color: n % 6 + 1, status: 'active', in_test: false, floor: floor, voice: n % 2 ? 'female' : 'male', created_at: '2026-12-01T00:00:0' + (n % 10) + 'Z', checklist: [] }, o || {}); }
  var T = [P('t1', 'Arlo', 'Planner', 'lobby', { reports_to: 'pa' }), P('t2', 'Bree', 'Habits', 'lobby', { reports_to: 'pa', tools: ['Mission Control'] }), P('t3', 'Cato', 'Meetings', 'lobby', { tools: ['Fathom'] }), P('t4', 'Dot', 'Mail', 'lobby', { status: 'paused', tools: ['Gmail'] }), P('t5', 'Eli', 'Calls', 'lobby', { tools: ['Quo'] }),
    P('t6', 'Fern', 'Follow-ups', 'revenue', { tools: ['Gmail'] }), P('t7', 'Gus', 'Lead scout', 'revenue', { platform: 'grok', in_test: true, status: 'building' }), P('t8', 'Hana', 'Books', 'revenue', { status: 'building', waits_on: 'A sign-in' }), P('t9', 'Ike', 'Proposal writer', 'revenue', { in_test: true }),
    P('t10', 'June', 'Copywriter', null, {}), P('t11', 'Kip', 'Video editor', 'media', { in_test: true, status: 'building' }), P('t12', 'Lux', 'Trend scout', 'media', { platform: 'grok', in_test: true }), P('t13', 'Mara', 'Social posts', 'media', { status: 'building' }),
    P('t14', 'Ned', 'Client manager', null, {}), P('t15', 'Opal', 'Designer', 'delivery', { platform: 'claude_chat' }), P('t16', 'Pax', 'Technical checks', null, { tools: ['Vercel'] }), P('t17', 'Rue', 'Bot builder', 'tech', {}), P('t18', 'Sol', 'Messenger', 'tech', { platform: 'grok' }),
    P('pa', 'Pia', 'Personal assistant', 'lobby', { reports_to: 'mk' }), P('ea', 'Sloane', 'Executive director', 'lobby', { reports_to: 'mk' }), P('old', 'Gone', 'Retired', null, { status: 'retired' })];
  var q = (typeof location !== 'undefined' ? location.search : '') || '';
  if (/full/.test(q)) [['Wyn', 'Notes', 'lobby'], ['Zed', 'Supplies', 'lobby'], ['Yara', 'Travel', 'lobby'], ['Bo', 'Forms', 'lobby'], ['Cleo', 'Welcome', 'lobby'], ['Ana', 'Offers', 'revenue'], ['Finn', 'Price watch', 'revenue'], ['Gia', 'Bids', 'revenue'], ['Lead Helper', 'Lists', 'revenue'], ['Hugo', 'Stories', 'media'], ['Ines', 'Press', 'media'], ['Jax', 'Pictures', 'media'], ['Kai', 'Plans', 'delivery'], ['Leo', 'Screen checks', 'tech'], ['Mia', 'Messages', 'tech']].forEach(function (x, i) { T.push(P('y' + i, x[0], x[1], x[2], { in_test: i > 3, platform: i % 3 === 2 ? 'grok' : 'claude_scheduled' })); });
  if (/many/.test(q)) for (var i = 0; i < 14; i++) T.push(P('x' + i, 'New' + i, 'Copy helper ' + i, 'media', { in_test: i % 2 === 0, status: 'building', platform: i % 3 ? 'claude_scheduled' : 'grok' }));
  (q.match(/(layout|floor)=\w+/g) || []).forEach(function (x) { x = x.split('='); try { localStorage.setItem(x[0] === 'layout' ? 'mkc-office-layout' : 'mkc-world-floor', x[1]); } catch (e) { /* no storage */ } });
  var day = function (d) { return new Intl.DateTimeFormat('en-CA', { timeZone: 'America/New_York' }).format(new Date(Date.now() + (d || 0) * 864e5)); };
  function runs() { var o = []; T.forEach(function (t, k) { if (t.status !== 'active') return; o.push({ bot: t.code, job: 'run-' + k, what: 'a test run', day: day(0), due_at: new Date(Date.now() - (k % 5 - 2) * 36e5).toISOString(), state: k % 5 < 2 ? 'upcoming' : k === 5 ? 'failed' : 'ok', summary: 'Test run finished', waiting: 0, run_id: null }); }); return o; }
  var DB = window.DEMO = { office_floors: F, office_staff: T, office_settings: [{ data: {} }], office_events: [{ id: 1, bot: 't6', kind: 'step', job: 'follow-ups', what: 'Reading a test note', at: new Date(Date.now() - 6e4).toISOString() }], office_directives: [], office_finds: [], office_gates: ['t9', 't9', 't15', 't1'].map(function (b, i) { return { id: 'g' + i, bot: b, job: 'test', action: 'Test ask ' + (i + 1), target: 'a test page', detail: 'An invented ask for this demo.', risk: 'low', state: 'waiting', created_at: new Date(Date.now() - 36e5 * (i + 1)).toISOString() }; }),
    office_library_labels: [{ id: 1, name: 'Builds', color: 1, sort: 0 }, { id: 2, name: 'Ideas', color: 3, sort: 1 }], office_library_chats: [], office_library_notes: [], log: [], subs: [] };
  var board = runs();
  DB.rpc = { office_run_board: function () { return DB.board || board; }, office_bot_health: function () { return T.filter(function (t) { return t.status !== 'retired'; }).map(function (t) { return { bot: t.code, name: t.name, state: t.status === 'paused' ? 'paused' : t.status === 'building' ? 'building' : t.code === 't6' ? 'failing' : 'ok', last_at: new Date(Date.now() - 36e5).toISOString(), last_summary: 'Test run finished', expected_7d: 5, runs_7d: 5, waiting_now: t.code === 't15' ? 2 : 0 }; }); } };
  function build(t) {
    var st = { t: t, f: [], op: 'select', one: false }, b = {};
    ['select', 'order', 'limit', 'gte', 'lte', 'gt', 'lt', 'is', 'in', 'or', 'not', 'neq', 'ilike', 'range', 'contains', 'filter'].forEach(function (k) { b[k] = function () { return b; }; });
    b.eq = function (k, v) { st.f.push([k, v]); return b; }; b.single = b.maybeSingle = function () { st.one = true; return b; };
    b.insert = function (v) { st.op = 'insert'; st.v = v; return b; }; b.update = function (v) { st.op = 'update'; st.v = v; return b; }; b.upsert = function (v) { st.op = 'upsert'; st.v = v; return b; }; b.delete = function () { st.op = 'delete'; return b; };
    b.then = function (ok, no) {
      var rows = DB[t], out = { data: null, error: null };
      if (!rows) out = { data: null, error: { message: 'no table ' + t } };
      else {
        var hit = rows.filter(function (x) { return st.f.every(function (q) { return x[q[0]] === undefined || x[q[0]] === q[1]; }); });
        if (st.op !== 'select') DB.log.push([st.op, t, st.v]);
        if (st.op === 'insert') [].concat(st.v).forEach(function (v) { rows.push(Object.assign({ id: 'id-' + (++n), status: 'building', created_at: new Date().toISOString() }, v)); });
        if (st.op === 'update') hit.forEach(function (x) { Object.assign(x, st.v); });
        out.data = JSON.parse(JSON.stringify(st.one ? hit[0] || null : hit));
      }
      return Promise.resolve(out).then(ok, no);
    };
    return b;
  }
  var chan = { on: function (a, f, cb) { DB.subs.push([f && f.table, cb]); return chan; }, subscribe: function () { return chan; } };
  DB.emit = function (row) { DB.office_events.unshift(row); DB.subs.forEach(function (s) { if (s[0] === 'office_events') s[1]({ new: row }); }); };
  window.supabase = { createClient: function () { return { from: build, channel: function () { return chan; }, rpc: function (f) { return Promise.resolve(DB.rpc[f] ? { data: DB.rpc[f](), error: null } : { data: null, error: { message: 'no ' + f } }); },
    auth: { getSession: function () { return Promise.resolve({ data: { session: { access_token: 'test', user: { id: UID } } } }); }, signOut: function () { return Promise.resolve({}); }, signInWithPassword: function () { return Promise.resolve({ error: null }); } } }; } };
  window.fetch = function (u) { var j = /config/.test(u) ? { models: [{ id: 'flash', name: 'Test', available: true }], defaultModel: 'flash', voice: true, claude: false, clickup: false } : {}; return Promise.resolve({ ok: true, status: 200, json: function () { return Promise.resolve(j); } }); };
})();
