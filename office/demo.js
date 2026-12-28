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
        if (st.op === 'insert') hit = rows.slice(-[].concat(st.v).length);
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
  // A made-up conversation with Sloane, saved the way the live office saved them: some replies just ahead of their question.
  var t0 = Date.now() - 36e5, LONG = 'I can see two teammates whose last run did not finish. Pax, technical checks, could not open the test project because no code was attached, and Rue, the bot builder, stopped at the same step an hour later. Both runs wrote the same reason, so this looks like one missing setting and not two faults. Nothing a client sees is affected. If you want, I can put one request in the recap to attach the project, and both would pick it up on their next run.';
  var TALK = [['user', 'Good afternoon Sloane, how is the team doing?'], ['assistant', 'Good afternoon. Most of the team ran on time today. ' + LONG], ['user', 'Why does the tech team have two bots with failing actions?'], ['assistant', LONG], ['user', 'yes, can you fix this'], ['assistant', 'I can put a new request in the recap: "Attach the test project for Pax and Rue." It goes to you for approval after Pia checks it, and nothing is created until you approve.'], ['user', 'so what happens if you need to do something urgent?'], ['assistant', 'I would tell you right here first, and put it at the top of the recap with a high priority, so it stands out when you approve it.']];
  if (!/fresh/.test(q)) {
    DB.office_conversations = [{ id: 'c-ea', user_id: UID, assistant: 'ea', mode: 'talk', focus: null, status: 'open', started_at: new Date(t0).toISOString() }];
    DB.office_messages = [];
    for (var k = 0; k < TALK.length; k += 2) { var at = new Date(t0 + k * 6e4), a2 = new Date(t0 + k * 6e4 + 5); [TALK[k + 1], TALK[k]].forEach(function (m, z) { DB.office_messages.push({ id: k + z + 1, conversation_id: 'c-ea', role: m[0], content: m[1], model: m[0] === 'assistant' ? 'sonnet' : null, created_at: (z ? a2 : at).toISOString() }); }); }
  } else { DB.office_conversations = []; DB.office_messages = []; }
  DB.office_actions = [];
  function sse(evs) {
    var enc = new TextEncoder(), body = new ReadableStream({ start: async function (c) { for (var i = 0; i < evs.length; i++) { await new Promise(function (r) { setTimeout(r, evs[i][2] || 30); }); c.enqueue(enc.encode('event: ' + evs[i][0] + '\ndata: ' + JSON.stringify(evs[i][1]) + '\n\n')); } c.close(); } });
    return Promise.resolve(new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream' } }));
  }
  var ITEM = { id: 't1flyer', name: 'EA · Send the flyer to print', status: 'open', due_date: String(Date.parse('2026-12-30T17:00:00Z')), priority: 'normal', list: { id: '1600400000011903', name: 'Requests' }, tags: [] };
  var OUT = function (j, st) { return Promise.resolve({ ok: !st || st < 400, status: st || 200, headers: { get: function () { return 'application/json'; } }, json: function () { return Promise.resolve(j); } }); };
  window.fetch = function (u, init) {
    if (/api\/clickup/.test(u)) {
      var b = JSON.parse(init.body); DB.log.push(['clickup', b.op, b]);
      if (b.op === 'team') return OUT({ linked: true, tasks: [ITEM], todos: [], staff: [], reports: [], waiting: [] });
      if (b.op === 'update') { if (b.change === 'due_date') ITEM.due_date = String(Date.parse(b.value + 'T17:00:00Z')); return new Promise(function (r) { setTimeout(r, 700); }).then(function () { return OUT(/refuse/.test(location.search) ? { message: 'The task list refused the change.' } : { linked: true, done: true, verified: true, now: {} }, /refuse/.test(location.search) ? 502 : 200); }); }
      return OUT({ linked: true, done: true, verified: true });
    }
    if (/api\/turn/.test(u) && /move|flyer|again/i.test(JSON.parse(init.body).text || '')) {
      var body = JSON.parse(init.body); DB.log.push(['turn', body.history, body.cards]);
      var say = 'Pax can run again once the code is attached, so I would hand that over now. I also put the flyer\u2019s new date on a card. Nothing changes until you tap Do it.', E = [['look', { name: 'find_work', bot: '', text: 'work items' }, 700]];
      E.push(['card', { kind: 'due_date', item_id: 't1flyer', item: ITEM.name, from: '2026-12-30', value: '2027-01-04', why: 'You asked to move it to Monday.', urgent: false, warn: [] }]);
      E.push(['card', { kind: 'hand_off', to: 't16', toName: 'Pax', value: 'Attach the test project, then run the check again and say how it went.', why: 'Two runs failed today for the same reason.', urgent: true, warn: [] }]);
      say.match(/\S+\s*/g).forEach(function (w) { E.push(['delta', { t: w }, 25]); });
      E.push(['done', { reply: say, model: 'sonnet', transcript: body.text, looked: [{ name: 'find_work', bot: '', text: 'work items' }] }]);
      return sse(E);
    }
    if (/api\/turn/.test(u)) {
      var said = JSON.parse(init.body).text || '', look = /urgent|fail|wait/i.test(said), L = [{ name: 'team_health', bot: '', text: 'the team\'s runs' }, { name: 'bot_runs', bot: 't16', text: 'run history' }], ev = [];
      var r = look ? 'Pax failed at 1:10 PM and at 9:10 AM today. The run wrote why both times: no code was attached, so there was nothing to check. The other 14 teammates with runs today finished. The fix is one setting on that run, and I can put it in the recap for your approval.' : 'Understood. ' + LONG;
      if (look && !/before/.test(location.pathname)) L.forEach(function (l) { ev.push(['look', l, 1500]); });
      r.match(/\S+\s*/g).forEach(function (w) { ev.push(['delta', { t: w }, 25]); });
      ev.push(['done', { reply: r, model: 'sonnet', transcript: said, looked: look ? L : [] }]);
      return sse(ev);
    }
    var j = /config/.test(u) ? { models: [{ id: 'sonnet', label: 'Claude Sonnet 5.5', available: true }], defaultModel: 'sonnet', voice: true, claude: true, clickup: true } : {}; return Promise.resolve({ ok: true, status: 200, headers: { get: function () { return 'application/json'; } }, json: function () { return Promise.resolve(j); } });
  };
})();
