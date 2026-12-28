/*
  world.js — the World layout of MKC office: a top-down pixel office, drawn in code
  PURPOSE  Shows the digital team as small people in a Game Boy-style office. Each bot
           sits at its desk and works, sleeps or waves for help as its live state says;
           bots walk to the filing cabinets, the phones or the server rack for their
           work, one walks to another's desk with a directive, and people who share a
           meeting sit down in the small or the large boardroom. MK walks the floor (tap or the pad) and opens any desk, room or
           list with A. Every person and object is drawn here from a short spec on a
           16-pixel grid, so new bots look like the rest without new art (WORLD.md).
  DATA     app.js mounts it with an api: read-only views of what the office already
           loaded (the team, bot health, Needs you, hub events and directives, open
           chats) and openView() to open the sheet. world.js reads nothing else, writes
           nothing, and sets every text from the database as text.
  ASSUMES  A browser with canvas. The world moves only while it is on screen and the
           tab is visible; under reduced motion it draws still frames and moves are
           instant (office/CLAUDE.md rule 6 records this exception). Original art only:
           no characters, tiles or sounds from any game.
  VERSION HISTORY
    v1  2026-12-15  Created: the map, code-drawn sprites and objects, moods from live
                    data, errands by tool, board-room meetings from directives, the
                    Needs you tray, taps, the pad and keys, nameplates, quiet hours.
    v2  2026-12-15  Lighter and better looking: about 8 frames a second when nobody walks
                    (30 while someone does), stops when scrolled out of view; dusk, night
                    and quiet-hours lighting from desks, lamps and screens (one cached
                    layer, rebuilt only when a light changes); a rug per team with its
                    name, each team in its own columns; the MKC OFFICE plaque; a drawer
                    that slides out while a bot files; the Hanger's lamp blinks while asks
                    wait at the gate.
    v3  2026-12-15  Batch 2: a room's name slides in as MK enters it; a minimap (Map
                    button, remembered per device) with everyone's state, tap it to walk
                    there; names over bots on the move; a marker where MK is headed;
                    the text box types out (instant under reduced motion); Sloane walks
                    to the board-room screen when a sync starts; a holiday tree in
                    December and snow on the windows in winter.
    v4  2026-12-15  Batch 3: A on a bot opens a little talk (state, last line, next run)
                    with Open desk, Chat and Close; a Start menu (Needs you, Go to a
                    person, every list, My look, Map); MK's look picked in My look and
                    kept on the device; bots say what just happened in a pixel bubble;
                    a sign when something new needs MK; the board-room screen shows
                    today's run board; seated bots blink.
    v5  2026-12-15  Batch 4: the wall ticker (next run, what waits, today's runs, bots that
                    need a look); a talk shows today's and the week's runs and where the
                    bot runs; the team chart, the server rack and the tool shelf tell
                    their numbers; a cone on desks being built; MK's spot is kept on the
                    device; a sign when every run of the day is done; signs and bubbles
                    clear themselves under reduced motion; a short buzz on A and B.
    v6  2026-12-18  Full screen and keys: a Full screen button (F) on desktop fills the screen with the
                    World and the sheet beside it (the window where the browser has no full screen);
                    the screen grows to whole-pixel scales with + and - to zoom. Arrows or WASD walk and
                    keep walking while held, Shift runs, Enter, Space or E is A, B or Q is B, 1 to 3
                    pick a talk's choice, M the menu, G Go to, N the map, ? the key list (a menu page,
                    also on the Start menu). In full screen the keys work wherever focus is not in a
                    field or the sheet; a key strip replaces the pad on a desktop. Controls: a quiet
                    link under the screen (and ? or the Start menu) opens what every button, tap and key
                    does; the keys part shows where there is a keyboard.
    v7  2026-12-20  A brighter, friendlier office (MK's inspiration board, Dec 20). Tool kiosks along the
                    south wall: one per MKP and JTG tool, each with its own colour and two letters; A
                    names the tool and offers Open (a new tab) or All tools (the Tools sheet). The tool
                    shelf opens the Tools sheet too. Office lights: on by default, so the floor is as
                    bright at midnight as at noon (windows still show the hour; quiet hours dim a
                    little); L or the Start menu switches to lights by the hour, kept on the device.
                    The text box is a rounded card with a portrait of who or what MK faces and a name
                    ribbon; choices are pills.
    v8  2026-12-20  The first art pass of WORLD.md §15. People are 16 by 24: a larger head with a face
                    (two-pixel eyes, a mouth, blush), fuller hair for every style, a neck, and the same
                    body, arms, legs and poses as before, so every pose and direction still works.
                    Emotes are round badges that bob (amber for needs you, red for failed); tags and
                    speech sit above the taller head; standing people cast a soft oval shadow. The
                    light scheme's wood floor and wall face are lighter.
    v9  2026-12-20  Art passes 2 and 3 of WORLD.md §15. Furniture has a top face and a front face with
                    rounded corners: desks with drawers, the board-room table with a runner, chairs,
                    shelves, plants, cabinets, the cooler, the sofa and the kiosks; everything that
                    stands casts a soft oval shadow. Daylight falls through the office windows onto the
                    carpet (warm at dusk, none at night); team rugs have a border and tassels. A run that
                    finishes shows a small card in the corner: the bot's name, DONE and the job.
                    MKCWorld.portrait(member) gives the office's other layouts the same face as the
                    World: the head and shoulders of a bot's standing frame, 32 pixels square.
    v10 2026-12-23  Mail day. Page Pia (the envelope button, P, her talk or the Start menu): MK sits down at his
                    desk, Pia gets up, picks up the mail and walks over with the view on her, the view zooms in
                    on the two of them in whole-pixel steps, and app.js deals the cards. Any key or tap skips
                    ahead; under reduced motion the cards open at once. MKCWorld.desk(canvas) is the close-up
                    over the cards on every layout: MK at his desk, Pia beside him, the pile shrinking.
                    Fix: the face in the text box was blank since v9 (two functions shared one name).
    v11 2026-12-24  Two boardrooms and the daily sync (MK, Dec 24). The board room is the large boardroom (twelve
                    seats and standing room); a small one with four seats, and one for MK, sits beside it, and the
                    leads' offices are a little narrower to make the space. roomFor(n) picks the place: two meet
                    at a desk, three or four in the small boardroom, five or more in the large one. Only real
                    meetings show (worldApi().meetings()): the daily sync, always in the small boardroom, and
                    assistants who work the same scheduled run. A directive is now a visit to a desk. Join (J, the
                    small boardroom's screen or the Start menu) walks MK in and closes in on the table; app.js
                    holds the sync. MKCWorld.room(canvas) is the close-up over its cards on every layout. A plate
                    by each boardroom door says MEETING while it is in use.
    v12 2026-12-26  The library (MK, Dec 25): a room below the front desk with a bookcase per shelf of MK's AI
                    chats, in the shelf's color with its name on a plate, a Studies bookcase for My PD, and a
                    reading table with the chats that went quiet; on MK's desk a tray of today's chats. A opens
                    that shelf on the sheet. The room gets names, colors and counts, never a chat's title.
    v13 2026-12-28  The building (MK, Dec 27). The office is now a building: worldApi().floors() lists the floors
                    (office_floors) and every member sits on its own. The lobby keeps every room it had. Each floor
                    above has a lift, a front room for its kind of work, a lounge, a floor board and desks, with the
                    empty ones shown as open. The lift (a talk with a button per floor), the floor buttons over the
                    screen, PageUp and PageDown and the Start menu move MK; the doors close and open on the way.
                    Meetings stay in the lobby's boardrooms, so people from other floors ride the lift to them. A desk
                    shows how its owner stands (plate: paper working, blue in test, amber being built, gray paused; a
                    flask or a cone) and what runs it (a C for Claude, a G for Grok). Everything new is original art.
    v14 2026-12-28  A real lift ride and the cutaway (MK, Dec 28). The doors close, the floors go by in their windows with
                    the number over them, and the doors open: about six tenths of a second for one floor. It never
                    blocks: another floor turns the car around, and a tap or a key ends the ride and counts. The Office
                    layout has the same ride (MKCWorld.ride). C, the All button, the lift or the Start menu opens the
                    cutaway, every floor at once, which app.js builds from MKCWorld.seat() and MKCWorld.car().
*/
(function () {
  'use strict';

  /* ---------- the standard (WORLD.md) ---------- */
  var T = 16;                       // one tile, in art pixels
  var PH = 24;                      // a person's frame is one tile wide and a tile and a half tall (feet on the tile)
  var SPEED = 64 / 1000;            // art pixels per ms: one tile in 250 ms
  var POSES = ['stand', 'walk1', 'walk2', 'sit1', 'sit2', 'sleep', 'carry0', 'carry1', 'carry2', 'blink'];
  var DX = [0, 0, -1, 1], DY = [1, -1, 0, 0]; // directions: 0 down, 1 up, 2 left, 3 right
  var SKIN = ['#f3cfb0', '#dfab84', '#b97c55', '#8a573a', '#5e3b27'];
  var HAIR = ['#231912', '#4a2f1d', '#7a4a26', '#b98a3e', '#8e8e96', '#2d2440', '#6b2a1f', '#d9c27a'];
  // MK, the player. Change this spec to change how MK looks (WORLD.md §4).
  var ME = { skin: '#8a573a', hair: '#17110d', style: 'short', shirt: '#2b3757', pants: '#1d2333', acc: '' };
  // The controls (WORLD.md §13). Arrows and WASD walk; BUTTONS and KEYS are the Controls page, in that order.
  var DIRKEY = { ArrowDown: 0, ArrowUp: 1, ArrowLeft: 2, ArrowRight: 3, s: 0, w: 1, a: 2, d: 3, S: 0, W: 1, A: 2, D: 3 };
  var KEYS = [['Arrows or WASD', 'walk; hold to keep walking'], ['Shift', 'run'], ['Enter, Space or E', 'A: open, talk, choose'],
    ['B or Q', 'B: Needs you; closes a talk or the menu'], ['1, 2, 3', 'pick a choice in a talk'], ['M', 'the Start menu'], ['G', 'go to a person'],
    ['N', 'the map'], ['PgUp, PgDn', 'one floor up or down'], ['C', 'all floors at once'], ['P', 'Mail day: page Pia'], ['J', 'the daily sync: walk into the small boardroom'], ['L', 'office lights: on, or by the hour'], ['F', 'full screen, on or off'], ['+ and -', 'zoom, in full screen'], ['Esc', 'leave full screen'], ['?', 'this list']];
  var BUTTONS = [['Pad', 'walk; the first press turns MK, holding walks on'], ['A', 'open what MK faces, talk, or press the dark choice'],
    ['B', 'Needs you; closes a talk or the menu'], ['Tap', 'walk to a spot and open what is there'], ['Map', 'show or hide the whole floor; tap it to walk there'], ['Floors', 'the buttons over the screen, or the lift: ride to another floor. All shows every floor at once'], ['Envelope', 'Mail day: page Pia, who brings what waits on you as cards'],
    ['Full screen', 'fill the screen, with the sheet beside the World'], ['Start', 'the menu: Needs you, Go to, the lists, My look, the map, controls']];
  var LOOKS = { skin: SKIN, hair: HAIR, style: ['short', 'long', 'tail', 'cap'], shirt: ['#2b3757', '#5b5bd6', '#0b8580', '#c93a72', '#3a7d2c', '#b0660b', '#8a5a2b', '#3a3a44', '#8b2a2a'] };
  var DONE = /^(ok|nothing|reported)$/;
  var SPEAK = { start: 'STARTED', step: 'WORKING', draft: 'DRAFT FOR YOU', done: 'DONE', fail: 'FAILED', flag: 'FLAGGED' };
  var STYLE = { pa: 'long', ea: 'tail', maker: 'cap' };            // fixed looks for a few seats
  var ACC = { tech: 'glasses', plan: 'glasses', calls: 'headset', reports: 'tie' };
  var PAL = {
    light: { floor: '#dcbf95', floorD: '#c8a67a', floorL: '#ead3ad', cpa: '#efd3de', cpaD: '#e0b9ca', cea: '#cfe9e5', ceaD: '#b2d9d3', board: '#cdd3e3', boardD: '#b6bdd3', small: '#e4d8ee', smallD: '#cfbfe0', lib: '#d3e3cd', libD: '#bbd1b3',
      rec: '#dde1e9', recD: '#c9ced9', wallT: '#46557f', wallTL: '#66769f', face: '#f4eee2', faceD: '#e0d7c5', base: '#8b7a62', mat: '#7d5a8c', wood: '#9a6a3e', woodL: '#bf8d5e',
      woodD: '#6f4b2a', metal: '#9aa4b8', metalL: '#c8cfdc', metalD: '#687188', dark: '#2a3247', screen: '#1d2738', glow: '#8fe0ff', bad: '#e5483a', good: '#38b26a', amber: '#e89a12',
      leaf: '#3f8f4a', leafL: '#66b86d', pot: '#b4643b', paper: '#fbfbf7', line: '#1b2133', shadow: 'rgba(20,25,40,.22)', pants: '#3b4256' },
    dark: { floor: '#6e5a44', floorD: '#5a4936', floorL: '#7d6750', cpa: '#4c3442', cpaD: '#3e2a36', cea: '#27423f', ceaD: '#1e3532', board: '#333b53', boardD: '#2a3146', small: '#44375e', smallD: '#372c4e', lib: '#2c4231', libD: '#233627',
      rec: '#3b4151', recD: '#323746', wallT: '#121826', wallTL: '#262f45', face: '#3f4458', faceD: '#353a4c', base: '#23262f', mat: '#5c4068', wood: '#6e4a2c', woodL: '#8c613b',
      woodD: '#4b311c', metal: '#606a82', metalL: '#808aa3', metalD: '#434a5e', dark: '#151a26', screen: '#0d131d', glow: '#7fd6ff', bad: '#ff7464', good: '#5fdc8f', amber: '#ffc04d',
      leaf: '#2f6e39', leafL: '#47924f', pot: '#87492a', paper: '#e1e1d9', line: '#0a0d16', shadow: 'rgba(0,0,0,.38)', pants: '#2b3042' }
  };
  var FONT = { // 3x5 pixel letters, row by row
    A: '010101111101101', B: '110101110101110', C: '011100100100011', D: '110101101101110', E: '111100110100111', F: '111100110100100', G: '011100101101011',
    H: '101101111101101', I: '111010010010111', J: '001001001101010', K: '101101110101101', L: '100100100100111', M: '101111111101101', N: '101111111111101',
    O: '010101101101010', P: '110101110100100', Q: '010101101110011', R: '110101110101101', S: '011100010001110', T: '111010010010010', U: '101101101101111',
    V: '101101101101010', W: '101101111111101', X: '101101010101101', Y: '101101010010010', Z: '111001010100111', '0': '111101101101111', '1': '010110010010111',
    '2': '110001010100111', '3': '110001010001110', '4': '101101111001001', '5': '111100110001110', '6': '011100111101111', '7': '111001010010010', '8': '111101111101111',
    '9': '111101111001110', '+': '000010111010000', ' ': '000000000000000', "'": '010010000000000', ':': '000010000010000', '.': '000000000000010'
  };
  var EMO = { '!': '0010000100001000000000100', x: '1000101010001000101010001', z: '1111000010001000100011110', '?': '0111010001001100000000100' };

  /* ---------- small helpers ---------- */
  function r(c, col, x, y, w, h) { c.fillStyle = col; c.fillRect(x, y, w == null ? 1 : w, h == null ? 1 : h); }
  function rgb(h) { h = String(h || '').trim(); if (h.charAt(0) !== '#') return [128, 128, 128]; if (h.length === 4) h = '#' + h[1] + h[1] + h[2] + h[2] + h[3] + h[3]; var n = parseInt(h.slice(1, 7), 16); return [n >> 16 & 255, n >> 8 & 255, n & 255]; }
  /** Lighter (f > 0) or darker (f < 0) by a fraction. */
  function shade(h, f) { return '#' + rgb(h).map(function (v) { var o = Math.round(f < 0 ? v * (1 + f) : v + (255 - v) * f); return ('0' + Math.max(0, Math.min(255, o)).toString(16)).slice(-2); }).join(''); }
  /** A blend of two colours: f of b over a. */
  function mix(a, b, f) { var p = rgb(a), q = rgb(b); return '#' + p.map(function (v, i) { return ('0' + Math.round(v + (q[i] - v) * f).toString(16)).slice(-2); }).join(''); }
  function hash(s) { var h = 2166136261; s = String(s); for (var i = 0; i < s.length; i++) { h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); } return h >>> 0; }
  /** Clear single pixels (rounded corners) before the outline is drawn. */
  function clip(c, pts) { pts.forEach(function (p) { c.clearRect(p[0], p[1], 1, 1); }); }
  function canvas(w, h) { var c = document.createElement('canvas'); c.width = w; c.height = h; return c; }
  function cssVar(name, fallback) { var v = getComputedStyle(document.documentElement).getPropertyValue(name).trim(); return v || fallback; }
  function nyHour() { try { return Number(new Intl.DateTimeFormat('en-US', { hour: 'numeric', hourCycle: 'h23', timeZone: 'America/New_York' }).format(new Date())); } catch (e) { return new Date().getHours(); } }
  function plate(name) { return String(name || '').toUpperCase().replace(/[^A-Z0-9+ ]/g, '').trim().slice(0, 7); }
  function etMonth() { try { return Number(new Intl.DateTimeFormat('en-US', { month: 'numeric', timeZone: 'America/New_York' }).format(new Date())); } catch (e) { return new Date().getMonth() + 1; } }
  /** Text in the 3x5 font; returns the width drawn. */
  function text(c, s, x, y, col) {
    c.fillStyle = col;
    for (var i = 0; i < s.length; i++) { var g = FONT[s[i]] || FONT[' ']; for (var k = 0; k < 15; k++) if (g[k] === '1') c.fillRect(x + i * 4 + k % 3, y + ((k / 3) | 0), 1, 1); }
    return s.length * 4 - 1;
  }
  /** A one-pixel dark outline around everything drawn on a canvas, the look every sprite and object shares. */
  function outline(cv, col) {
    var c = cv.getContext('2d'), w = cv.width, h = cv.height, src = c.getImageData(0, 0, w, h), a = src.data, out = c.createImageData(w, h), o = out.data, k = rgb(col);
    for (var y = 0; y < h; y++) for (var x = 0; x < w; x++) {
      var i = (y * w + x) * 4;
      if (a[i + 3] > 0) { o[i] = a[i]; o[i + 1] = a[i + 1]; o[i + 2] = a[i + 2]; o[i + 3] = a[i + 3]; continue; }
      if ((x > 0 && a[i - 1] > 0) || (x < w - 1 && a[i + 7] > 0) || (y > 0 && a[i - w * 4 + 3] > 0) || (y < h - 1 && a[i + w * 4 + 3] > 0)) { o[i] = k[0]; o[i + 1] = k[1]; o[i + 2] = k[2]; o[i + 3] = 255; }
    }
    c.putImageData(out, 0, 0);
  }

  /* ---------- people: one sprite sheet per spec (WORLD.md §3) ---------- */
  /** One 16x16 frame, facing down (0), up (1) or left (2), without its outline. */
  function drawPerson(c, s, dir, pose, P) {
    var walk = (pose === 'walk1' || pose === 'carry1') ? 1 : (pose === 'walk2' || pose === 'carry2') ? 2 : 0;
    var carry = pose.slice(0, 5) === 'carry', sit = pose === 'sit1' || pose === 'sit2' || pose === 'sleep' || pose === 'blink', shut = pose === 'sleep' || pose === 'blink';
    var sh = shade(s.shirt, -0.22), dk = P.line, y0 = pose === 'sleep' ? 1 : 0, H = s.hair, st = s.style, cap = st === 'cap' ? shade(s.shirt, -0.12) : null;
    c.save(); c.translate(0, PH - T); // the body, arms and legs keep their 16-row drawing, eight rows down
    // legs and shoes (a desk hides them when sitting)
    if (dir === 2) {
      if (walk === 0) { r(c, s.pants, 6, 12, 4, 2); r(c, dk, 5, 14, 4, 1); }
      else if (walk === 1) { r(c, s.pants, 5, 12, 2, 2); r(c, s.pants, 9, 12, 2, 2); r(c, dk, 4, 14, 3, 1); r(c, dk, 9, 14, 2, 1); }
      else { r(c, s.pants, 6, 12, 4, 2); r(c, dk, 6, 14, 3, 1); }
    } else {
      r(c, s.pants, 5, 12, 2, walk === 2 ? 1 : 2); r(c, dk, 5, walk === 2 ? 13 : 14, 2, 1);
      r(c, s.pants, 9, 12, 2, walk === 1 ? 1 : 2); r(c, dk, 9, walk === 1 ? 13 : 14, 2, 1);
    }
    // body
    if (dir === 2) r(c, s.shirt, 6, 8, 4, 4); else { r(c, s.shirt, 5, 8, 6, 4); if (dir === 0) r(c, shade(s.shirt, 0.28), 7, 8, 2, 1); }
    if (dir === 0 && s.acc === 'tie') r(c, shade(s.shirt, -0.5), 7, 9, 2, 2);
    // arms
    if (dir !== 2) {
      if (sit) {
        var a = pose === 'sit2' ? 1 : 0;
        r(c, sh, 4, 8, 1, 3); r(c, sh, 11, 8, 1, 3); r(c, sh, 5, 10, 1, 1); r(c, sh, 10, 10, 1, 1);
        r(c, s.skin, 6, 10 + a, 1, 1); r(c, s.skin, 9, 11 - a, 1, 1);
      } else if (carry && dir === 0) {
        r(c, sh, 4, 8, 1, 2); r(c, sh, 11, 8, 1, 2); r(c, P.paper, 5, 9, 6, 3); r(c, P.metalD, 6, 10, 4, 1); r(c, s.skin, 4, 10, 1, 1); r(c, s.skin, 11, 10, 1, 1);
      } else {
        var la = walk === 1 ? 1 : walk === 2 ? -1 : 0, ra = -la;
        r(c, sh, 4, 8, 1, 3 + la); r(c, s.skin, 4, 11 + la, 1, 1);
        r(c, sh, 11, 8, 1, 3 + ra); r(c, s.skin, 11, 11 + ra, 1, 1);
      }
    } else {
      var sw = walk === 1 ? -1 : walk === 2 ? 1 : 0;
      if (carry) { r(c, sh, 6, 9, 2, 2); r(c, P.paper, 3, 8, 3, 4); r(c, P.metalD, 3, 10, 3, 1); r(c, s.skin, 5, 10, 1, 1); }
      else { r(c, sh, 7 + sw, 8, 2, 3); r(c, s.skin, 7 + sw, 11, 2, 1); }
    }
    c.restore();
    // head: ten wide and eleven tall, so a face reads at a glance (WORLD.md §3)
    var hy = 5 + y0, blush = shade(s.skin, -0.1), lip = shade(s.skin, -0.38);
    if (!y0) { if (dir === 2) r(c, s.skin, 7, 15, 2, 1); else r(c, s.skin, 6, 15, 4, 1); }
    if (dir === 0) {
      r(c, s.skin, 3, hy + 3, 10, 6); r(c, s.skin, 4, hy + 9, 8, 1);
      if (cap) { r(c, cap, 4, hy, 8, 1); r(c, cap, 3, hy + 1, 10, 2); r(c, shade(cap, -0.32), 3, hy + 3, 10, 1); r(c, H, 3, hy + 4, 1, 2); r(c, H, 12, hy + 4, 1, 2); }
      else { r(c, H, 4, hy, 8, 1); r(c, H, 3, hy + 1, 10, 2); r(c, H, 3, hy + 3, 1, 3); r(c, H, 12, hy + 3, 1, 3); r(c, H, 4, hy + 3, 5, 1); r(c, shade(H, 0.25), 5, hy + 1, 3, 1); }
      if (st === 'long') { r(c, H, 2, hy + 2, 1, 9); r(c, H, 13, hy + 2, 1, 9); r(c, H, 3, hy + 6, 1, 5); r(c, H, 12, hy + 6, 1, 5); }
      if (st === 'tail') { r(c, H, 13, hy + 2, 1, 5); r(c, H, 14, hy + 3, 1, 4); }
      if (shut) { r(c, dk, 5, hy + 6, 2, 1); r(c, dk, 9, hy + 6, 2, 1); }
      else if (s.acc === 'glasses') { r(c, dk, 5, hy + 6, 1, 1); r(c, dk, 10, hy + 6, 1, 1); }
      else { r(c, dk, 5, hy + 5, 1, 2); r(c, dk, 10, hy + 5, 1, 2); }
      r(c, blush, 4, hy + 7, 1, 1); r(c, blush, 11, hy + 7, 1, 1); r(c, lip, 7, hy + 8, 2, 1);
      if (s.acc === 'glasses') { r(c, dk, 4, hy + 5, 3, 1); r(c, dk, 9, hy + 5, 3, 1); r(c, dk, 7, hy + 5, 2, 1); }
      if (s.acc === 'headset') { r(c, dk, 2, hy + 4, 1, 3); r(c, dk, 13, hy + 4, 1, 3); r(c, dk, 3, hy + 8, 1, 1); r(c, dk, 4, hy + 9, 2, 1); }
    } else if (dir === 1) {
      if (cap) { r(c, cap, 4, hy, 8, 1); r(c, cap, 3, hy + 1, 10, 3); r(c, H, 3, hy + 4, 10, 5); r(c, H, 4, hy + 9, 8, 1); }
      else { r(c, H, 4, hy, 8, 1); r(c, H, 3, hy + 1, 10, 8); r(c, H, 4, hy + 9, 8, 1); r(c, shade(H, 0.25), 5, hy + 1, 3, 1); }
      if (st === 'long') { r(c, H, 2, hy + 2, 1, 10); r(c, H, 13, hy + 2, 1, 10); r(c, H, 4, hy + 10, 8, 2); }
      if (st === 'tail') r(c, H, 7, hy + 10, 2, 4);
      if (s.acc === 'headset') { r(c, dk, 2, hy + 4, 1, 3); r(c, dk, 13, hy + 4, 1, 3); }
    } else {
      r(c, s.skin, 3, hy + 3, 9, 6); r(c, s.skin, 4, hy + 9, 7, 1); r(c, s.skin, 2, hy + 6, 1, 1);
      if (cap) { r(c, cap, 4, hy, 8, 1); r(c, cap, 3, hy + 1, 10, 2); r(c, shade(cap, -0.32), 1, hy + 3, 6, 1); r(c, H, 8, hy + 3, 5, 5); }
      else { r(c, H, 4, hy, 8, 1); r(c, H, 3, hy + 1, 10, 2); r(c, H, 8, hy + 3, 5, 5); r(c, H, 4, hy + 3, 4, 1); r(c, shade(H, 0.25), 6, hy + 1, 3, 1); }
      if (st === 'long') { r(c, H, 9, hy + 8, 4, 5); r(c, H, 13, hy + 3, 1, 7); }
      if (st === 'tail') { r(c, H, 13, hy + 3, 1, 2); r(c, H, 14, hy + 4, 1, 5); }
      if (shut) r(c, dk, 4, hy + 6, 2, 1); else r(c, dk, 4, hy + 5, 1, 2);
      r(c, blush, 5, hy + 7, 1, 1); r(c, lip, 3, hy + 8, 2, 1);
      if (s.acc === 'glasses') { r(c, dk, 3, hy + 5, 3, 1); r(c, dk, 6, hy + 5, 2, 1); }
      if (s.acc === 'headset') { r(c, dk, 9, hy + 4, 1, 3); r(c, dk, 5, hy + 9, 4, 1); }
    }
  }
  /** Every frame for one spec: a row per direction (down, up, left, right), a column per pose. Right is left mirrored. */
  function sheetFor(s, P) {
    var sh = canvas(T * POSES.length, PH * 4), c = sh.getContext('2d'), f = canvas(T, PH), fc = f.getContext('2d');
    for (var d = 0; d < 3; d++) POSES.forEach(function (p, i) { fc.clearRect(0, 0, T, PH); drawPerson(fc, s, d, p, P); c.drawImage(f, i * T, d * PH); });
    c.save(); c.translate(T * POSES.length, 0); c.scale(-1, 1);
    POSES.forEach(function (p, i) { c.drawImage(sh, i * T, 2 * PH, T, PH, T * (POSES.length - 1 - i), 3 * PH, T, PH); });
    c.restore();
    outline(sh, P.line);
    return sh;
  }

  /* ---------- objects: drawn once per palette, then reused ---------- */
  var ART = { // w, h and the offset above the object's first tile, in art pixels
    desk: [32, 24, -8], mkdesk: [32, 24, -8], chair: [16, 16, 0], plant: [16, 24, -8], shelf: [32, 24, -8], term: [16, 24, -8], sofa: [32, 16, 0],
    board: [32, 16, 0], chart: [16, 16, 0], tv: [32, 16, 0], clock: [16, 16, 0], table: [64, 32, 0], stable: [48, 32, 0], agenda: [48, 16, 0], rack: [16, 32, 0], cooler: [16, 24, -8], cab: [16, 24, -8], phone: [16, 16, 0], tree: [16, 24, -8], kiosk: [16, 24, -8], bookcase: [32, 24, -8], chatray: [16, 24, -8],
    deskopen: [32, 24, -8], lift: [32, 32, -16], camera: [16, 24, -8], lamp: [16, 24, -8], backdrop: [32, 32, -16], safe: [16, 24, -8], crate: [16, 16, 0]
  };
  var SHADOWED = { desk: 1, mkdesk: 1, plant: 1, shelf: 1, term: 1, sofa: 1, table: 1, stable: 1, rack: 1, cooler: 1, cab: 1, tree: 1, kiosk: 1, bookcase: 1, chatray: 1, deskopen: 1, camera: 1, lamp: 1, backdrop: 1, safe: 1, crate: 1 };
  // How a member stands, as its desk shows it: the nameplate's colour (WORLD.md §20)
  function plateTone(st) { var P = W.P, dk = P.scheme === 'dark'; return st === 'test' ? (dk ? '#8fb8ff' : '#bcd6ff') : st === 'building' ? (dk ? '#ffcf7a' : '#ffd98f') : st === 'paused' ? P.metal : st === 'open' ? (dk ? '#8b8574' : '#d9d2bf') : P.paper; }
  var MADE = { claude: ['C', '#c96442'], grok: ['G', '#12151d'], tool: ['T', '#5a6682'] };
  var DRAW = {
    deskopen: function (c, P) { // a desk nobody has yet: bare, paler wood, no screen
      var top = mix(P.woodL, P.floorL, 0.45), front = mix(P.wood, P.floor, 0.4);
      r(c, top, 0, 8, 32, 8); r(c, shade(top, 0.2), 1, 8, 30, 1); r(c, shade(top, -0.08), 4, 12, 7, 1); r(c, shade(top, -0.08), 17, 11, 8, 1); r(c, shade(top, 0.28), 0, 15, 32, 1);
      r(c, front, 0, 16, 32, 7); r(c, shade(front, -0.18), 0, 16, 32, 1); r(c, P.woodD, 1, 23, 2, 1); r(c, P.woodD, 29, 23, 2, 1);
      clip(c, [[0, 8], [31, 8], [0, 22], [31, 22]]);
    },
    lift: function (c, P) { // two steel doors in a frame; the floor number over them is drawn live
      r(c, P.metalD, 0, 0, 32, 32); r(c, P.dark, 1, 1, 30, 9); r(c, P.metal, 1, 10, 30, 2); clip(c, [[0, 0], [31, 0]]);
      [3, 16].forEach(function (x) { r(c, P.metalL, x, 12, 13, 18); r(c, shade(P.metalL, 0.3), x + 1, 13, 1, 16); r(c, shade(P.metalL, -0.12), x + 11, 13, 1, 16); r(c, shade(P.metalL, -0.06), x + 4, 13, 1, 16); });
      r(c, P.line, 15, 12, 2, 18); r(c, P.amber, 3, 30, 26, 1); r(c, P.metalD, 3, 31, 26, 1);
    },
    camera: function (c, P) { // a video camera on a tripod
      r(c, P.dark, 2, 3, 9, 7); r(c, shade(P.dark, 0.2), 2, 3, 9, 1); r(c, P.metalD, 11, 5, 3, 4); r(c, P.glow, 13, 6, 1, 2); r(c, P.dark, 4, 0, 5, 2); r(c, P.metalD, 6, 2, 1, 1); r(c, P.bad, 3, 5, 2, 2);
      r(c, P.metalD, 6, 10, 2, 5); [[5, 14], [4, 16], [3, 18], [2, 20]].forEach(function (q) { r(c, P.metalD, q[0], q[1], 2, 3); }); [[8, 14], [9, 16], [10, 18], [11, 20]].forEach(function (q) { r(c, P.metalD, q[0], q[1], 2, 3); }); r(c, P.metalD, 6, 15, 2, 7);
    },
    lamp: function (c, P) { // a studio light
      r(c, P.dark, 1, 1, 14, 9); r(c, '#fff6d8', 3, 2, 10, 7); r(c, '#ffffff', 4, 3, 8, 3); r(c, P.metalD, 7, 10, 2, 11); r(c, P.metalD, 4, 21, 8, 2); r(c, P.metalD, 3, 22, 2, 1); r(c, P.metalD, 11, 22, 2, 1);
    },
    backdrop: function (c, P) { // a paper roll hung for filming
      var b = mix(P.c5, '#ffffff', P.scheme === 'dark' ? 0.05 : 0.35);
      r(c, P.metalD, 0, 1, 32, 2); r(c, P.metalD, 0, 1, 2, 30); r(c, P.metalD, 30, 1, 2, 30); r(c, b, 3, 3, 26, 26); r(c, shade(b, 0.18), 3, 3, 26, 2); r(c, shade(b, -0.12), 3, 22, 26, 1); r(c, shade(b, 0.12), 3, 23, 26, 6);
    },
    safe: function (c, P) { r(c, P.metalD, 1, 4, 14, 18); r(c, P.metal, 2, 5, 12, 16); r(c, P.metalL, 3, 6, 10, 1); r(c, P.metalD, 6, 9, 5, 5); r(c, P.amber, 7, 10, 3, 3); r(c, P.line, 8, 11, 1, 1); r(c, P.metalL, 4, 16, 7, 1); r(c, P.metalD, 2, 22, 2, 1); r(c, P.metalD, 12, 22, 2, 1); },
    crate: function (c, P) { var k = '#c89a5e', d = shade(k, -0.25); r(c, k, 1, 3, 14, 11); r(c, shade(k, 0.2), 1, 3, 14, 3); r(c, d, 1, 6, 14, 1); r(c, P.paper, 6, 3, 3, 6); r(c, d, 3, 11, 4, 1); r(c, P.bad, 11, 10, 2, 2); },
    desk: function (c, P) {
      // the monitor's back, a rounded box; the mood light is drawn live at (3, 7)
      r(c, P.metalD, 1, 1, 9, 8); r(c, P.metal, 2, 2, 7, 6); r(c, shade(P.metal, 0.16), 2, 2, 7, 1); r(c, P.metalD, 4, 9, 3, 2); clip(c, [[1, 1], [9, 1]]);
      // the top face: light wood with a bright front edge and a little grain
      r(c, P.woodL, 0, 8, 32, 8); r(c, shade(P.woodL, 0.2), 1, 8, 30, 1); r(c, shade(P.woodL, -0.07), 3, 12, 6, 1); r(c, shade(P.woodL, -0.07), 15, 14, 7, 1);
      r(c, P.metalL, 12, 11, 9, 2); r(c, P.metalD, 12, 13, 9, 1); r(c, shade(P.metalL, 0.2), 13, 11, 7, 1);
      r(c, P.paper, 23, 9, 5, 5); r(c, P.metalL, 24, 11, 3, 1); r(c, P.metalL, 24, 13, 2, 1); r(c, P.amber, 29, 10, 2, 3); r(c, shade(P.amber, 0.3), 29, 10, 2, 1);
      r(c, shade(P.woodL, 0.3), 0, 15, 32, 1);
      // the front face: two drawers, darker wood, feet
      r(c, P.wood, 0, 16, 32, 7); r(c, shade(P.wood, -0.18), 0, 16, 32, 1);
      [2, 23].forEach(function (x) { r(c, shade(P.wood, -0.14), x, 18, 7, 4); r(c, shade(P.wood, 0.08), x + 1, 19, 5, 2); r(c, P.metalL, x + 3, 19, 1, 1); });
      r(c, P.woodD, 1, 23, 2, 1); r(c, P.woodD, 29, 23, 2, 1);
      clip(c, [[0, 8], [31, 8], [0, 22], [31, 22]]);
    },
    mkdesk: function (c, P) {
      r(c, P.metalD, 21, 1, 10, 8); r(c, P.metal, 22, 2, 8, 6); r(c, shade(P.metal, 0.16), 22, 2, 8, 1); r(c, P.metalD, 25, 9, 3, 2); clip(c, [[21, 1], [30, 1]]);
      r(c, P.wood, 0, 8, 32, 8); r(c, shade(P.wood, 0.22), 1, 8, 30, 1); r(c, shade(P.wood, -0.07), 16, 12, 4, 1);
      r(c, P.metalD, 2, 9, 12, 6); r(c, P.metal, 3, 10, 10, 4);       // the tray; papers are drawn live
      r(c, shade(P.wood, 0.3), 0, 15, 32, 1);
      r(c, P.woodD, 0, 16, 32, 7); r(c, shade(P.woodD, -0.15), 0, 16, 32, 1); r(c, shade(P.woodD, 0.14), 3, 18, 26, 4); r(c, P.woodD, 4, 19, 24, 2); r(c, P.amber, 14, 18, 4, 3);
      clip(c, [[0, 8], [31, 8], [0, 22], [31, 22]]);
    },
    chair: function (c, P) {
      var k = P.dark, hi = shade(P.dark, 0.22);
      r(c, k, 4, 1, 8, 8); r(c, hi, 5, 2, 6, 6); r(c, shade(hi, 0.18), 5, 2, 6, 1); clip(c, [[4, 1], [11, 1]]);
      r(c, k, 3, 9, 10, 3); r(c, hi, 4, 9, 8, 1); clip(c, [[3, 11], [12, 11]]);
      r(c, P.metalD, 7, 12, 2, 2); r(c, P.metalD, 4, 14, 8, 1); r(c, P.metal, 3, 14, 1, 1); r(c, P.metal, 12, 14, 1, 1);
    },
    plant: function (c, P) {
      var L = P.leaf, H = P.leafL, D = shade(P.leaf, -0.25);
      r(c, L, 5, 1, 6, 2); r(c, L, 3, 3, 10, 4); r(c, L, 2, 7, 12, 5); r(c, L, 3, 12, 10, 2);
      r(c, H, 6, 2, 3, 2); r(c, H, 4, 4, 3, 2); r(c, H, 9, 6, 3, 2); r(c, H, 3, 8, 2, 2); r(c, D, 10, 10, 3, 2); r(c, D, 5, 12, 2, 2); r(c, D, 7, 13, 2, 2);
      // the pot: a rim, a body that narrows, a darker foot
      r(c, shade(P.pot, 0.2), 3, 14, 10, 2); r(c, P.pot, 4, 16, 8, 5); r(c, shade(P.pot, 0.14), 5, 16, 2, 4); r(c, shade(P.pot, -0.25), 5, 21, 6, 1);
      clip(c, [[5, 1], [10, 1], [2, 7], [13, 7], [3, 14], [12, 14]]);
    },
    shelf: function (c, P) {
      r(c, P.woodD, 0, 0, 32, 24); r(c, P.wood, 1, 1, 30, 22); r(c, shade(P.woodL, 0.12), 0, 0, 32, 2); clip(c, [[0, 0], [31, 0]]);
      var cols = [P.c1, P.c3, P.c2, P.c5, P.c4, P.c6, P.paper];
      [1, 8, 15].forEach(function (y, i) { r(c, P.woodD, 1, y + 6, 30, 1); for (var x = 2, k = 0; x < 28; k++) { var w = 2 + ((k + i) % 2), tall = k % 3 ? 6 : 5; r(c, cols[(k + i * 3) % cols.length], x, y + 6 - tall, w, tall); x += w + 1; } });
    },
    bookcase: function (c, P, extra) { // a library shelf: books in its label's color; art() adds the name plate
      r(c, P.woodD, 0, 0, 32, 24); r(c, P.wood, 1, 1, 30, 22); r(c, shade(P.woodL, 0.12), 0, 0, 32, 2); clip(c, [[0, 0], [31, 0]]);
      var b = '#' + (String(extra || '').split('#')[1] || '8a7f6a'), cols = [b, shade(b, 0.28), shade(b, -0.22), b, P.paper, shade(b, 0.14)];
      [2, 9].forEach(function (y, i) { r(c, P.woodD, 1, y + 6, 30, 1); for (var x = 2, k = 0; x < 28; k++) { var w = 2 + ((k + i) % 2), tall = k % 4 === 3 ? 5 : 6; r(c, cols[(k + i * 2) % cols.length], x, y + 6 - tall, w, tall); r(c, shade(cols[(k + i * 2) % cols.length], -0.3), x, y + 7 - tall, w, 1); x += w + 1; } });
      r(c, shade(P.wood, -0.12), 1, 16, 30, 6); r(c, P.woodD, 1, 22, 30, 1);
    },
    chatray: function (c, P) { // a small table beside MK's desk with a tray and a speech card on it
      r(c, P.wood, 1, 9, 14, 7); r(c, shade(P.wood, 0.22), 2, 9, 12, 1); r(c, P.woodD, 1, 16, 14, 3); r(c, P.woodD, 2, 19, 2, 4); r(c, P.woodD, 12, 19, 2, 4);
      r(c, P.metalD, 2, 10, 12, 5); r(c, P.metal, 3, 11, 10, 3);
      r(c, P.paper, 3, 2, 10, 6); r(c, P.paper, 5, 8, 2, 2); r(c, P.c5, 5, 4, 6, 1); r(c, P.c5, 5, 6, 4, 1); clip(c, [[3, 2], [12, 2], [12, 7]]);
    },
    kiosk: function (c, P) { // a tool's stand: the screen takes the tool's colour and letters in art()
      r(c, P.metalD, 1, 0, 14, 13); r(c, P.screen, 2, 1, 12, 10); clip(c, [[1, 0], [14, 0], [1, 12], [14, 12]]);
      r(c, shade(P.metalL, 0.15), 2, 13, 12, 2); r(c, P.metal, 3, 15, 10, 6); r(c, shade(P.metal, 0.12), 4, 15, 2, 5); r(c, P.metalD, 2, 21, 12, 2); r(c, P.amber, 11, 17, 2, 2); clip(c, [[2, 22], [13, 22]]); },
    term: function (c, P) { r(c, P.metalD, 1, 0, 14, 12); r(c, P.screen, 2, 1, 12, 9); r(c, P.metal, 1, 12, 14, 11); r(c, P.metalL, 2, 13, 12, 3); r(c, P.metalD, 3, 18, 10, 1); r(c, P.metalD, 3, 20, 10, 1); },
    sofa: function (c, P) {
      var s = P.scheme === 'dark' ? '#7a4a62' : '#c7869f', d = shade(s, -0.2), l = shade(s, 0.2);
      r(c, d, 0, 2, 32, 8); r(c, s, 1, 3, 30, 6); r(c, l, 2, 3, 28, 1); r(c, d, 15, 3, 1, 6);
      r(c, d, 0, 7, 4, 8); r(c, d, 28, 7, 4, 8); r(c, l, 0, 7, 4, 1); r(c, l, 28, 7, 4, 1);
      r(c, s, 4, 9, 24, 5); r(c, l, 4, 9, 24, 1); r(c, d, 15, 9, 1, 5); r(c, P.amber, 6, 5, 5, 3); r(c, shade(P.amber, 0.3), 6, 5, 5, 1);
      r(c, P.woodD, 1, 15, 2, 1); r(c, P.woodD, 29, 15, 2, 1); clip(c, [[0, 2], [31, 2], [0, 14], [31, 14]]); },
    board: function (c, P) {
      r(c, P.metalD, 1, 1, 30, 12); r(c, '#fbfdff', 2, 2, 28, 10);
      r(c, P.c5, 4, 4, 10, 1); r(c, P.c3, 4, 6, 14, 1); r(c, P.c2, 4, 8, 7, 1); r(c, P.bad, 20, 4, 6, 1); r(c, P.c1, 20, 6, 8, 1); r(c, P.c4, 20, 8, 5, 1);
      r(c, P.metal, 3, 13, 26, 2); r(c, P.bad, 6, 12, 3, 1); r(c, P.c5, 10, 12, 3, 1);
    },
    chart: function (c, P) { r(c, P.woodD, 2, 1, 12, 12); r(c, P.paper, 3, 2, 10, 10); r(c, P.ea, 6, 3, 4, 2); r(c, P.metalD, 7, 5, 2, 2); r(c, P.metalD, 4, 7, 8, 1); r(c, P.pa, 3, 8, 3, 2); r(c, P.c1, 7, 8, 2, 2); r(c, P.c3, 10, 8, 3, 2); },
    tv: function (c, P) { r(c, P.dark, 0, 1, 32, 13); r(c, P.screen, 2, 2, 28, 10); r(c, P.metalD, 14, 14, 4, 2); },
    clock: function (c, P) { r(c, P.dark, 4, 2, 8, 10); r(c, P.dark, 3, 3, 10, 8); r(c, P.paper, 4, 3, 8, 8); r(c, P.paper, 5, 3, 6, 8); },
    table: function (c, P) {
      r(c, P.woodD, 0, 2, 64, 23); r(c, P.woodL, 1, 3, 62, 20); r(c, shade(P.woodL, 0.2), 2, 3, 60, 1);
      r(c, shade(P.woodL, -0.07), 8, 10, 48, 6); r(c, shade(P.ea, 0.15), 10, 11, 44, 4); r(c, shade(P.ea, 0.35), 10, 11, 44, 1);   // a runner down the middle
      r(c, P.metalL, 5, 6, 7, 2); r(c, P.metalD, 5, 8, 7, 1); r(c, P.paper, 48, 5, 5, 4); r(c, P.amber, 30, 6, 2, 2); r(c, P.c5, 56, 18, 2, 2); r(c, P.paper, 12, 17, 6, 3);
      r(c, shade(P.woodL, 0.3), 1, 23, 62, 1);
      r(c, P.wood, 0, 24, 64, 4); r(c, shade(P.wood, -0.18), 0, 24, 64, 1); r(c, P.woodD, 3, 28, 3, 3); r(c, P.woodD, 58, 28, 3, 3);
      clip(c, [[0, 2], [63, 2], [0, 27], [63, 27], [1, 2], [62, 2], [0, 3], [63, 3]]); },
    // the small boardroom's table: a round-cornered top with a runner in Pia's colour, three cups and a note
    stable: function (c, P) {
      r(c, P.woodD, 0, 2, 48, 23); r(c, P.woodL, 1, 3, 46, 20); r(c, shade(P.woodL, 0.2), 2, 3, 44, 1);
      r(c, shade(P.pa, 0.35), 8, 11, 32, 4); r(c, shade(P.pa, 0.55), 8, 11, 32, 1);
      r(c, P.paper, 6, 5, 6, 4); r(c, P.metalL, 7, 6, 4, 1); r(c, P.paper, 36, 5, 6, 4); r(c, P.metalL, 37, 6, 4, 1);
      r(c, P.amber, 14, 6, 2, 2); r(c, P.c5, 32, 6, 2, 2); r(c, P.good, 27, 18, 2, 2); r(c, P.paper, 20, 17, 5, 4);
      r(c, shade(P.woodL, 0.3), 1, 23, 46, 1);
      r(c, P.wood, 0, 24, 48, 4); r(c, shade(P.wood, -0.18), 0, 24, 48, 1); r(c, P.woodD, 3, 28, 3, 3); r(c, P.woodD, 42, 28, 3, 3);
      clip(c, [[0, 2], [47, 2], [0, 27], [47, 27], [1, 2], [46, 2], [0, 3], [47, 3]]); },
    agenda: function (c, P) { r(c, P.dark, 0, 1, 48, 13); r(c, P.screen, 2, 2, 44, 10); r(c, P.metalD, 21, 14, 6, 2); }, // the words are drawn live
    rack: function (c, P) { r(c, P.dark, 1, 0, 14, 31); r(c, shade(P.dark, 0.14), 2, 1, 12, 29); for (var y = 3; y < 28; y += 5) r(c, P.metalD, 3, y, 10, 3); r(c, P.metalD, 2, 30, 12, 1); },
    cooler: function (c, P) { r(c, '#7cc4f2', 4, 0, 8, 9); r(c, '#a8dcff', 5, 1, 2, 6); clip(c, [[4, 0], [11, 0]]); r(c, P.metalL, 3, 9, 10, 14); r(c, P.metal, 3, 9, 10, 2); r(c, P.bad, 5, 13, 2, 2); r(c, P.c5, 9, 13, 2, 2); r(c, P.metalD, 4, 18, 8, 3); },
    cab: function (c, P) { r(c, P.metalD, 1, 0, 14, 23); r(c, P.metal, 2, 1, 12, 21); r(c, P.metalL, 2, 1, 12, 2); clip(c, [[1, 0], [14, 0]]); for (var i = 0; i < 3; i++) { r(c, P.metalD, 2, 7 + i * 7, 12, 1); r(c, P.metalL, 6, 3 + i * 7, 4, 1); r(c, P.paper, 4, 4 + i * 7, 8, 1); } },
    tree: function (c, P) {
      r(c, P.leaf, 7, 1, 2, 3); r(c, P.leaf, 5, 4, 6, 4); r(c, P.leaf, 4, 8, 8, 4); r(c, P.leaf, 3, 12, 10, 4); r(c, P.leaf, 2, 16, 12, 2);
      r(c, P.leafL, 7, 4, 1, 2); r(c, P.leafL, 5, 9, 2, 1); r(c, P.leafL, 4, 13, 2, 1); r(c, P.woodD, 7, 18, 2, 2); r(c, P.bad, 4, 20, 8, 3); r(c, shade(P.bad, 0.25), 4, 20, 8, 1); r(c, P.amber, 7, 0, 2, 1);
    },
    phone: function (c, P) { r(c, P.woodD, 1, 4, 14, 9); r(c, P.wood, 2, 5, 12, 7); r(c, P.dark, 3, 5, 6, 4); r(c, P.metalD, 4, 6, 4, 2); r(c, P.paper, 10, 6, 3, 4); r(c, P.woodD, 2, 13, 2, 2); r(c, P.woodD, 12, 13, 2, 2); }
  };

  /* ---------- the map ---------- */
  /**
   * The floor plan with R rows of desks: four rooms across the top (Pia's, Sloane's, the small and the large
   * boardroom), an open floor of eight desk columns (one spare desk at least: Help wanted), and the
   * records room, MK's desk and the Hanger's bay door below it, and the library along the bottom.
   * X wall, w wall face, d door, p/e office carpets, s/b boardroom carpets, r records floor,
   * l library carpet, H bay door, . wood floor. The lift stands in the wall (row 8) at LIFTX.
   */
  var LIBDOOR = 11;
  function buildMap(R) {
    var w = 28, h = 20 + 3 * R, t = [], x, y, lamps = [];
    for (y = 0; y < h; y++) { t.push([]); for (x = 0; x < w; x++) t[y].push(y === 0 || y === h - 1 || x === 0 || x === w - 1 ? 'X' : '.'); }
    var wall = function (x) { return x === 7 || x === 14 || x === 20; };
    for (x = 1; x < w - 1; x++) t[1][x] = wall(x) ? 'X' : 'w';
    for (y = 2; y <= 7; y++) for (x = 1; x < w - 1; x++) t[y][x] = wall(x) ? 'X' : x < 7 ? 'p' : x < 14 ? 'e' : x < 20 ? 's' : 'b';
    for (x = 1; x < w - 1; x++) t[8][x] = x === 3 || x === 12 || x === 17 || x === 24 ? 'd' : 'X';
    var ry = 10 + 3 * R;
    for (x = 1; x <= 9; x++) t[ry][x] = x === 4 ? 'd' : 'X';
    for (y = ry + 1; y <= ry + 3; y++) { t[y][9] = 'X'; for (x = 1; x <= 8; x++) t[y][x] = 'r'; }
    t[ry + 1][w - 1] = 'H'; t[ry + 2][w - 1] = 'H';
    var ly = ry + 4; // the wall between the front desk and the library, with its door
    for (x = 1; x < w - 1; x++) { t[ly][x] = x === LIBDOOR ? 'd' : 'X'; for (y = ly + 1; y < h - 1; y++) t[y][x] = 'l'; }
    t[7][LIFTX + 1] = 'X'; // the lift shaft, in the wall between Sloane's office and the small boardroom
    [3, 9, 15, 21].forEach(function (x) { lamps.push([x * T + 8, 9 * T + 8, 30], [x * T + 8, (12 + 3 * (R - 1)) * T + 8, 30]); }); [[3.5, 4.5], [10.5, 4.5], [17.5, 4.5], [24, 4.5]].forEach(function (p) { lamps.push([p[0] * T, p[1] * T, 40]); });
    return { w: w, h: h, t: t, R: R, ry: ry, ly: ly, lobby: true, dy: 10, tick: [4, 8], lift: [LIFTX, 8], start: [13, ry + 1], lamps: lamps, windows: [3, 4, 12, 15, 19, 22, 25] };
  }
  var LIFTX = 14, COLS = 6; // COLS: desk columns on a floor above the lobby
  /**
   * A floor above the lobby, with R rows of desks: its front room and a lounge along the top, the lift in the wall
   * between them, a corridor, the desks, and a strip for a few things along the south wall.
   * t the front room's carpet, k the lounge's.
   */
  function buildFloor(R) {
    var w = 22, h = 10 + 3 * R, t = [], x, y, lamps = [];
    for (y = 0; y < h; y++) { t.push([]); for (x = 0; x < w; x++) t[y].push(y === 0 || y === h - 1 || x === 0 || x === w - 1 ? 'X' : '.'); }
    for (x = 1; x < w - 1; x++) { t[1][x] = x === 12 ? 'X' : 'w'; for (y = 2; y <= 5; y++) t[y][x] = x === 12 ? 'X' : x < 12 ? 't' : 'k'; t[6][x] = x === 2 || x === 16 ? 'd' : 'X'; }
    t[5][13] = 'X'; // the lift shaft
    [3, 10, 17].forEach(function (x) { lamps.push([x * T + 8, 7 * T + 8, 30], [x * T + 8, (10 + 3 * (R - 1)) * T + 8, 30]); }); [[6, 4], [17, 4]].forEach(function (p) { lamps.push([p[0] * T, p[1] * T, 40]); });
    return { w: w, h: h, t: t, R: R, ry: h, ly: h, lobby: false, dy: 8, tick: [4, 6], lift: [12, 6], start: [12, 7], lamps: lamps, windows: [2, 5, 8, 14, 18] };
  }

  /* ---------- the world ---------- */
  var W = null;

  function palette() {
    var dark = window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches, P = Object.assign({}, dark ? PAL.dark : PAL.light);
    P.scheme = dark ? 'dark' : 'light';
    for (var i = 1; i <= 6; i++) P['c' + i] = cssVar('--c' + i, '#888888');
    P.pa = cssVar('--pa', '#c93a72'); P.ea = cssVar('--ea', '#0b8580'); // shirts; the offices' carpets are cpa and cea
    return P;
  }
  var PLATED = { desk: 1, deskopen: 1, kiosk: 1, bookcase: 1 };
  /** A cached drawing of one object (and, for desks, its nameplate). */
  function art(kind, extra) {
    var key = kind + '|' + (extra || '') + '|' + W.P.scheme, cv = W.art[key];
    if (cv) return cv;
    var a = ART[kind]; cv = canvas(a[0], a[1]); var c = cv.getContext('2d');
    DRAW[kind](c, W.P, extra);
    outline(cv, W.P.line);
    if (extra && kind === 'kiosk') { // extra is LETTERS#colour
      var kx = extra.split('#'), kl = kx[0].slice(0, 2), kc = '#' + (kx[1] || '5b5bd6');
      r(c, kc, 2, 1, 12, 10); r(c, shade(kc, 0.35), 2, 1, 12, 2); r(c, shade(kc, -0.3), 2, 9, 12, 2);
      text(c, kl, 8 - kl.length * 2, 4, '#ffffff');
    }
    if (extra && kind === 'bookcase') { var bn = extra.split('#')[0], bw = bn.length * 4 - 1, bx = Math.floor((32 - bw) / 2); if (bn) { r(c, W.P.paper, Math.max(0, bx - 1), 16, Math.min(32, bw + 2), 7); r(c, W.P.line, Math.max(0, bx - 1), 22, Math.min(32, bw + 2), 1); text(c, bn, bx, 17, W.P.line); } }
    if (extra && (kind === 'desk' || kind === 'deskopen')) { // extra is NAME~state~maker
      var dx = extra.split('~'), dn = dx[0], wv = dn.length * 4 + 1, x = Math.round(16 - wv / 2), mk = MADE[dx[2]];
      r(c, plateTone(dx[1]), x - 1, 17, wv + 1, 6); r(c, '#1b2133', x - 1, 23, wv + 1, 1); text(c, dn, x + 1, 18, '#1b2133');
      if (mk) { r(c, W.P.line, 23, 0, 8, 9); r(c, mk[1], 24, 1, 6, 7); r(c, W.P.scheme === 'dark' && dx[2] === 'grok' ? '#59617a' : shade(mk[1], 0.25), 24, 1, 6, 1); text(c, mk[0], 26, 2, '#ffffff'); r(c, W.P.line, 26, 9, 2, 1); }
      if (dx[1] === 'building') { r(c, '#f08a24', 25, 10, 1, 1); r(c, '#f08a24', 24, 11, 3, 2); r(c, '#ffffff', 24, 12, 3, 1); r(c, '#f08a24', 23, 13, 5, 1); r(c, '#1b2133', 23, 14, 5, 1); }
      if (dx[1] === 'test') { r(c, '#ffffff', 25, 10, 1, 2); r(c, '#2f6fe0', 24, 12, 3, 1); r(c, '#2f6fe0', 23, 13, 5, 2); r(c, '#a9c8ff', 24, 13, 1, 1); }
    }
    W.art[key] = cv;
    return cv;
  }
  function specFor(t, PP) {
    var P0 = PP || W.P, h = hash(t.code), s = t.sprite || {}, voice = t.voice;
    var styles = voice === 'female' ? ['long', 'tail', 'long', 'short'] : voice === 'male' ? ['short', 'short', 'cap'] : ['short', 'long', 'tail', 'short'];
    var shirt = t.code === 'pa' ? P0.pa : t.code === 'ea' ? P0.ea : P0['c' + (Number(t.color) || (1 + h % 6))] || P0.c1;
    return { skin: s.skin || SKIN[h % SKIN.length], hair: s.hair || HAIR[(h >>> 4) % HAIR.length], style: s.style || STYLE[t.code] || styles[(h >>> 8) % styles.length],
      shirt: s.shirt || shirt, pants: s.pants || P0.pants, acc: s.acc != null ? s.acc : (ACC[t.code] || '') };
  }

  /** The library as app.js hands it over: shelves with a name, a color and a count, and a few totals. */
  function libraryNow() { var l = null; try { l = W.api.library ? W.api.library() : null; } catch (e) { l = null; } return Object.assign({ ready: false, shelves: [], today: 0, quiet: 0, total: 0, courses: 0, topics: 0, fresh: '' }, l || {}); }
  /** A shelf's color as the office shows it: six from the palette, then Pia's and Sloane's. */
  function shelfTone(n) { var c = n === 7 ? W.P.pa : n === 8 ? W.P.ea : W.P['c' + n]; return /^#[0-9a-f]{6}$/i.test(c || '') ? c : '#8a7f6a'; }
  /** A shelf's name plate: as many whole words as fit in eight letters. */
  function shelfPlate(name) {
    var w = String(name || '').toUpperCase().replace(/[^A-Z0-9+ ]/g, ' ').split(/\s+/).filter(Boolean), out = '';
    for (var i = 0; i < w.length; i++) { if ((out ? out + ' ' + w[i] : w[i]).length > 8) break; out = out ? out + ' ' + w[i] : w[i]; }
    return out || (w[0] || '').slice(0, 8);
  }
  /* ---------- the building: floors and the lift (WORLD.md §20) ---------- */
  /** The floors, lowest first, as app.js hands them over; an office without any is one lobby. */
  function floorsNow() { var l = []; try { l = W.api.floors ? W.api.floors() : []; } catch (e) { l = []; } return l.length ? l : [{ key: 'lobby', level: 1, name: 'Office', short: 'LOBBY', room: '', look: 'lobby', color: 1, desks: 1, blurb: '' }]; }
  function floorBy(k) { return floorsNow().filter(function (f) { return f.key === k; })[0] || null; }
  function lobbyKey() { var l = floorsNow(); return (l.filter(function (f) { return f.look === 'lobby'; })[0] || l[0]).key; }
  function floorHere() { return floorBy(W.floor) || floorBy(lobbyKey()); }
  function peopleOn(k) { return (W.all || []).filter(function (a) { return a.floor === k; }); }
  function floorTitle(f) { return f.level + ' ' + f.short.toUpperCase().replace(/[^A-Z0-9+ ]/g, ''); }
  function saveSpot() { try { localStorage.setItem('mkc-world-pos', JSON.stringify([W.me.tx, W.me.ty, W.me.dir])); localStorage.setItem('mkc-world-floor', W.floor); } catch (e) { /* this device only */ } }
  /** The bodies on this floor: everyone standing or sitting here, without who is inside the lift. */
  function bodies() { return W.bots.filter(function (a) { return !a.out; }); }
  function liftTiles() { return [].concat.apply([], objectById('lift').map(tilesOf)); }
  /** Someone from another floor steps out of the lift. */
  function enter(a) { if (!a.here && W.bots.indexOf(a) < 0) { a.tx = W.map.lift[0]; a.ty = W.map.lift[1] + 1; a.px = a.tx * T; a.py = a.ty * T; a.seated = false; a.dir = 0; a.out = false; W.bots.push(a); } return a; }
  /** Land on a floor: its plan is laid out, everyone there is at their desk, and MK steps out of the lift. */
  function land(k) {
    if (W.dialog) endTalk();
    W.pending = null; W.queued = null; W.target = null; W.held = null; W.keysDown = []; W.floor = k; W.sig = ''; W.room = ''; W.arrive = true; W.boxSet = false;
    sync(); saveSpot(); fit();
    var f = floorHere(), n = peopleOn(f.key).length, o = W.objs.filter(function (x) { return x.spare; }).length; W.room = roomOf(W.me.tx, W.me.ty); banner(floorTitle(f));
    say(f.level + ' ' + f.name, n + (n === 1 ? ' person sits' : ' people sit') + ' here and ' + o + (o === 1 ? ' desk is' : ' desks are') + ' open. Tap a desk, or walk with ' + (W.full ? 'the arrow keys.' : 'the pad.'), '');
    if (W.api.onFloor) W.api.onFloor(k);
  }
  /**
   * The ride, for the World and the Office layout alike (WORLD.md §20): the doors close, the car passes the floors on
   * the way, the doors open. d.k is how far the doors are shut (0 to 1), d.pos where the car is, counted in floors.
   * It never blocks: another floor pressed on the way turns the same car around, and rideSkip() ends it at once.
   */
  var CLOSE = 170, OPEN = 200; // ms for the doors
  function rideNew(list, from, to) { return { list: list, pos: from, from: from, to: to, k: 0, step: 'close', last: performance.now(), per: ridePer(to - from) }; }
  /** ms for each floor passed: 230 for one floor, 60 more for each floor after it. */
  function ridePer(n) { n = Math.abs(n) || 1; return (170 + 60 * n) / n; }
  /** Send the car somewhere else, from wherever it is. */
  function rideTurn(d, to) { d.to = to; d.per = ridePer(to - d.pos); if (d.step !== 'ride') d.step = 'close'; }
  /** One step on: 'there' once, when the car stands at its floor with the doors shut; 'done' when they are open. */
  function rideStep(d, now) {
    var dt = Math.max(0, Math.min(200, now - d.last)); d.last = now;
    if (d.step === 'close') { d.k = Math.min(1, d.k + dt / CLOSE); if (d.k >= 1) d.step = 'ride'; return ''; }
    if (d.step === 'ride') {
      var left = d.to - d.pos, go = dt / d.per;
      if (Math.abs(left) > go) { d.pos += left < 0 ? -go : go; return ''; }
      d.pos = d.to; d.step = 'open'; return 'there';
    }
    d.k = Math.max(0, d.k - dt / OPEN); return d.k <= 0 ? 'done' : '';
  }
  /** Inside the lift: two steel doors with a window each, the floors going by, the number over the doors, MK from behind. */
  function drawRide(c, P, vw, vh, d, sheet) {
    var w = Math.ceil(vw / 2 * d.k), up = d.to > d.pos || (d.to === d.pos && d.to >= d.from); if (w <= 0) return;
    var ww = Math.max(10, Math.min(26, Math.round(vw / 9))), wh = Math.round(vh * 0.42), wy = Math.round(vh * 0.3);
    [[w - vw / 2, 1], [vw - w, -1]].forEach(function (q) {
      var x = Math.floor(q[0]), pw = Math.ceil(vw / 2), wx = x + Math.round((pw - ww) / 2);
      r(c, P.metal, x, 0, pw, vh); for (var y = 6; y < vh; y += 12) r(c, shade(P.metal, 0.1), x, y, pw, 1);
      r(c, P.metalL, q[1] > 0 ? x + pw - 3 : x, 0, 3, vh); r(c, P.line, q[1] > 0 ? x + pw - 1 : x, 0, 1, vh);
      // the window: each floor in its own colour, a dark slab between two floors
      r(c, P.line, wx - 2, wy - 2, ww + 4, wh + 4); r(c, P.metalD, wx - 1, wy - 1, ww + 2, wh + 2);
      c.save(); c.beginPath(); c.rect(wx, wy, ww, wh); c.clip(); r(c, P.dark, wx, wy, ww, wh);
      d.list.forEach(function (f, i) {
        var y0 = Math.round(wy + (d.pos - i) * wh), b = P['c' + f.color] || P.metal;
        if (y0 > wy + wh || y0 + wh < wy) return;
        r(c, mix(b, '#ffffff', P.scheme === 'dark' ? 0.12 : 0.5), wx, y0 + 4, ww, wh - 8); r(c, mix(b, '#ffffff', 0.72), wx, y0 + 4, ww, 3);
        r(c, P.woodL, wx, y0 + wh - 8, ww, 4); r(c, P.line, wx, y0 + wh - 4, ww, 4); r(c, P.line, wx, y0, ww, 4);
        var n = String(f.level); text(c, n, wx + Math.round((ww - n.length * 4 + 1) / 2), y0 + Math.round(wh / 2) - 3, P.line);
      });
      c.restore(); r(c, 'rgba(255,255,255,.35)', wx + 1, wy, 2, wh);
    });
    if (d.k < 1) return;
    var f = d.list[Math.max(0, Math.min(d.list.length - 1, Math.round(d.pos)))], num = String(f.level), nm = floorTitle(f).slice(num.length + 1), tw = Math.max(nm.length * 4 - 1, 30) + 12, x0 = Math.round((vw - tw) / 2), h0 = Math.max(2, Math.round(vh * 0.07));
    r(c, P.line, x0 - 1, h0 - 1, tw + 2, 28); r(c, P.dark, x0, h0, tw, 26); r(c, shade(P.dark, 0.25), x0, h0, tw, 1);
    big(c, num, Math.round(vw / 2 - num.length * 6 + 1) + 5, h0 + 3, P.amber, 3);
    var ax = Math.round(vw / 2) - 11, ay = h0 + 7, k; for (k = 0; k < 4; k++) r(c, P.amber, ax + 3 - k, up ? ay + k : ay + 6 - k, 1 + 2 * k, 1);
    r(c, P.amber, ax + 2, up ? ay + 4 : ay, 3, 3); text(c, nm, Math.round((vw - nm.length * 4 + 1) / 2), h0 + 19, P.amber);
    if (sheet) { var mw = T * 2, mh = PH * 2, my = vh - mh + 4; if (my > wy + wh - 26) c.drawImage(sheet, 0, PH, T, PH, Math.round(vw / 2 - mw / 2), my, mw, mh); }
  }
  /** The 3x5 letters, k times as large. */
  function big(c, s, x, y, col, k) { c.fillStyle = col; for (var i = 0; i < s.length; i++) { var g = FONT[s[i]] || FONT[' ']; for (var q = 0; q < 15; q++) if (g[q] === '1') c.fillRect(x + (i * 4 + q % 3) * k, y + ((q / 3) | 0) * k, k, k); } }
  /** Ride to a floor. Instant under reduced motion. then() runs once MK is out; a new floor pressed on the way drops it. */
  function goFloor(k, then) {
    var f = floorBy(k); if (!f) return;
    if (W.scene) { mailSkip(); return; }
    if (W.menuOn) menu(false);
    var all = floorsNow(), at = all.indexOf(f), d = W.ride;
    if (k === W.floor && (!d || d.step === 'open')) { banner(floorTitle(f)); if (d) d.then = null; if (then) then(); else if (W.quick) draw(performance.now()); return; }
    buzz();
    if (W.quick || !W.on || document.hidden || W.visible === false) { W.ride = null; if (k !== W.floor) land(k); updateFloors(); if (then) then(); return; }
    if (W.dialog) endTalk();
    W.me.path = []; W.held = null; W.queued = null; W.pending = null;
    if (d) rideTurn(d, at); else W.ride = d = rideNew(all, all.indexOf(floorHere()), at);
    d.key = k; d.then = then;
    updateFloors(); kick();
  }
  function rideTick(now) {
    var d = W.ride; if (!d) return;
    var ev = rideStep(d, now);
    if (ev === 'there') { if (d.key !== W.floor) land(d.key); d.last = performance.now(); } // the time it takes to lay out the floor is not the doors'
    else if (ev === 'done') rideSkip();
  }
  /** End the ride now: MK is on the floor he pressed, and what he wanted there happens. A tap or a key does this. */
  function rideSkip() { var d = W.ride; if (!d) return; W.ride = null; if (d.key !== W.floor) land(d.key); updateFloors(); if (d.then) d.then(); }
  /** The lift's talk: a button for every other floor, the next one up first. */
  function liftAt() {
    var here = floorHere(), all = floorsNow(), i = all.map(function (f) { return f.key; }).indexOf(here.key), rest = all.slice(i + 1).concat(all.slice(0, i));
    say('Lift', 'You are on floor ' + here.level + ', ' + here.name + '. ' + (rest.length ? 'Where to?' : 'This is the only floor.'), '');
    W.dialog = 'lift';
    choices(rest.map(function (f) { return { label: f.level + ' ' + f.name, icon: f.level > here.level ? 'chevU' : 'chevD', fn: function () { endTalk(); goFloor(f.key); } }; })
      .concat([{ label: 'All floors at once', icon: 'layers', fn: function () { cutaway(); } }, { label: 'Close', icon: 'x', fn: function () { endTalk(); showFacing(); } }]));
    if (W.quick) draw(performance.now());
  }
  /** One floor up (1) or down (-1), for the keys; pressed again on the way, one floor further. */
  function stepFloor(n) { var all = floorsNow(), i = all.map(function (f) { return f.key; }).indexOf(W.ride ? W.ride.key : W.floor), f = all[i + n]; if (f) goFloor(f.key); else banner(n > 0 ? 'TOP FLOOR' : 'GROUND FLOOR'); }
  /** Do something with a person wherever they sit: ride to their floor first when it is another one. */
  function toPerson(a, fn) { if (!a) return; if (a.floor === W.floor && !W.ride) { fn(a); return; } goFloor(a.floor, function () { fn(W.byCode[a.code]); }); }
  /** Every floor at once, cut open like a doll's house: app.js shows it in the World's place. */
  function cutaway() { if (W.ride) rideSkip(); if (W.menuOn) menu(false); if (W.dialog) endTalk(); if (W.api.cutaway) W.api.cutaway(); }
  /** The floor buttons over the screen (app.js draws them; the same ones top the Office layout). */
  function updateFloors() { if (W.floorBar && W.api.floorBar) W.api.floorBar(W.floorBar, W.ride ? W.ride.key : W.floor, function (k) { if (k === '*') { cutaway(); return; } goFloor(k); W.cv.focus({ preventScroll: true }); }); }

  function add(id, kind, x, y, w, h, o) { var ob = Object.assign({ id: id, kind: kind, x: x, y: y, w: w || 1, h: h || 1, solid: true }, o || {}); W.objs.push(ob); return ob; }
  function addLift() { add('lift', 'lift', W.map.lift[0], W.map.lift[1], 2, 1, { wall: true, label: 'Lift', hint: 'A rides to another floor.' }); }
  /** A nameplate with how its owner stands and what runs it, and an open desk. */
  function plateOf(t) { return plate(t.name) + '~' + (t.stand || t.status || 'active') + '~' + (t.made || ''); }
  function openDesk(k, F, x, y) { return add('desk-open' + k, 'deskopen', x, y, 2, 1, { open: 'hire:' + F.key, spare: true, label: 'Open desk', hint: 'Nobody sits here yet. A opens the hiring desk for floor ' + F.level + ', ' + F.name + '.', plate: 'OPEN~open~' }); }
  /** Lay out the floor MK is on for the current team: seats, desks and the objects. Bots keep their sheets. */
  function relayout(everyone) {
    if (!floorBy(W.floor)) W.floor = lobbyKey();
    var F = floorHere(), team = everyone.filter(function (t) { return (t.floor || lobbyKey()) === F.key; });
    if (F.look !== 'lobby') { layFloor(F, team, everyone); return; }
    var leads = team.filter(function (t) { return t.code === 'pa' || t.code === 'ea'; });
    var bots = team.filter(function (t) { return t.code !== 'pa' && t.code !== 'ea'; });
    var paT = bots.filter(function (t) { return t.lead === 'pa'; }), eaT = bots.filter(function (t) { return t.lead !== 'pa'; });
    // Each team keeps its own columns, Pia's on the left; enough rows that both fit with one spare desk.
    var rows = 1; while (Math.ceil(paT.length / rows) + Math.ceil((eaT.length + 1) / rows) > 8 || rows * 8 < F.desks) rows++;
    var cpa = Math.ceil(paT.length / rows), leadName = function (k) { var l = leads.filter(function (x) { return x.code === k; })[0]; return l ? plate(l.name) : ''; };
    var m = W.map = buildMap(rows), objs = W.objs = [], seats = {};
    W.rugs = [{ base: W.P.cpa, edge: shade(W.P.cpaD, -0.18), c0: 0, c1: cpa, name: 'TEAM ' + leadName('pa') }, { base: W.P.cea, edge: shade(W.P.ceaD, -0.18), c0: cpa, c1: 8, name: 'TEAM ' + leadName('ea') }].filter(function (g) { return g.c1 > g.c0; });
    W.met = W.met || {};
    addLift();
    // Pia's office
    add('shelf', 'shelf', 1, 2, 2, 1, { open: 'tools', label: 'Tool shelf', hint: '' });
    add('plan', 'term', 5, 2, 1, 1, { open: 'plan', label: 'Mission Control', hint: "Pia's plan, habits and money. A opens it." });
    add('plant-p', 'plant', 6, 2);
    add('sofa', 'sofa', 5, 6, 2, 1, { label: 'Sofa', hint: 'Somewhere to think.' });
    // Sloane's office
    add('todos', 'board', 8, 1, 2, 1, { wall: true, open: 'todos', label: 'To-dos', hint: 'Your to-do list. A opens it.' });
    add('clock', 'clock', 10, 1, 1, 1, { wall: true, label: 'Clock', hint: 'Eastern time.' });
    add('org', 'chart', 11, 1, 1, 1, { wall: true, open: 'org', label: 'Team chart', hint: 'Who reports to whom. A opens it.' });
    add('plant-e', 'plant', 13, 2);
    // the small boardroom: four seats round a table, and MK's in the middle of the near side
    add('agenda', 'agenda', 16, 1, 3, 1, { wall: true, open: 'sync', label: 'Daily sync', hint: 'Pia and Sloane meet here each weekday morning. A opens it.' });
    add('stable', 'stable', 16, 4, 3, 2, { open: 'sync', label: 'Small boardroom', hint: 'Meetings of three or four, and the daily sync.' });
    // the large boardroom: twelve seats, and standing room for the rest of the team
    add('hub', 'tv', 23, 1, 2, 1, { wall: true, open: 'hub', label: 'Live activity', hint: "The team's feed and run board. A opens it." });
    add('table', 'table', 22, 4, 4, 2, { open: 'hub', label: 'Large boardroom', hint: 'Meetings of five or more. Two assistants meet at a desk instead.' });
    add('plant-b1', 'plant', 21, 2); add('plant-b2', 'plant', 26, 2);
    var spot = function (x, y, dir, sit) { return { x: x, y: y, dir: dir, sit: sit !== false }; };
    W.halls = {
      small: [spot(16, 3, 0), spot(18, 3, 0), spot(16, 6, 1), spot(18, 6, 1), spot(17, 6, 1)], // the last one is MK's
      large: [spot(22, 3, 0), spot(25, 3, 0), spot(22, 6, 1), spot(25, 6, 1), spot(21, 4, 3), spot(26, 4, 2), spot(23, 3, 0), spot(24, 3, 0), spot(23, 6, 1), spot(24, 6, 1), spot(21, 5, 3), spot(26, 5, 2)],
      stand: [spot(22, 7, 1, false), spot(23, 7, 1, false), spot(25, 7, 1, false), spot(26, 7, 1, false), spot(21, 7, 1, false), spot(22, 2, 0, false), spot(25, 2, 0, false), spot(23, 2, 0, false), spot(24, 2, 0, false)]
    };
    W.meet = W.halls.small.concat(W.halls.large, W.halls.stand); W.gath = {}; W.laid = true;
    W.halls.small.concat(W.halls.large).forEach(function (s, k) { s.chair = add('mchair' + k, 'chair', s.x, s.y, 1, 1, { solid: false, decor: true, seat: s }); });
    // leads' desks
    [['pa', 3, 4], ['ea', 10, 4]].forEach(function (d) {
      var t = leads.filter(function (x) { return x.code === d[0]; })[0];
      var desk = add('desk-' + d[0], 'desk', d[1], d[2], 2, 1, { owner: d[0], plate: t ? plateOf(t) : '' });
      seats[d[0]] = { x: d[1], y: d[2] - 1, ox: 8, desk: desk };
      add('chair-' + d[0], 'chair', d[1], d[2] - 1, 1, 1, { solid: false, decor: true });
    });
    // the open floor: desks in rows of eight, Pia's team first
    var slots = [];
    for (var col = 0; col < 8; col++) for (var row = 0; row < m.R; row++) slots.push({ x: 2 + col * 3, y: 11 + row * 3, t: (col < cpa ? paT : eaT).shift() });
    slots.forEach(function (s, k) {
      var t = s.t;
      var desk = t ? add('desk-' + t.code, 'desk', s.x, s.y, 2, 1, { owner: t.code, plate: plateOf(t) }) : openDesk(k, F, s.x, s.y);
      if (t) seats[t.code] = { x: s.x, y: s.y - 1, ox: 8, desk: desk };
      add('chair-' + k, 'chair', s.x, s.y - 1, 1, 1, { solid: false, decor: true });
    });
    add('cooler', 'cooler', 26, 9, 1, 1, { label: 'Water cooler', hint: 'Bots take a break here between runs.' });
    add('log', 'rack', 26, 11, 1, 2, { open: 'log', label: 'Server rack', hint: 'The Checks board: what did not land, who went quiet. A opens it.' });
    if (etMonth() === 12) add('tree', 'tree', 1, 9, 1, 1, { label: 'Holiday tree', hint: 'Up for December.' }); else add('plant-f', 'plant', 1, 9);
    // the records room
    var ry = m.ry;
    [1, 2, 3, 5, 6, 7].forEach(function (x) { add('cabinet', 'cab', x, ry + 1, 1, 1, { label: 'Email accounts', hint: '' }); });
    add('phones', 'phone', 8, ry + 3, 1, 1, { label: 'Phones (Quo)', hint: '' });
    add('plant-r', 'plant', 1, ry + 3);
    // MK's desk, the Hanger and a plant
    add('tray', 'mkdesk', 13, ry + 2, 2, 1, { open: 'tray', label: 'Needs you', hint: '' });
    add('mkchair', 'chair', 13, ry + 3, 1, 1, { solid: false, decor: true });
    add('hanger', null, m.w - 1, ry + 1, 1, 2, { wall: true, solid: false, open: 'hanger', label: 'The Hanger', hint: 'The rule book, finds and the gate. A opens it.' });
    add('plant-h', 'plant', m.w - 2, ry + 3);
    // the tool kiosks along the south wall: MKP's first, a gap, then JTG's (the rest are on the Tools sheet)
    var tools = W.api.tools ? W.api.tools() : [], kx = 15, lastGroup = '';
    tools.forEach(function (t) {
      if (lastGroup && t.group !== lastGroup) kx++;
      lastGroup = t.group;
      if (kx > m.w - 3) return;
      add('tool-' + t.key, 'kiosk', kx++, ry + 3, 1, 1, { tool: t, label: t.name, hint: t.blurb, plate: t.letters + t.color });
    });
    // today's chats, on a small table beside MK's desk
    add('chats', 'chatray', 12, ry + 2, 1, 1, { open: 'library:today', label: "Today's chats", hint: '' });
    // the library: a bookcase per shelf along its top wall, five left of the door and up to six right of it, then
    // Studies; a reading table with what went quiet. More shelves than cases are on the Library sheet.
    var ly = m.ly + 1, lib = libraryNow(), P2 = W.P;
    [1, 3, 5, 7, 9, 12, 14, 16, 18, 20, 22].forEach(function (x, i) {
      var l = lib.shelves[i];
      add('book' + i, 'bookcase', x, ly, 2, 1, l ? { shelf: l.id, open: 'library:' + l.id, label: l.name, hint: '', plate: shelfPlate(l.name) + shelfTone(l.color) }
        : { open: 'library', label: 'An empty shelf', hint: 'Room for another label. A opens the library.', plate: '' });
    });
    add('studies', 'bookcase', 25, ly, 2, 1, { open: 'library:studies', label: 'Studies', hint: '', plate: 'STUDIES' + P2.ea });
    add('plant-l', 'plant', 24, ly); add('plant-l2', 'plant', 1, ly + 3);
    add('readtable', 'stable', 16, ly + 2, 3, 2, { open: 'library:quiet', label: 'Reading table', hint: '' });
    add('libsofa', 'sofa', 4, ly + 3, 2, 1, { label: 'Reading sofa', hint: 'A quiet corner to think.' });
    settle(everyone, seats);
  }
  /**
   * A floor above the lobby. The front room's things follow the floor's look (LOOKSET); a new floor with look "plain"
   * needs no code. Desks fill outward from the lift; what is left up to the floor's desk count is open, with one open at least.
   */
  function layFloor(F, team, everyone) {
    var rows = Math.max(2, Math.ceil(Math.max(F.desks, team.length + 1) / COLS)), m = W.map = buildFloor(rows), seats = {}, tone = W.P['c' + F.color] || W.P.c1;
    W.objs = []; W.met = W.met || {}; W.halls = { small: [], large: [], stand: [] }; W.meet = []; W.gath = {}; W.laid = true;
    W.tone = tintOf(tone);
    W.rugs = [{ base: W.tone.rug, edge: W.tone.edge, c0: 0, c1: COLS, name: floorTitle(F).replace(/^\d+ /, 'FLOOR ' + F.level + ' ') }];
    addLift();
    add('fboard', 'agenda', 9, 1, 3, 1, { wall: true, open: 'floors:' + F.key, label: 'Floor ' + F.level + ' board', hint: '' });
    (LOOKSET[F.look] || LOOKSET.plain)(F);
    // the lounge
    add('loungesofa', 'sofa', 14, 3, 2, 1, { label: 'Lounge', hint: 'A quiet spot between runs.' });
    add('cooler', 'cooler', 20, 2, 1, 1, { label: 'Water cooler', hint: 'Bots take a break here between runs.' });
    add('hub2', 'tv', 16, 1, 2, 1, { wall: true, open: 'hub', label: 'Live activity', hint: "The whole team's feed and run board. A opens it." });
    add('plant-k', 'plant', 20, 5); add('plant-k2', 'plant', 13, 2);
    // the desks
    // the desks nearest the lift fill first, so a phone shows the team as the doors open
    var cells = [], list = team.slice(), near = [2, 1, 0, 0, 1, 2];
    for (var row = 0; row < rows; row++) for (var col = 0; col < COLS; col++) cells.push([col >= 2 && col <= 4 ? 0 : 1, row, near[col], col]);
    cells.sort(function (a, b) { return a[0] - b[0] || a[1] - b[1] || a[2] - b[2] || a[3] - b[3]; }).forEach(function (q, k) {
      var x = 2 + q[3] * 3, y = m.dy + 1 + q[1] * 3, t = list.shift(), desk = t ? add('desk-' + t.code, 'desk', x, y, 2, 1, { owner: t.code, plate: plateOf(t) }) : openDesk(k, F, x, y);
      if (t) seats[t.code] = { x: x, y: y - 1, ox: 8, desk: desk };
      add('chair-' + k, 'chair', x, y - 1, 1, 1, { solid: false, decor: true });
    });
    // along the south wall
    var s = m.h - 2; add('plant-s1', 'plant', 1, s); add('plant-s2', 'plant', m.w - 2, s); add('ssofa', 'sofa', 9, s, 2, 1, { label: 'Sofa', hint: 'Somewhere to think.' });
    settle(everyone, seats);
  }
  /** A floor's carpets, rug and plan colours, from its one colour. */
  function tintOf(c) { var dk = W.P.scheme === 'dark', to = dk ? '#1a2030' : '#ffffff'; var b = mix(c, to, dk ? 0.7 : 0.74); return { room: b, roomD: shade(b, dk ? 0.12 : -0.1), rug: mix(c, to, dk ? 0.76 : 0.8), edge: mix(c, to, dk ? 0.35 : 0.4) }; }
  /** What stands in each kind of front room. Everything that opens something opens a part of the office that exists. */
  function toolStand(key, x, y) { var t = (W.api.tools ? W.api.tools() : []).filter(function (q) { return q.key === key; })[0]; if (t) add('tool-' + t.key, 'kiosk', x, y, 1, 1, { tool: t, label: t.name, hint: t.blurb, plate: t.letters + t.color }); }
  function roundTable(x, y, o) { add('fchair-a', 'chair', x, y - 1, 1, 1, { solid: false, decor: true }); add('fchair-b', 'chair', x + 2, y - 1, 1, 1, { solid: false, decor: true }); add('ftable', 'stable', x, y, 3, 2, o); }
  var LOOKSET = {
    revenue: function (F) {
      add('score', 'board', 6, 1, 2, 1, { wall: true, open: 'score', label: 'Scorecard', hint: 'Leads, follow-ups, deals and invoices, week by week. A opens it.' });
      add('safe', 'safe', 11, 5, 1, 1, { label: 'Safe', hint: 'Money moves only on your yes. The books are kept here, never a card or a password.' });
      add('phones', 'phone', 1, 4, 1, 1, { label: 'Phones (Quo)', hint: '' });
      roundTable(5, 4, { open: 'hanger', label: F.room, hint: 'Leads found and asks at the gate. A opens the Hanger.' });
      toolStand('pingpath', 9, 3); toolStand('core', 10, 3); add('plant-t', 'plant', 1, 2);
    },
    media: function (F) {
      add('backdrop', 'backdrop', 5, 3, 2, 1, { label: F.room, hint: 'Where posts and clips are made. Drafts only: nothing is posted without your yes.' });
      add('camera', 'camera', 6, 5, 1, 1, { label: 'Camera', hint: 'Points at the backdrop.' });
      add('lamp1', 'lamp', 3, 3, 1, 1, { label: 'Studio light', hint: 'Warm, a little to the left.' }); add('lamp2', 'lamp', 8, 3, 1, 1, { label: 'Studio light', hint: 'The fill light.' });
      add('ideas', 'bookcase', 1, 2, 2, 1, { open: 'library', label: 'Idea shelf', hint: 'Your chats and notes, by shelf. A opens the library.', plate: 'IDEAS' + W.P.c5 });
      toolStand('cutroom', 10, 3); toolStand('bkg', 11, 3);
    },
    delivery: function (F) {
      add('todos', 'board', 6, 1, 2, 1, { wall: true, open: 'todos', label: 'To-dos', hint: 'Your to-do list. A opens it.' });
      roundTable(5, 4, { open: 'tray', label: F.room, hint: 'What client work waits on. A opens Needs you.' });
      add('crate1', 'crate', 1, 2, 1, 1, { label: 'Ready to hand over', hint: 'Nothing goes to a client before your yes.' }); add('crate2', 'crate', 1, 3, 1, 1, { label: 'Ready to hand over', hint: 'Nothing goes to a client before your yes.' });
      toolStand('core', 10, 3); toolStand('frontrow', 11, 3); add('plant-t', 'plant', 1, 5);
    },
    tech: function () {
      [6, 7, 8].forEach(function (x) { add('log', 'rack', x, 2, 1, 2, { open: 'log', label: 'Server rack', hint: 'The Checks board: what did not land, who went quiet. A opens it.' }); });
      add('gate', 'term', 1, 2, 1, 1, { open: 'hanger', label: 'Release desk', hint: 'The gate: what asks before it changes anything outside. A opens the Hanger.' });
      add('plan2', 'shelf', 3, 2, 2, 1, { open: 'tools', label: 'Tool shelf', hint: '' });
      toolStand('jtgtools', 10, 3); toolStand('core', 11, 3); add('plant-t', 'plant', 1, 5);
    },
    plain: function (F) {
      roundTable(5, 4, { open: 'floors:' + F.key, label: F.room || 'Workroom', hint: F.blurb || 'A room for this floor. A opens the building list.' });
      add('shelf2', 'shelf', 1, 2, 2, 1, { open: 'tools', label: 'Tool shelf', hint: '' }); add('plant-t', 'plant', 11, 2);
    }
  };
  /** The last step on every floor: what blocks the way, everyone's seat (or the lift, for other floors), and MK. */
  function settle(everyone, seats) {
    var m = W.map, objs = W.objs, atLift = { x: m.lift[0], y: m.lift[1] + 1, ox: 0, desk: objectById('lift')[0] };
    W.block = {};
    objs.forEach(function (ob) { if (!ob.solid || ob.wall) return; for (var yy = ob.y; yy < ob.y + ob.h; yy++) for (var xx = ob.x; xx < ob.x + ob.w; xx++) W.block[yy * m.w + xx] = ob; });
    // people: keep sheets and positions for the ones who stay
    var old = W.byCode || {}; W.byCode = {}; W.bots = []; W.all = [];
    everyone.forEach(function (t) {
      var s = seats[t.code] || atLift;
      var a = old[t.code] || { code: t.code, seed: hash(t.code) % 7 };
      a.t = t; a.floor = t.floor || lobbyKey(); a.here = !!seats[t.code]; a.home = s; a.name = t.name; a.title = t.title; a.ox = s.ox; a.sitDir = 0;
      if (!a.sheet || a.sheetKey !== JSON.stringify(specFor(t)) + W.P.scheme) { a.spec = specFor(t); a.sheetKey = JSON.stringify(a.spec) + W.P.scheme; a.sheet = sheetFor(a.spec, W.P); }
      home(a); // a new floor plan sends everyone back to their desk
      W.byCode[t.code] = a; W.all.push(a); if (a.here) W.bots.push(a);
    });
    if (!W.me) {
      // MK starts where he last stood on this device, if that tile is still free
      var sp = null; try { sp = JSON.parse(localStorage.getItem('mkc-world-pos') || 'null'); } catch (e) { sp = null; }
      var okp = Array.isArray(sp) && sp.length === 3 && sp.every(Number.isInteger) && sp[2] >= 0 && sp[2] < 4 && walkable(sp[0], sp[1]) && !W.bots.some(function (b) { return b.tx === sp[0] && b.ty === sp[1]; });
      W.me = { code: 'me', name: 'MK', tx: okp ? sp[0] : m.start[0], ty: okp ? sp[1] : m.start[1], dir: okp ? sp[2] : 0, path: [], moved: 0 };
      W.me.px = W.me.tx * T; W.me.py = W.me.ty * T;
    }
    W.me.sheet = sheetFor(meSpec(), W.P);
    // MK steps out of the lift after a ride; a new plan under his feet puts him where he can stand
    if (W.arrive || !walkable(W.me.tx, W.me.ty)) { var st = W.arrive ? [atLift.x, atLift.y] : m.start; W.arrive = false; W.me.tx = st[0]; W.me.ty = st[1]; W.me.px = st[0] * T; W.me.py = st[1] * T; W.me.path = []; W.me.dir = 0; W.me.seated = false; W.me.ox = 0; }
    W.lightKey = '';
    drawBackground();
    buildNav();
  }
  /** MK's look: the ME spec with any choices made in My look on this device. */
  function meSpec() { var o = {}; try { o = JSON.parse(localStorage.getItem('mkc-world-me') || '{}') || {}; } catch (e) { o = {}; } return Object.assign({}, ME, o); }
  function home(a) { a.out = false; if (!a.here) { W.bots = (W.bots || []).filter(function (b) { return b !== a; }); } a.job = null; a.gid = null; a.fast = 0; a.path = []; a.tx = a.home.x; a.ty = a.home.y; a.px = a.tx * T; a.py = a.ty * T; a.seated = !!a.here; a.ox = a.home.ox; a.sitDir = 0; a.dir = 0; a.carry = false; a.moved = 0; }

  /** A sign that slides in at the top left. Under reduced motion nothing redraws by itself, so it clears itself. */
  function banner(t) {
    W.banner = { text: t, at: performance.now() };
    if (W.quick) setTimeout(function () { if (W.banner && W.banner.text === t) { W.banner = null; draw(performance.now()); } }, 2500);
  }
  function buzz() { try { if (!W.quick && navigator.vibrate) navigator.vibrate(8); } catch (e) { /* no haptics here */ } }
  /** The wall ticker's lines, from live data: [text, tone] with tone 0 amber, 2 red, 3 blue. */
  function ticker(now) {
    var out = [['MKC OFFICE', 0]], t = W.today || [], done = t.filter(function (x) { return DONE.test(x.state); }).length;
    var alerts = W.all.filter(function (a) { return a.mood === 'alert'; }).length, nx = (W.soon || []).filter(function (x) { return x.due > now; })[0];
    if (W.needN) out.push([W.needN + ' WAITING ON YOU', W.needUrgent ? 2 : 0]);
    if (nx) { var b = W.byCode[nx.bot]; out.push(['NEXT ' + (b ? plate(b.name) : String(nx.bot).toUpperCase()) + ' ' + etTime(nx.due).toUpperCase(), 3]); }
    if (t.length) out.push(['TODAY ' + done + ' OF ' + t.length + ' RUNS DONE', 3]);
    if (alerts) out.push([alerts + (alerts === 1 ? ' BOT NEEDS' : ' BOTS NEED') + ' A LOOK', 2]);
    if (t.length && done === t.length) {
      var k = new Date().toDateString(), seen = ''; try { seen = localStorage.getItem('mkc-world-alldone') || ''; } catch (e) { seen = k; }
      if (seen !== k) { try { localStorage.setItem('mkc-world-alldone', k); } catch (e) { /* this device only */ } banner('ALL RUNS DONE TODAY'); }
    }
    return out;
  }
  /** The LED ticker on the corridor wall: one line at a time, a new one every 5 seconds. */
  function drawTicker(c, now) {
    var P = W.P, list = W.tick || [['MKC OFFICE', 0]], m = list[W.quick ? 0 : Math.floor(now / 5000) % list.length], str = m[0].slice(0, 29), x0 = W.map.tick[0] * T + 4, w = 120, y = W.map.tick[1] * T + 6;
    r(c, P.line, x0 - 1, y, w + 2, 9); r(c, P.dark, x0, y + 1, w, 7);
    text(c, str, x0 + Math.round((w - (str.length * 4 - 1)) / 2), y + 2, m[1] === 2 ? P.bad : m[1] === 3 ? P.glow : P.amber);
  }
  /** The plate beside a boardroom's door: its name, or MEETING in amber while it is in use. */
  function doorPlate(c, x, room, name) {
    var on = hallBusy(room) || (room === 'small' && W.scene && W.scene.kind === 'sync'), s = on ? 'MEETING' : name, X = x * T + 1, y = W.map.tick[1] * T + 6;
    r(c, W.P.line, X - 1, y, 31, 9); r(c, W.P.dark, X, y + 1, 29, 7); text(c, s, X + Math.round((29 - (s.length * 4 - 1)) / 2), y + 2, on ? W.P.amber : W.P.metalL);
  }
  /** The name of the room a tile is in, for the sign that slides in when MK enters it. */
  function roomOf(x, y) {
    var ch = tileAt(x, y), nm = function (k) { var b = W.byCode && W.byCode[k]; return b ? plate(b.name) : ''; };
    if (ch === 'p') return (nm('pa') || 'PIA') + "'S OFFICE";
    if (ch === 'e') return (nm('ea') || 'SLOANE') + "'S OFFICE";
    if (ch === 's') return 'SMALL BOARDROOM';
    if (ch === 'b') return 'LARGE BOARDROOM';
    if (ch === 'r') return 'RECORDS ROOM';
    if (ch === 'l') return 'LIBRARY';
    if (!W.map.lobby) { var f = floorHere(); return ch === 't' ? (f.room || 'WORKROOM').toUpperCase().replace(/[^A-Z0-9+ ]/g, '') : ch === 'k' ? 'LOUNGE' : ch === '.' ? floorTitle(f) : ''; }
    if (ch === '.') return y >= W.map.ry ? 'FRONT DESK' : 'OPEN FLOOR';
    return '';
  }
  function tileAt(x, y) { var m = W.map; return x < 0 || y < 0 || x >= m.w || y >= m.h ? 'X' : m.t[y][x]; }
  function walkable(x, y) { var ch = tileAt(x, y); return ch !== 'X' && ch !== 'w' && ch !== 'H' && !W.block[y * W.map.w + x]; }
  /** Shortest walk on the grid to any goal tile (an index map); the start is left out. */
  function route(fx, fy, goals, avoid) {
    var m = W.map, N = m.w * m.h, prev = new Int32Array(N).fill(-2), s = fy * m.w + fx, q = [s]; prev[s] = -1;
    for (var qi = 0; qi < q.length; qi++) {
      var cur = q[qi];
      if (goals[cur]) { var out = []; while (cur !== s) { out.unshift([cur % m.w, (cur / m.w) | 0]); cur = prev[cur]; } return out; }
      var cx = cur % m.w, cy = (cur / m.w) | 0;
      for (var d = 0; d < 4; d++) {
        var nx = cx + DX[d], ny = cy + DY[d], ni = ny * m.w + nx;
        if (nx < 0 || ny < 0 || nx >= m.w || ny >= m.h || prev[ni] !== -2) continue;
        if (!goals[ni] && (!walkable(nx, ny) || (avoid && avoid[ni]))) continue;
        prev[ni] = cur; q.push(ni);
      }
    }
    return null;
  }
  function goalMap(list) { var g = {}; list.forEach(function (p) { g[p[1] * W.map.w + p[0]] = true; }); return g; }
  /** The tiles an object takes up, for facing it. */
  function tilesOf(ob) { var out = []; for (var y = ob.y; y < ob.y + ob.h; y++) for (var x = ob.x; x < ob.x + ob.w; x++) out.push([x, y]); return out; }
  /** Where to stand to use a thing: the open tiles next to it (below it, for things on the wall). */
  function standFor(tiles, skip) {
    var out = [], seen = {};
    tiles.forEach(function (p) { for (var d = 0; d < 4; d++) { var x = p[0] + DX[d], y = p[1] + DY[d], k = y * W.map.w + x; if (seen[k] || !walkable(x, y) || (skip && skip[k])) continue; seen[k] = true; out.push([x, y]); } });
    return out;
  }
  function faceToward(a, tiles) {
    for (var d = 0; d < 4; d++) for (var i = 0; i < tiles.length; i++) if (tiles[i][0] === a.tx + DX[d] && tiles[i][1] === a.ty + DY[d]) { a.dir = d; return; }
  }
  function seatKeys() { var s = {}; W.bots.forEach(function (b) { if (b.here) s[b.home.y * W.map.w + b.home.x] = true; }); return s; }
  function objectById(id) { return W.objs.filter(function (o) { return o.id === id; }); }

  /* ---------- errands, meetings and events ---------- */
  /** Send a bot somewhere and back: to a thing's tiles, stay a while, then home. */
  function errand(a, tiles, stay, opt) {
    if (!a || a.job || !tiles.length) return false;
    if (W.bots.indexOf(a) < 0) enter(a);
    var goals = standFor(tiles, seatKeys()); if (!goals.length) return false;
    var p = route(a.tx, a.ty, goalMap(goals)); if (!p) return false;
    a.job = Object.assign({ tiles: tiles, stay: stay, phase: 'go' }, opt || {});
    a.seated = false; a.ox = 0; a.path = p; a.carry = false; a.moved = 0; a.lastJob = Date.now();
    if (!p.length) arrive(a);
    return true;
  }
  function arrive(a) {
    var j = a.job;
    if (W.scene && W.scene.kind === 'sync') { if (a === W.me) { syncSat(); return; } }
    else if (W.scene && (a === W.me || (j && j.mail))) { mailArrive(a); return; }
    if (j && j.ride && j.phase === 'go') a.out = true; // inside the lift, on the way to another floor
    if (a === W.me) {
      var rm = roomOf(a.tx, a.ty); if (rm && rm !== W.room) { if (W.room) banner(rm); W.room = rm; }
      W.target = null;
      saveSpot(); if (W.pending) { var th = W.pending; W.pending = null; faceToward(a, th.tiles); use(th); } else showFacing(); return; }
    if (!j) return;
    if (j.phase === 'go') {
      j.phase = 'stay'; a.wait = j.stay; a.fast = 0; faceToward(a, j.tiles);
      if (j.spot) a.dir = j.spot.dir;
      if (j.seat) { a.seated = !!j.seat.sit; a.sitDir = j.seat.dir; a.dir = j.seat.dir; a.ox = 0; }
      if (j.emote) a.bubble = j.emote;
    } else if (j.phase === 'back') { home(a); }
  }
  function goHome(a) {
    var j = a.job; if (!j) return;
    j.phase = 'back'; a.out = false; a.gid = null; a.bubble = ''; a.seated = false; a.sitDir = 0; a.carry = !!j.carryBack; a.moved = 0;
    a.path = route(a.tx, a.ty, goalMap([[a.home.x, a.home.y]])) || [];
    if (!a.path.length) home(a);
  }
  function toolsHave(a, re) { return (a.t.tools || []).some(function (x) { return re.test(x); }); }
  /** The errands a bot's tools give it; every bot may take a break at the cooler. */
  function errandsFor(a) {
    var out = [];
    // A place on another floor is a ride away: the bot steps into the lift and comes back.
    function go(id, stay, opt) { out.push(placeOf(id, stay, opt)); }
    if (toolsHave(a, /gmail|zoho|mail/i)) go('cabinet', 2600, { carryBack: true });
    if (toolsHave(a, /quo|phone|calls/i) || a.code === 'calls') go('phones', 3600, { emote: '.' });
    if (toolsHave(a, /vercel|github|wordfence|supabase/i) && a.code === 'tech') go('log', 3000);
    if (toolsHave(a, /fathom/i)) go('hub', 2800);
    if (toolsHave(a, /mission control/i) || a.code === 'pa') go('plan', 2600);
    var lead = W.byCode[a.t.lead];
    if (lead && !lead.here) out.push(rideOf(2400)); else if (lead && lead.seated) out.push([tilesOf(lead.home.desk), 2400, { emote: '.' }]);
    if (a.code === 'ea') { var team = W.bots.filter(function (b) { return b.t.lead === 'ea' && b.here && b.seated; }); if (team.length) { var b = team[Math.floor(Math.random() * team.length)]; out.push([tilesOf(b.home.desk), 2800, { emote: '.' }]); } }
    go('cooler', 2400);
    return out;
  }
  function rideOf(stay) { return [liftTiles(), stay, { ride: true }]; }
  function placeOf(id, stay, opt) { var t = [].concat.apply([], objectById(id).map(tilesOf)); return t.length ? [t, stay, opt] : rideOf(stay); }
  function ambient(now) {
    var away = W.bots.filter(function (a) { return a.job && !a.gid; }).length; if (away >= 2) return;
    var pool = W.bots.filter(function (a) { return a.here && !a.job && !a.gid && (a.mood === 'idle' || a.mood === 'work') && now - (a.lastJob || 0) > 45000; });
    if (!pool.length) return;
    var a = pool[Math.floor(Math.random() * pool.length)], opts = errandsFor(a), e = opts[Math.floor(Math.random() * opts.length)];
    if (e) errand(a, e[0], e[1] + Math.random() * 1200, e[2]);
  }
  /** Where n people meet (WORLD.md §18): two at a desk, three or four in the small boardroom, five or more in the large one. */
  function roomFor(n) { return n >= 5 ? 'large' : n >= 3 ? 'small' : 'desk'; }
  /** One assistant takes something to another: it walks over and they talk at that desk for half a minute. */
  function deskMeet(A, B) {
    var stay = 26000 + Math.random() * 12000;
    if (!A.here && !B.here) return; // neither sits on this floor
    if (!B.here) { errand(A, liftTiles(), stay, { ride: true }); return; } // off to the other floor
    if (B.job || B.gid || !errand(A, tilesOf(B.home.desk), stay, { emote: '.' })) { if (!A.here && !A.job) home(A); return; }
    B.flash = { emote: '.', until: Date.now() + A.path.length * 250 + stay };
  }
  function hallBusy(room) { return Object.keys(W.gath).some(function (k) { return W.gath[k].room === room; }); }
  /** Send one person to a seat (or a standing place): on foot, or straight there when the meeting is already going. */
  function takeSeat(a, s, gid, placed) {
    enter(a); a.out = false; freeMeetSeat(a); s.used = a.code; a.gid = gid; a.bubble = ''; a.carry = false;
    a.job = { gid: gid, tiles: [[s.x + DX[s.dir], s.y + DY[s.dir]]], stay: 1e12, phase: 'go', spot: s, seat: s.sit ? s : null };
    var p = placed ? null : route(a.tx, a.ty, goalMap([[s.x, s.y]]));
    a.seated = false; a.ox = 0; a.moved = 0; a.lastJob = Date.now(); a.path = p || [];
    if (!p) { a.tx = s.x; a.ty = s.y; a.px = s.x * T; a.py = s.y * T; }
    if (!a.path.length) arrive(a);
  }
  /**
   * The meetings going on now, from worldApi().meetings(): [{ id, kind, codes, from }]. Each gets a place by its size;
   * the daily sync always has the small boardroom. A meeting that is no longer on the list is over, and people go home.
   */
  function holdMeetings(list) {
    if (W.scene) return;
    var live = {}, laid = W.laid; W.laid = false; list.forEach(function (m) { live[m.id] = true; });
    Object.keys(W.gath).forEach(function (id) { if (!live[id]) adjourn(id); });
    list.slice().sort(function (a, b) { return (b.kind === 'sync') - (a.kind === 'sync'); }).forEach(function (m) {
      if (W.gath[m.id]) return;
      var who = m.codes.map(function (k) { return W.byCode[k]; }).filter(function (a) { return a && !a.gid && !/sleep|build/.test(a.mood) && !(a.job && a.job.mail); });
      if (who.length < 2) return;
      var room = m.kind === 'sync' ? 'small' : roomFor(who.length), placed = W.quick || laid || Date.now() - m.from > 60000;
      // The boardrooms are in the lobby and two meet at the first one's desk: seen from any other floor, whoever sits here rides there.
      if ((room === 'desk' ? who[0].floor : lobbyKey()) !== W.floor) {
        var off = who.filter(function (a) { return a.here; }); W.gath[m.id] = { id: m.id, kind: m.kind, room: 'away', codes: off.map(function (a) { return a.code; }) };
        off.forEach(function (a) { rideTo(a, m.id, placed); }); return;
      }
      if (room !== 'desk' && hallBusy(room)) { if (m.kind === 'sync') Object.keys(W.gath).forEach(function (k) { if (W.gath[k].room === 'small') adjourn(k); }); else if (room === 'small' && !hallBusy('large')) room = 'large'; else return; }
      W.gath[m.id] = { id: m.id, kind: m.kind, room: room, codes: who.map(function (a) { return a.code; }) };
      if (room !== 'desk') {
        var seats = (room === 'small' ? W.halls.small.slice(0, 4) : W.halls.large.concat(W.halls.stand)).filter(function (s) { return !s.used; });
        who.forEach(function (a, i) { if (seats[i]) takeSeat(a, seats[i], m.id, placed); });
        return;
      }
      // two: the first keeps their chair, the other comes over
      var host = who[0], near = standFor(tilesOf(host.home.desk), seatKeys())[0]; if (host.job) home(host); host.gid = m.id;
      if (near) { takeSeat(who[1], { x: near[0], y: near[1], dir: 0, sit: false }, m.id, placed); who[1].job.spot = null; who[1].job.tiles = tilesOf(host.home.desk); faceToward(who[1], who[1].job.tiles); }
    });
  }
  /** Leave this floor by the lift for as long as a meeting lasts. */
  function rideTo(a, gid, placed) {
    var l = W.map.lift, p = placed ? null : route(a.tx, a.ty, goalMap([[l[0], l[1] + 1]])); a.gid = gid; a.bubble = ''; a.carry = false;
    a.job = { gid: gid, ride: true, tiles: liftTiles(), stay: 1e12, phase: 'go' }; a.seated = false; a.ox = 0; a.moved = 0; a.lastJob = Date.now(); a.path = p || [];
    if (!p) { a.tx = l[0]; a.ty = l[1] + 1; a.px = a.tx * T; a.py = a.ty * T; }
    if (!a.path.length) arrive(a);
  }
  function adjourn(id) {
    var g = W.gath[id]; if (!g) return; delete W.gath[id];
    g.codes.forEach(function (k) {
      var a = W.byCode[k]; if (!a || a.gid !== id) return; a.gid = null;
      if (a.job && a.job.gid === id) { freeMeetSeat(a); if (W.quick) home(a); else goHome(a); }
    });
  }
  function freeMeetSeat(a) { W.meet.forEach(function (s) { if (s.used === a.code) s.used = null; }); }

  /* ---------- live data ---------- */
  function sync() {
    if (!W) return;
    var team = W.api.team() || [], sig = team.map(function (t) { return [t.code, t.name, t.lead, t.color, t.voice, t.status, t.floor, t.stand, t.made].join(':'); }).join('|') + W.P.scheme + '|' + W.floor + '|' + floorsNow().map(function (f) { return [f.key, f.level, f.name, f.short, f.room, f.look, f.color, f.desks].join(':'); }).join('|') + '|' + libraryNow().shelves.map(function (l) { return l.id + l.name + l.color; }).join('|');
    if (sig !== W.sig) { W.sig = sig; relayout(team); }
    var health = {}; (W.api.health() || []).forEach(function (h) { health[h.bot] = h; });
    var needs = W.api.needs() || [], per = {};
    needs.forEach(function (n) { if (n.bot) per[n.bot] = (per[n.bot] || 0) + 1; });
    W.needN = needs.length; W.needUrgent = needs.some(function (n) { return n.urgent; });
    W.gateN = needs.filter(function (n) { return n.src === 'gate'; }).length;
    if (W.lastNeedN != null && W.needN > W.lastNeedN && performance.now() - W.born > 8000) banner('NEW FOR YOU +' + (W.needN - W.lastNeedN));
    W.lastNeedN = W.needN;
    var runs = W.api.runs ? W.api.runs() : { today: [], tomorrow: [] }; W.today = runs.today || []; W.soon = (runs.today || []).concat(runs.tomorrow || []);
    var events = W.api.events() || [], now = Date.now(), hr = nyHour();
    W.quiet = hr < 6; W.hour = hr; if (W.lamp == null) W.lamp = lampOn();
    W.all.forEach(function (a) {
      var h = health[a.code], st = h ? h.state : (a.t.status === 'paused' ? 'paused' : a.t.status === 'building' ? 'building' : 'idle');
      var last = events.filter(function (e) { return e.bot === a.code; })[0], at = last ? Date.parse(last.at) : 0;
      var fresh = last && now - at < 15 * 60000 && (last.kind === 'start' || last.kind === 'step');
      a.mood = st === 'paused' ? 'sleep' : /^(failing|missing|silent)$/.test(st) ? 'alert' : st === 'building' ? 'build' : W.api.talking(a.code) ? 'talk' : W.quiet ? 'sleep' : fresh ? 'work' : 'idle';
      if (a.mood === 'build' && a.t.stand === 'test') a.mood = W.quiet ? 'sleep' : 'idle'; // in test: at work at its desk, not see-through
      a.needs = per[a.code] || 0;
      a.emote = a.mood === 'alert' ? 'x' : a.needs ? '!' : (a.mood === 'work' || a.mood === 'talk') ? '.' : a.mood === 'sleep' ? 'z' : '';
      var nx = W.soon.filter(function (x) { return x.bot === a.code && x.due > now; })[0];
      a.next = nx ? nx.due : 0;
      a.week = h ? { exp: h.expected || 0, log: h.logged || 0, bad: (h.missed || 0) + (h.failed || 0) } : null;
      var td = W.today.filter(function (x) { return x.bot === a.code; });
      a.today = [td.filter(function (x) { return DONE.test(x.state); }).length, td.length];
      a.state = [a.t.standLabel || '', !a.t.standLabel || /^(failing|missing|silent)$/.test(st) ? W.api.stateLabel(st) || '' : ''].filter(Boolean).join(', '); a.said = h && h.said ? String(h.said) : (last ? String(last.what || '') : '');
      if ((a.mood === 'sleep' || a.mood === 'build') && a.job && a.job.phase !== 'back' && !W.scene) { freeMeetSeat(a); goHome(a); }
    });
    W.tick = ticker(now);
    if (!W.quick) {
      (W.api.directives() || []).forEach(function (d) {
        if (W.met[d.id]) return;
        var age = now - Date.parse(d.created_at); if (!(age >= 0 && age < 30 * 60000)) return;
        var A = W.byCode[d.from_who], B = W.byCode[d.audience];
        W.met[d.id] = true;
        if (!A || !B || A === B || A.job || A.gid || (B.here && B.job) || /sleep|build/.test(A.mood + B.mood)) return;
        deskMeet(A, B);
      });
    }
    W.syncNow = W.api.sync ? W.api.sync() : null;
    holdMeetings(W.api.meetings ? W.api.meetings() : []);
    var dk = W.P.scheme + '|' + skyOf(hr); if (dk !== W.bgKey) drawBackground();
    lights();
    updateNav(); updateFloors(); if (!W.dialog) showFacing(true);
    if (W.quick) draw(performance.now());
  }
  /** A live event from the hub: a bot that finished reports to its lead; a draft goes to MK's tray; a failure flashes. */
  function event(row) {
    if (!W || !row) return;
    var a = W.byCode[row.bot]; if (!a) return;
    if (SPEAK[row.kind]) a.speech = { text: SPEAK[row.kind], until: Date.now() + 5000 };
    if (row.kind === 'fail' || row.kind === 'flag') a.flash = { emote: row.kind === 'fail' ? 'x' : '!', until: Date.now() + 8000 };
    if (row.kind === 'done' || row.kind === 'fail') {
      var nm = plate(a.name);
      W.card = { name: nm, ok: row.kind === 'done', job: String(row.job || '').toUpperCase().replace(/[^A-Z0-9+ ]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 18), at: performance.now(), sheet: a.sheet };
      if (W.quick) setTimeout(function () { if (W.card && W.card.name === nm) { W.card = null; if (W.on) draw(performance.now()); } }, 4000);
    }
    if (W.quick && W.on) { draw(performance.now()); setTimeout(function () { if (W.on) draw(performance.now()); }, 5200); }
    if (W.quick || !W.on || a.job || a.gid || a.mood === 'sleep') return;
    var e = null, lead = W.byCode[a.t.lead];
    if (row.kind === 'done') e = !lead ? null : lead.here ? [tilesOf(lead.home.desk), 2400, { emote: '.' }] : rideOf(2400);
    else if (row.kind === 'draft') e = placeOf('tray', 2000, { emote: '!' });
    else if (row.kind === 'start' && a.code === 'ea') e = placeOf('hub', 4200, { emote: '.' });
    // Someone from another floor comes out of the lift with the news, when what they want is on this one.
    if (e && (a.here || !e[2].ride) && !errand(a, e[0], e[1], e[2]) && !a.here) home(a);
  }

  /* ---------- drawing ---------- */
  function skyOf(h) { return h >= 7 && h < 17 ? 'day' : h >= 17 && h < 20 ? 'dusk' : h >= 5 && h < 7 ? 'dusk' : 'night'; }
  function drawBackground() {
    var m = W.map, P = W.P, sky = skyOf(W.hour == null ? nyHour() : W.hour), cv = W.bg || (W.bg = canvas(1, 1));
    cv.width = m.w * T; cv.height = m.h * T; var c = cv.getContext('2d');
    var SKY = { day: '#9fd6ff', dusk: '#f2a77e', night: '#26305a' }[sky], winter = [12, 1, 2].indexOf(etMonth()) >= 0;
    for (var y = 0; y < m.h; y++) for (var x = 0; x < m.w; x++) {
      var ch = m.t[y][x], X = x * T, Y = y * T;
      if (ch === '.' || ch === 'd') {
        r(c, P.floor, X, Y, T, T);
        for (var k = 0; k < 4; k++) { r(c, P.floorL, X, Y + k * 4, T, 1); r(c, P.floorD, X, Y + k * 4 + 3, T, 1); r(c, P.floorD, X + (k * 7 + x * 5 + y * 3) % 16, Y + k * 4 + 1, 1, 2); }
        if (ch === 'd') { r(c, P.mat, X + 2, Y + 3, 12, 10); r(c, shade(P.mat, 0.18), X + 3, Y + 4, 10, 1); }
      } else if (ch === 'p' || ch === 'e' || ch === 's' || ch === 'b' || ch === 'l' || ch === 't' || ch === 'k') {
        var base = { p: P.cpa, e: P.cea, s: P.small, b: P.board, l: P.lib, t: W.tone && W.tone.room, k: P.small }[ch], dot = { p: P.cpaD, e: P.ceaD, s: P.smallD, b: P.boardD, l: P.libD, t: W.tone && W.tone.roomD, k: P.smallD }[ch];
        r(c, base, X, Y, T, T); c.fillStyle = dot;
        for (var j = 0; j < T; j += 4) for (var i = (j % 8 ? 2 : 0); i < T; i += 4) c.fillRect(X + i, Y + j, 1, 1);
      } else if (ch === 'r') {
        r(c, P.rec, X, Y, T, T); r(c, P.recD, X + ((x + y) % 2 ? 0 : 8), Y, 8, 8); r(c, P.recD, X + ((x + y) % 2 ? 8 : 0), Y + 8, 8, 8);
      } else if (ch === 'w') {
        r(c, P.face, X, Y, T, T); r(c, P.faceD, X, Y, T, 2); r(c, shade(P.faceD, -0.04), X + 15, Y + 2, 1, 11); r(c, P.base, X, Y + 13, T, 3); r(c, shade(P.base, 0.22), X, Y + 13, T, 1);
        if (m.windows.indexOf(x) >= 0) {
          r(c, P.paper, X + 2, Y + 2, 12, 10); r(c, SKY, X + 3, Y + 3, 10, 8); r(c, P.paper, X + 7, Y + 3, 2, 8); r(c, shade(P.paper, -0.1), X + 1, Y + 12, 14, 1);
          if (sky === 'day') { r(c, '#ffffff', X + 4, Y + 5, 3, 1); r(c, '#ffffff', X + 10, Y + 7, 2, 1); }
          if (sky === 'night') { r(c, '#ffffff', X + 5, Y + 4, 1, 1); r(c, '#ffe9a8', X + 11, Y + 6, 1, 1); }
          if (winter) { r(c, '#ffffff', X + 3, Y + 10, 4, 1); r(c, '#ffffff', X + 9, Y + 10, 4, 1); r(c, '#ffffff', X + 4, Y + 6, 1, 1); r(c, '#ffffff', X + 11, Y + 4, 1, 1); }
        }
      } else if (ch === 'H') {
        r(c, P.metalD, X, Y, T, T); for (var s = 1; s < T; s += 3) r(c, P.metal, X + 4, Y + s, 12, 2);
        for (var q = 0; q < T; q += 4) { r(c, P.amber, X, Y + q, 3, 2); r(c, P.line, X, Y + q + 2, 3, 2); }
      } else {
        r(c, P.wallT, X, Y, T, T); r(c, P.wallTL, X, Y, T, 1);
        var below = tileAt(x, y + 1);
        if (below !== 'X' && below !== 'w' && below !== 'H' && y > 0) { r(c, P.wallTL, X, Y + 9, T, 1); r(c, P.faceD, X, Y + 10, T, 4); r(c, P.base, X, Y + 14, T, 2); }
      }
    }
    // daylight through the office windows, falling on the carpet below (warm at dusk, none at night)
    if (sky !== 'night') {
      c.save(); c.globalAlpha = sky === 'day' ? 0.16 : 0.13; c.fillStyle = sky === 'day' ? '#fff8dc' : '#ffb27a';
      m.windows.forEach(function (wx) { var end = wx; while (m.t[2][end] !== 'X') end++; for (var k = 0; k < 34; k++) { var X0 = wx * T + 2 + Math.floor(k / 3), w0 = Math.min(12 + Math.floor(k / 4), end * T - X0); if (w0 > 0) c.fillRect(X0, 2 * T + k, w0, 1); } }); // it stops at the wall
      c.restore();
    }
    // a rug under each team's desks, with its lead's name
    (W.rugs || []).forEach(function (g) {
      var x0 = (2 + 3 * g.c0) * T - 6, x1 = (2 + 3 * (g.c1 - 1) + 2) * T + 6, y0 = m.dy * T - 15, y1 = (m.dy - 1 + 3 * m.R) * T + 5;
      var base = g.base, edge = g.edge;
      r(c, edge, x0, y0, x1 - x0, y1 - y0); r(c, base, x0 + 2, y0 + 2, x1 - x0 - 4, y1 - y0 - 4); r(c, edge, x0 + 4, y0 + 9, x1 - x0 - 8, 1); r(c, edge, x0 + 4, y1 - 5, x1 - x0 - 8, 1);
      c.fillStyle = shade(base, -0.06); for (var jy = y0 + 12; jy < y1 - 6; jy += 4) for (var jx = x0 + 4 + (jy % 8 ? 2 : 0); jx < x1 - 4; jx += 4) c.fillRect(jx, jy, 1, 1);
      for (var ty = y0 + 3; ty < y1 - 2; ty += 3) { r(c, edge, x0 - 2, ty, 2, 1); r(c, edge, x1, ty, 2, 1); } // tassels on the short ends
      if (g.name) text(c, g.name, x0 + 5, y0 + 3, P.scheme === 'dark' ? shade(edge, 0.45) : shade(edge, -0.35));
    });
    if (m.lobby) {
    // the Hanger's sign over its door
    var hy = (m.ry + 1) * T; r(c, P.dark, m.w * T - 15, hy - 9, 14, 8); text(c, 'H', m.w * T - 9, hy - 8, P.amber);
    // the library's sign beside its door
    var lx = (LIBDOOR + 1) * T + 2, lsy = m.ly * T + 1; r(c, P.line, lx - 1, lsy, 33, 9); r(c, P.dark, lx, lsy + 1, 31, 7); text(c, 'LIBRARY', lx + 2, lsy + 2, P.amber);
    }
    W.bgKey = P.scheme + '|' + sky;
    // the minimap's base: one 2x2 block per tile
    var mm = W.mini0 || (W.mini0 = canvas(1, 1)); mm.width = m.w * 2; mm.height = m.h * 2; var mc = mm.getContext('2d');
    var MC = { X: P.wallT, w: P.wallT, H: P.amber, p: P.cpaD, e: P.ceaD, s: P.smallD, b: P.boardD, l: P.libD, r: P.recD, t: W.tone && W.tone.roomD, k: P.smallD, '.': P.floorD, d: P.floorD };
    for (var yy = 0; yy < m.h; yy++) for (var xx = 0; xx < m.w; xx++) r(mc, W.block[yy * m.w + xx] ? P.woodD : MC[m.t[yy][xx]] || P.floorD, xx * 2, yy * 2, 2, 2);
  }
  function camera() {
    var m = W.map, vw = W.cols * T, vh = W.rows * T, me = W.scene ? W.scene.look : W.me;
    W.cam = { x: Math.max(0, Math.min(m.w * T - vw, Math.round(me.px + 8 - vw / 2))), y: Math.max(0, Math.min(m.h * T - vh, Math.round(me.py + 8 - vh / 2))) };
    return W.cam;
  }
  /** A chair is drawn only while nobody sits on it. */
  function seatEmpty(ob) {
    return !W.bots.some(function (a) {
      if (!a.seated) return false;
      if (ob.seat) return a.job && a.job.seat === ob.seat && ob.seat.dir === 0;
      return !a.job && a.home.x === ob.x && a.home.y === ob.y;
    });
  }
  /** Somebody sits on this boardroom seat with their back to us: draw() puts the chair's back in front of them. */
  function seatTaken(s) { return W.me.seat === s || W.bots.some(function (a) { return a.seated && a.job && a.job.seat === s; }); }
  function drawObj(c, ob, now) {
    var P = W.P;
    if (ob.id === 'hanger') { var lit = W.gateN && (W.quick || Math.floor(now / 500) % 2); r(c, lit ? P.amber : shade(P.amber, -0.65), W.map.w * T - 5, ob.y * T - 6, 2, 2); return; }
    if (!ob.kind) return;
    if (ob.kind === 'chair' && (!seatEmpty(ob) || (ob.seat && ob.seat.dir === 1 && seatTaken(ob.seat)))) return;
    var a = ART[ob.kind], img = art(ob.kind, PLATED[ob.kind] ? ob.plate : ''), X = ob.x * T, Y = ob.y * T + a[2];
    if (!ob.wall && SHADOWED[ob.kind]) { var bw = a[0] - 4, by = Y + a[1] - 1; r(c, P.shadow, X + 4, by - 1, bw - 4, 1); r(c, P.shadow, X + 2, by, bw, 2); r(c, P.shadow, X + 4, by + 2, bw - 4, 1); }
    c.drawImage(img, X, Y);
    var blink = !W.quick && Math.floor(now / 500) % 2;
    if (ob.kind === 'desk' && ob.owner) {
      var b = W.byCode[ob.owner], col = !b ? null : b.mood === 'alert' ? P.bad : b.mood === 'work' || b.mood === 'talk' ? P.good : b.mood === 'idle' ? shade(P.good, -0.35) : null;
      if (col && (b.mood !== 'alert' || blink || W.quick)) r(c, col, X + 3, Y + 7, 2, 1);
    } else if (ob.kind === 'mkdesk') {
      var n = Math.min(W.needN || 0, 8);
      for (var i = 0; i < n; i++) r(c, i % 2 ? shade(P.paper, -0.06) : P.paper, X + 4, Y + 13 - i, 8, 1);
      if (W.needN) { r(c, W.needUrgent ? P.bad : P.amber, X + 11, Y + 5 - Math.min(n, 4), 4, 3); r(c, P.line, X + 11, Y + 8 - Math.min(n, 4), 1, 5); }
      if (W.needN) { var s = String(Math.min(W.needN, 99)), w = s.length * 4 + 1; r(c, P.line, X + 16 - Math.round(w / 2) - 1, Y + 17, w + 2, 7); text(c, s, X + 17 - Math.round(w / 2), Y + 18, W.needUrgent ? '#ff8a7a' : '#ffd27a'); }
    } else if (ob.kind === 'tree') {
      var tw = [[6, 6], [9, 10], [5, 13], [10, 15], [7, 17], [4, 17]], cols = [P.amber, P.c5, P.bad, P.paper];
      tw.forEach(function (q, k) { if (W.quick || (Math.floor(now / 450) + k) % 3) r(c, cols[k % cols.length], X + q[0], Y + q[1], 1, 1); });
    } else if (ob.kind === 'cab') {
      var filing = W.bots.some(function (b) { return b.job && b.job.phase === 'stay' && b.tx === ob.x && b.ty === ob.y + 1; });
      if (filing) { r(c, P.line, X + 1, Y + 16, 14, 9); r(c, P.metalL, X + 2, Y + 16, 12, 8); r(c, P.paper, X + 3, Y + 17, 10, 2); r(c, P.c5, X + 4, Y + 16, 2, 3); r(c, P.c2, X + 9, Y + 16, 2, 3); }
    } else if (ob.kind === 'rack') {
      for (var yy = 3; yy < 28; yy += 5) for (var xx = 4; xx < 12; xx += 3) { var on = W.quick ? (xx + yy) % 2 : (hash(xx * 31 + yy + Math.floor(now / 400)) % 3); r(c, on ? P.good : shade(P.good, -0.6), X + xx, Y + yy + 1, 1, 1); }
    } else if (ob.kind === 'term') {
      var g = P.good; r(c, g, X + 4, Y + 7, 2, 2); r(c, g, X + 7, Y + 5, 2, 4); r(c, g, X + 10, Y + 3, 2, 6); if (blink) r(c, P.glow, X + 3, Y + 2, 2, 1);
    } else if (ob.kind === 'tv') {
      // today's run board: one square per run, in time order
      var runs = W.today || [], pitch = runs.length > 27 ? 2 : 3, per = Math.floor(27 / pitch) + 1;
      runs.slice(-per * 3).forEach(function (x, k) { r(c, runColor(x.state, now), X + 3 + (k % per) * pitch, Y + 3 + Math.floor(k / per) * 3, 2, 2); });
      if (!runs.length) r(c, P.glow, X + 4, Y + 6, 4, 1);
    } else if (ob.kind === 'lift') {
      var lf = floorHere(), ls = String(lf.level), up = !W.quick && Math.floor(now / 700) % 2;
      text(c, ls, X + 16 - Math.round((ls.length * 4 - 1) / 2), Y + 3, P.amber); r(c, up ? P.glow : P.metalD, X + 6, Y + 5, 3, 1); r(c, up ? P.glow : P.metalD, X + 7, Y + 4, 1, 1); r(c, P.metalD, X + 23, Y + 5, 3, 1); r(c, P.metalD, X + 24, Y + 6, 1, 1);
    } else if (ob.id === 'fboard') {
      var fp = peopleOn(W.floor), rn = [0, 0]; fp.forEach(function (a) { if (a.today) { rn[0] += a.today[0]; rn[1] += a.today[1]; } });
      var fl = rn[1] && (W.quick || Math.floor(now / 5000) % 2) ? 'RUNS ' + rn[0] + ' OF ' + rn[1] : fp.length + (fp.length === 1 ? ' SITS HERE' : ' SIT HERE'); fl = fl.slice(0, 11);
      text(c, fl, X + 24 - Math.round((fl.length * 4 - 1) / 2), Y + 5, P.glow);
    } else if (ob.kind === 'agenda') {
      var sy = W.syncNow || {}, st = sy.state || 'none', lab = st === 'now' ? 'SYNC NOW' : st === 'next' ? 'SYNC ' + String(sy.time || '').replace(/ ?[AP]M$/i, '') : st === 'ready' || st === 'skipped' ? 'NOTES IN' : st === 'joined' ? 'SYNC DONE' : 'NO SYNC';
      text(c, lab, X + 24 - Math.round((lab.length * 4 - 1) / 2), Y + 5, st === 'now' ? (blink || W.quick ? P.amber : shade(P.amber, -0.35)) : st === 'joined' ? P.good : P.glow);
    } else if (ob.kind === 'clock') {
      var d = new Date(), hh = (W.hour == null ? d.getHours() : W.hour) % 12, mm = d.getMinutes(), cx = X + 8, cy = Y + 7;
      var ha = (hh + mm / 60) / 12 * Math.PI * 2, ma = mm / 60 * Math.PI * 2, k;
      for (k = 1; k <= 3; k++) r(c, P.metalD, cx + Math.round(Math.sin(ma) * k), cy - Math.round(Math.cos(ma) * k), 1, 1);
      for (k = 1; k <= 2; k++) r(c, P.line, cx + Math.round(Math.sin(ha) * k), cy - Math.round(Math.cos(ha) * k), 1, 1);
      r(c, P.bad, cx, cy, 1, 1);
    }
  }
  function runColor(st, now) {
    var P = W.P;
    if (/^(ok|nothing|reported)$/.test(st)) return P.good;
    if (/^(running|due)$/.test(st)) return W.quick || Math.floor(now / 500) % 2 ? P.amber : shade(P.amber, -0.4);
    if (/^(failed|stalled|missed)$/.test(st)) return P.bad;
    if (st === 'unseen') return shade(P.bad, -0.35);
    return P.metalD;
  }
  function poseOf(a, now) {
    if (a.seated) {
      if (a.mood === 'sleep') return 'sleep';
      if (W.quick) return 'sit1';
      if (a.mood === 'work' || a.mood === 'talk') return Math.floor(now / 260 + a.seed) % 2 ? 'sit1' : 'sit2';
      return (now + a.seed * 977) % 5200 < 150 ? 'blink' : 'sit1';
    }
    if (a.path && a.path.length && !W.quick) { var ph = Math.floor(a.moved / 8) % 4, k = ph === 0 ? 1 : ph === 2 ? 2 : 0; return (a.carry ? 'carry' : k ? 'walk' : 'stand') + (a.carry ? k : k ? k : ''); }
    return a.carry ? 'carry0' : 'stand';
  }
  function posOf(a) { return { x: Math.round(a.px + (a.seated ? a.ox : 0)), y: Math.round(a.py + (a.seated ? 1 : 0)) }; }
  function drawActor(c, a, now) {
    var p = posOf(a), pose = poseOf(a, now), dir = a.seated ? a.sitDir : a.dir;
    if (!a.seated) { r(c, W.P.shadow, p.x + 4, p.y + 13, 8, 1); r(c, W.P.shadow, p.x + 3, p.y + 14, 10, 1); r(c, W.P.shadow, p.x + 4, p.y + 15, 8, 1); }
    if (a.mood === 'build') c.globalAlpha = 0.5;
    c.drawImage(a.sheet, POSES.indexOf(pose) * T, dir * PH, T, PH, p.x, p.y - (PH - T), T, PH);
    c.globalAlpha = 1;
  }
  /** In a meeting one person speaks at a time, a few seconds each, in turn. */
  function speaker(a, now) {
    var g = W.gath[a.gid], who = g ? g.codes : ['pa', 'ea']; if (!a.seated && !(a.job && a.job.phase === 'stay')) return '';
    return who[W.quick ? 0 : Math.floor(now / 3600) % who.length] === a.code ? '.' : '';
  }
  function drawEmote(c, a, now) {
    var e = a.flash && a.flash.until > Date.now() ? a.flash.emote : a.job && a.job.mail ? '' : a.gid ? speaker(a, now) : (a.bubble || a.emote); if (!e) return;
    var P = W.P, p = posOf(a), x = p.x + 4, y = p.y - 15 - (W.quick ? 0 : Math.floor(now / 420 + a.seed) % 2);
    var bg = e === 'x' ? P.bad : e === '!' ? P.amber : P.paper, fg = e === 'x' || e === '!' ? '#ffffff' : P.metalD;
    r(c, P.line, x + 2, y, 5, 1); r(c, P.line, x + 1, y + 1, 7, 1); r(c, P.line, x, y + 2, 9, 5); r(c, P.line, x + 1, y + 7, 7, 1); r(c, P.line, x + 2, y + 8, 5, 1); r(c, P.line, x + 4, y + 9, 1, 1);
    r(c, bg, x + 2, y + 1, 5, 1); r(c, bg, x + 1, y + 2, 7, 5); r(c, bg, x + 2, y + 7, 5, 1);
    if (e === '.') { var k = W.quick ? 3 : 1 + Math.floor(now / 380 + a.seed) % 3; for (var i = 0; i < k; i++) r(c, P.line, x + 2 + i * 2, y + 5, 1, 1); return; }
    var g = EMO[e] || EMO['?'];
    for (var j = 0; j < 25; j++) if (g[j] === '1') r(c, fg, x + 2 + j % 5, y + 2 + ((j / 5) | 0), 1, 1);
  }
  function draw(now) {
    if (!W || !W.ctx) return;
    var c = W.ctx, cam = camera(), vw = W.cols * T, vh = W.rows * T, list = [];
    if (W.ride && W.ride.k >= 1) { drawRide(c, W.P, vw, vh, W.ride, W.me.sheet); return; } // nothing of the floor shows behind shut doors
    c.clearRect(0, 0, vw, vh);
    c.drawImage(W.bg, cam.x, cam.y, vw, vh, 0, 0, vw, vh);
    W.objs.forEach(function (ob) {
      if ((ob.x + ob.w) * T < cam.x - 16 || ob.x * T > cam.x + vw + 16 || (ob.y + ob.h) * T < cam.y - 16 || ob.y * T > cam.y + vh + 32) return;
      list.push({ z: ob.wall ? -1 : (ob.y + ob.h) * T, ob: ob });
    });
    bodies().concat([W.me]).forEach(function (a) { list.push({ z: a.py + T + (a.seated ? 5 : 0) + 0.5, a: a }); });
    W.halls.small.concat(W.halls.large).forEach(function (s) { if (s.dir === 1 && seatTaken(s)) list.push({ z: s.y * T + T + 6, back: s }); });
    list.sort(function (p, q) { return p.z - q.z; });
    c.save(); c.translate(-cam.x, -cam.y);
    list.forEach(function (it) { if (it.back) c.drawImage(art('chair'), it.back.x * T, it.back.y * T + 7); else if (it.ob) drawObj(c, it.ob, now); else drawActor(c, it.a, now); });
    if (W.shade) c.drawImage(W.shade, cam.x, cam.y, vw, vh, cam.x, cam.y, vw, vh);
    drawTicker(c, now); if (W.map.lobby) { doorPlate(c, 18, 'small', 'SMALL'); doorPlate(c, 25, 'large', 'LARGE'); } else doorPlate(c, 17, 'lounge', 'LOUNGE');
    bodies().forEach(function (a) { drawEmote(c, a, now); if (a.speech && a.speech.until > Date.now()) drawSpeech(c, a); else if (!a.seated && !(a.gid && a.job && a.job.phase === 'stay')) drawTag(c, a); });
    if (W.target && W.me.path.length) { var tx0 = W.target[0] * T, ty0 = W.target[1] * T, o = W.quick ? 0 : Math.floor(now / 250) % 2; [[0, 0], [12, 0], [0, 12], [12, 12]].forEach(function (q) { r(c, W.P.amber, tx0 + q[0] + (q[0] ? -o : o), ty0 + q[1] + (q[1] ? 3 - o : o), 4, 1); r(c, W.P.amber, tx0 + q[0] + (q[0] ? 3 - o : o), ty0 + q[1] + (q[1] ? -o : o), 1, 4); }); }
    // a small marker on the tile MK faces when something can be opened there
    var f = facing(); if (f && !W.me.path.length) { var mx = (W.me.tx + DX[W.me.dir]) * T, my = (W.me.ty + DY[W.me.dir]) * T; r(c, W.P.amber, mx + 6, my - 2 + (W.quick ? 0 : Math.floor(now / 300) % 2), 4, 2); r(c, W.P.amber, mx + 7, my + (W.quick ? 2 : 2 + Math.floor(now / 300) % 2), 2, 1); }
    c.restore();
    if (W.mini) drawMini(c, cam, vw, vh, now);
    if (W.card) drawCard(c, vw, now);
    if (W.banner) {
      var age = now - W.banner.at;
      if (age > 1900 && !W.quick) W.banner = null;
      else { var bt = W.banner.text, bw = bt.length * 4 + 7, sl = W.quick ? 0 : Math.max(0, 12 - Math.floor(age / 12)) + (age > 1700 ? Math.floor((age - 1700) / 12) : 0); r(c, W.P.line, 3, 3 - sl, bw + 2, 12); r(c, W.P.paper, 4, 4 - sl, bw, 10); r(c, W.P.line, 5, 5 - sl, bw - 2, 8); text(c, bt, 8, 7 - sl, W.P.paper); }
    }
    if (W.ride) drawRide(c, W.P, vw, vh, W.ride, W.me.sheet);
  }
  /** A run that finished: a small card in the top-left corner for four seconds (still under reduced motion). */
  function drawCard(c, vw, now) {
    var k = W.card, age = now - k.at; if (!W.quick && age > 4000) { W.card = null; return; }
    var P = W.P, w = Math.max(k.name.length + 5, k.job.length) * 4 + 28, h = 22, sl = W.quick ? 0 : Math.max(0, 16 - Math.floor(age / 14)) + (age > 3700 ? Math.floor((age - 3700) / 14) : 0);
    var x = 4 - sl, y = W.banner ? 20 : 4, col = k.ok ? P.good : P.bad; // top left: the screen's buttons sit top right
    r(c, P.line, x + 1, y, w - 2, h); r(c, P.line, x, y + 1, w, h - 2); r(c, P.paper, x + 1, y + 1, w - 2, h - 2); r(c, col, x + 1, y + 1, 3, h - 2);
    if (k.sheet) c.drawImage(k.sheet, 0, 3, T, T, x + 6, y + 3, T, T);
    text(c, k.name + (k.ok ? ' DONE' : ' FAILED'), x + 24, y + 4, k.ok ? shade(P.good, -0.25) : P.bad);
    if (k.job) text(c, k.job, x + 24, y + 12, P.metalD);
  }
  /** What a bot just did, in a pixel speech bubble over its head (over its emote when it has one). */
  function drawSpeech(c, a) {
    var s = a.speech.text, P = W.P, p = posOf(a), w = s.length * 4 + 3, x = Math.max(W.cam.x + 1, Math.min(W.cam.x + W.cols * T - w - 2, p.x + 8 - Math.round(w / 2))), y = p.y - ((a.bubble || a.emote) ? 27 : 14);
    r(c, P.line, x - 1, y - 1, w + 2, 9); r(c, P.paper, x, y, w, 7); r(c, P.line, p.x + 7, y + 8, 2, 1); r(c, P.paper, p.x + 7, y + 7, 2, 1);
    text(c, s, x + 2, y + 1, s === 'FAILED' || s === 'FLAGGED' ? P.bad : s === 'DONE' ? shade(P.good, -0.2) : P.line);
  }
  /** A walking bot's name above its head (above its bubble when it has one). */
  function drawTag(c, a) {
    var s = plate(a.name); if (!s) return;
    var p = posOf(a), w = s.length * 4 + 1, x = p.x + 8 - Math.round(w / 2), y = p.y - ((a.bubble || a.emote) ? 24 : 11);
    r(c, 'rgba(10,14,30,.72)', x - 1, y - 1, w + 1, 7); text(c, s, x, y, '#f3f1ea');
  }
  /** The whole floor in the corner: rooms, everyone as a dot coloured by state, the view's frame. */
  function drawMini(c, cam, vw, vh, now) {
    var m = W.map, mw = m.w * 2, mh = m.h * 2, x0 = vw - mw - 3, y0 = vh - mh - 3, P = W.P;
    W.miniBox = [x0, y0, mw, mh];
    r(c, P.line, x0 - 1, y0 - 1, mw + 2, mh + 2); c.globalAlpha = 0.92; c.drawImage(W.mini0, x0, y0); c.globalAlpha = 1;
    bodies().forEach(function (a) {
      var col = a.mood === 'alert' ? P.bad : a.needs ? P.amber : a.mood === 'work' || a.mood === 'talk' ? P.glow : a.mood === 'sleep' || a.mood === 'build' ? P.metal : '#ffffff';
      r(c, col, x0 + Math.round(a.px / 8), y0 + Math.round(a.py / 8), 2, 2);
    });
    if (W.quick || Math.floor(now / 400) % 2) r(c, '#ffffff', x0 + Math.round(W.me.px / 8) - 1, y0 + Math.round(W.me.py / 8) - 1, 4, 4);
    r(c, P.line, x0 + Math.round(W.me.px / 8), y0 + Math.round(W.me.py / 8), 2, 2);
    c.strokeStyle = P.amber; c.lineWidth = 1; c.strokeRect(x0 + Math.round(cam.x / 8) + 0.5, y0 + Math.round(cam.y / 8) + 0.5, Math.round(vw / 8) - 1, Math.round(vh / 8) - 1);
  }
  /* ---------- light: one cached layer for dusk, night and quiet hours ---------- */
  function disc(c, cx, cy, rad) { for (var dy = -rad; dy <= rad; dy++) { var w = Math.floor(Math.sqrt(rad * rad - dy * dy)); c.fillRect(cx - w, cy + dy, 2 * w + 1, 1); } }
  /**
   * Work out what is lit (working monitors, lamps, screens, MK's desk, the Hanger's lamp) and redraw the
   * darkness layer only when that list, the hour or the scheme changes. In the day there is no layer.
   */
  function lights() {
    var sky = skyOf(W.hour), lamp = W.lamp !== false, m = W.map, P = W.P, L = [];
    var dark = lamp ? (W.quiet ? 0.14 : 0) : W.quiet ? 0.58 : sky === 'night' ? 0.44 : sky === 'dusk' ? 0.2 : 0;
    if (dark) {
      var warm = '#ffd98a';
      if (!W.quiet) m.lamps.forEach(function (l) { L.push([l[0], l[1], l[2], warm]); });
      W.objs.forEach(function (ob) {
        if (ob.kind === 'desk' && ob.owner && W.byCode[ob.owner]) {
          var md = W.byCode[ob.owner].mood;
          if (md === 'work' || md === 'talk') L.push([ob.x * T + 6, ob.y * T - 2, 20, P.glow]);
          else if (md === 'idle') L.push([ob.x * T + 6, ob.y * T - 2, 11, P.glow]);
          else if (md === 'alert') L.push([ob.x * T + 6, ob.y * T - 2, 13, P.bad]);
        } else if (ob.id === 'tray') L.push([ob.x * T + 16, ob.y * T, 28, warm]);
        else if (ob.kind === 'term') L.push([ob.x * T + 8, ob.y * T - 2, 15, P.good]);
        else if (ob.id === 'readtable') L.push([ob.x * T + 24, ob.y * T + 8, 44, warm]);
        else if (ob.id === 'studies' || ob.id === 'libsofa') L.push([ob.x * T + 16, ob.y * T + 8, 30, warm]);
        else if (ob.kind === 'kiosk') L.push([ob.x * T + 8, ob.y * T - 2, 12, P.glow]);
        else if (ob.kind === 'lift') L.push([ob.x * T + 16, ob.y * T + 6, 26, warm]);
        else if (ob.kind === 'lamp') L.push([ob.x * T + 8, ob.y * T, 26, warm]);
        else if (ob.kind === 'rack') L.push([ob.x * T + 8, ob.y * T + 14, 13, P.good]);
        else if (ob.kind === 'tv' || ob.kind === 'agenda') L.push([ob.x * T + ob.w * 8, ob.y * T + 14, 20, P.glow]);
        else if (ob.id === 'hanger' && W.gateN) L.push([m.w * T - 6, ob.y * T - 4, 16, P.amber]);
      });
    }
    var key = dark + '|' + P.scheme + '|' + m.w + 'x' + m.h + '|' + L.map(function (l) { return l.join(','); }).join(';');
    if (key === W.lightKey) return;
    W.lightKey = key;
    if (!dark) { W.shade = null; return; }
    var cv = W.shade || canvas(1, 1); cv.width = m.w * T; cv.height = m.h * T; var c = cv.getContext('2d');
    c.fillStyle = 'rgba(6,10,30,' + dark + ')'; c.fillRect(0, 0, cv.width, cv.height);
    L.forEach(function (l) {
      c.globalCompositeOperation = 'destination-out';
      [[1, 0.35], [0.72, 0.5], [0.46, 0.65]].forEach(function (k) { c.fillStyle = 'rgba(0,0,0,' + k[1] + ')'; disc(c, l[0], l[1], Math.round(l[2] * k[0])); });
      c.globalCompositeOperation = 'source-over'; c.globalAlpha = 0.09; c.fillStyle = l[3]; disc(c, l[0], l[1], Math.round(l[2] * 0.72)); c.globalAlpha = 1;
    });
    W.shade = cv;
  }

  /* ---------- MK: walking, facing and opening ---------- */
  function botAt(x, y) { return bodies().filter(function (a) { return a.tx === x && a.ty === y; })[0] || null; }
  function thingOfBot(a) {
    var tiles = a.out || (a.seated && !a.job) ? tilesOf(a.home.desk).concat([[a.home.x, a.home.y]]) : [[a.tx, a.ty]];
    return { bot: a, tiles: tiles, label: a.name, sub: [a.title, a.state].filter(Boolean).join(' · '), said: a.said };
  }
  function thingOfObj(ob) {
    if (ob.decor) return null;
    if (ob.owner && W.byCode[ob.owner]) return thingOfBot(W.byCode[ob.owner]);
    var tiles = ob.id === 'cabinet' || ob.id === 'tray' ? [].concat.apply([], objectById(ob.id).map(tilesOf)) : tilesOf(ob);
    var sub = ob.hint, said = '';
    if (ob.id === 'hub' && W.today && W.today.length) {
      var t = W.today, cnt = function (re) { return t.filter(function (x) { return re.test(x.state); }).length; };
      sub = 'Today: ' + cnt(/^(ok|nothing|reported)$/) + ' done, ' + cnt(/^(running|due)$/) + ' due, ' + cnt(/^upcoming$/) + ' to come' + (cnt(/^(failed|stalled|missed|unseen)$/) ? ', ' + cnt(/^(failed|stalled|missed|unseen)$/) + ' missed or failed' : '') + '. A opens Live activity.';
    }
    if (ob.id === 'org') {
      var ns = function (k) { return W.all.filter(function (b) { return (b.t.stand || b.t.status || 'active') === k; }).length; };
      sub = W.all.length + ' on the team: ' + [[ns('active'), 'active'], [ns('test'), 'in test'], [ns('building'), 'being built'], [ns('paused'), 'paused']].filter(function (q) { return q[0]; }).map(function (q) { return q.join(' '); }).join(', ') + '. A opens the chart.';
    }
    if (ob.id === 'log') {
      var ex = 0, lg = 0, bd = 0; W.all.forEach(function (b) { if (b.week) { ex += b.week.exp; lg += b.week.log; bd += b.week.bad; } });
      if (ex) sub = 'This week: ' + lg + ' of ' + ex + ' runs logged' + (bd ? ', ' + bd + ' missed or failed' : '') + '. A opens the Checks board.';
    }
    if (ob.id === 'fboard') { var fp = peopleOn(W.floor), oc = W.objs.filter(function (o) { return o.spare; }).length; sub = floorHere().name + ': ' + fp.length + (fp.length === 1 ? ' person' : ' people') + ', ' + oc + (oc === 1 ? ' open desk' : ' open desks') + '. A opens the building list.'; }
    if (ob.kind === 'shelf') {
      var tl = {}; W.all.forEach(function (b) { (b.t.tools || []).forEach(function (x) { var k = String(x).split(' (')[0]; tl[k] = (tl[k] || 0) + 1; }); });
      var ks = Object.keys(tl).sort(function (p, q) { return tl[q] - tl[p] || p.localeCompare(q); });
      sub = (ks.length ? 'The team uses ' + ks.length + ' tools. Most used: ' + ks.slice(0, 5).map(function (k) { return k + ' (' + tl[k] + ')'; }).join(', ') + '.' : 'No tools are listed on the team yet.') + ' A opens the tool shortcuts.';
    }
    if (ob.open === 'sync' && W.syncNow && W.syncNow.line) sub = W.syncNow.line + ' A opens it.';
    if (ob.id === 'hanger' && W.gateN) sub = W.gateN + (W.gateN === 1 ? ' ask waits' : ' asks wait') + ' at the gate. A opens the Hanger.';
    if (ob.id === 'tray') sub = W.needN ? W.needN + ' waiting' + (W.needUrgent ? ', some urgent' : '') + '. A opens Needs you.' : 'Nothing waits on you. A opens Needs you.';
    if (ob.id === 'chats' || ob.id === 'readtable' || ob.id === 'studies' || ob.shelf) {
      var lb = libraryNow(), sh = lb.shelves.filter(function (s) { return s.id === ob.shelf; })[0], many = function (n, w) { return n + ' ' + w + (n === 1 ? '' : 's'); };
      if (ob.id === 'studies') sub = (lb.courses || lb.topics ? many(lb.courses, 'course') + ' and ' + many(lb.topics, 'topic') + ' from My PD.' : 'What MK studies in My PD.') + ' A opens the list.';
      else if (!lb.ready) sub = 'The library is not switched on yet.';
      else if (ob.id === 'chats') sub = (lb.today ? many(lb.today, 'AI chat') + ' moved since yesterday' : 'No AI chat moved since yesterday') + '; ' + lb.fresh + '. A opens them.';
      else if (ob.id === 'readtable') sub = (lb.quiet ? many(lb.quiet, 'chat') + ' went quiet with work left.' : 'Nothing went quiet with work left.') + ' A opens them.';
      else sub = many(sh ? sh.n : 0, 'chat') + ' on this shelf. A opens it.';
    }
    if (ob.id === 'cabinet' || ob.id === 'phones') {
      var re = ob.id === 'cabinet' ? /gmail|zoho|mail/i : /quo|phone|calls/i, who = W.all.filter(function (b) { return toolsHave(b, re); });
      sub = who.length ? 'Used by ' + who.map(function (b) { return b.name + (b.state ? ' (' + b.state + ')' : ''); }).join(', ') : 'No bot uses these yet.';
      said = ob.id === 'cabinet' ? 'Each email account gets a drawer once its purpose and owner bot are set.' : 'Every org line rings MK for now.';
    }
    return { ob: ob, tiles: tiles, label: ob.label, sub: sub, said: said };
  }
  /** The person or thing on a tile, if any. */
  function thingAt(x, y) {
    var a = botAt(x, y); if (a && a !== W.me) return thingOfBot(a);
    for (var i = 0; i < W.objs.length; i++) { var ob = W.objs[i]; if (x >= ob.x && x < ob.x + ob.w && y >= ob.y && y < ob.y + ob.h) { var t = thingOfObj(ob); if (t) return t; } }
    return null;
  }
  function facing() { return thingAt(W.me.tx + DX[W.me.dir], W.me.ty + DY[W.me.dir]); }
  function use(th) {
    if (!th) return;
    if (th.bot) { talkTo(th.bot); return; }
    if (th.ob && th.ob.tool) { toolAt(th); return; }
    if (th.ob && th.ob.id === 'lift') { liftAt(); return; }
    say(th.label, th.sub, th.said);
    if (th.ob && th.ob.open) W.api.open(th.ob.open);
    if (W.quick) draw(performance.now());
  }
  /** A tool kiosk: name the tool, then Open (a new tab), All tools (the Tools sheet) or Close. */
  function toolAt(th) {
    var t = th.ob.tool;
    say(t.name, t.blurb + ' ' + (t.group === 'JTG' ? 'A JTG tool.' : 'An MKP tool.'), '');
    W.dialog = 'tool-' + t.key;
    choices([
      { label: 'Open', icon: 'external', fn: function () { endTalk(); W.api.tool(t.key); showFacing(); } },
      { label: 'All tools', icon: 'grid', fn: function () { endTalk(); W.api.open('tools'); showFacing(); } },
      { label: 'Close', icon: 'x', fn: function () { endTalk(); showFacing(); } }
    ]);
    if (W.quick) draw(performance.now());
  }
  /** Office lights: on (bright at every hour) unless MK chose lights by the hour on this device. */
  function lampOn() { try { return localStorage.getItem('mkc-world-light') !== 'auto'; } catch (e) { return true; } }
  function setLamp(on) {
    try { localStorage.setItem('mkc-world-light', on ? 'on' : 'auto'); } catch (e) { /* not kept */ }
    W.lamp = !!on; W.lightKey = ''; banner(on ? 'LIGHTS ON' : 'LIGHTS BY THE HOUR'); if (W.quick) draw(performance.now());
  }
  function etTime(ms) {
    var d = new Date(ms), o = { hour: 'numeric', minute: '2-digit', timeZone: 'America/New_York' }, day = new Intl.DateTimeFormat('en-US', { day: 'numeric', timeZone: 'America/New_York' });
    var t = d.toLocaleTimeString('en-US', o); return day.format(d) === day.format(new Date()) ? t : d.toLocaleDateString('en-US', { weekday: 'short', timeZone: 'America/New_York' }) + ' ' + t;
  }
  /** A little talk with a bot: who, how it is, its last line and next run, then Open desk, Chat or Close. */
  function talkTo(a) {
    var sub = [a.title, a.state, a.t.platform ? 'runs on ' + a.t.platform : '', a.needs ? a.needs + ' waiting on you' : '',
      a.today && a.today[1] ? 'today ' + a.today[0] + ' of ' + a.today[1] + ' runs' : '', a.week && a.week.exp ? 'this week ' + a.week.log + ' of ' + a.week.exp : '',
      a.next ? 'next run ' + etTime(a.next) : ''].filter(Boolean).join(' · ');
    say(a.name, sub, a.said);
    W.dialog = a.code;
    choices((a.code === 'pa' && W.api.mail ? [{ label: 'Mail day' + (W.needN ? ' (' + W.needN + ')' : ''), icon: 'mail', fn: function () { endTalk(); W.api.mail(); } }] : []).concat([
      { label: 'Open desk', icon: 'external', fn: function () { endTalk(); W.api.open(a.code); } },
      { label: 'Chat', icon: 'chat', fn: function () { endTalk(); W.api.talk(a.code); } },
      { label: 'Close', icon: 'x', fn: function () { endTalk(); showFacing(); } }
    ]));
    if (W.quick) draw(performance.now());
  }
  function endTalk() { W.dialog = null; choices([]); }
  function choices(list) {
    var box = W.box.c; box.textContent = ''; box.hidden = !list.length;
    list.forEach(function (o, i) { var b = document.createElement('button'); b.type = 'button'; b.className = i ? 'wch' : 'wch first'; W.api.label(b, o.icon, o.label); b.addEventListener('click', o.fn); box.appendChild(b); });
  }
  /** Walk MK next to a thing, then open it. */
  function goUse(th) {
    if (W.ride) rideSkip();
    var me = W.me, avoid = {}; bodies().forEach(function (a) { avoid[a.ty * W.map.w + a.tx] = true; });
    if (th.tiles.some(function (p) { return Math.abs(p[0] - me.tx) + Math.abs(p[1] - me.ty) === 1; }) && !me.path.length) { faceToward(me, th.tiles); use(th); return; }
    var goals = standFor(th.tiles, avoid), p = goals.length ? route(me.tx, me.ty, goalMap(goals), avoid) : null;
    if (!p) { say(th.label, th.sub, th.said); return; }
    W.pending = th; say(th.label, 'Walking over…', '');
    walkMe(p);
  }
  function walkMe(p) {
    var me = W.me;
    if (W.dialog) endTalk();
    if (W.quick) { if (p.length) { var last = p[p.length - 1]; me.tx = last[0]; me.ty = last[1]; me.px = me.tx * T; me.py = me.ty * T; if (p.length > 1) { var pr = p[p.length - 2]; me.dir = last[0] > pr[0] ? 3 : last[0] < pr[0] ? 2 : last[1] < pr[1] ? 1 : 0; } } me.path = []; arrive(me); draw(performance.now()); return; }
    me.path = p; me.moved = 0; W.target = p.length > 1 ? p[p.length - 1] : null; if (!p.length) arrive(me); kick();
  }
  function tryStep(d) {
    var me = W.me, nx = me.tx + DX[d], ny = me.ty + DY[d];
    if (W.dialog) endTalk();
    me.dir = d;
    if (!walkable(nx, ny) || botAt(nx, ny)) { showFacing(); if (W.quick) draw(performance.now()); return false; }
    W.pending = null; walkMe([[nx, ny]]); return true;
  }
  /** A press on the pad or an arrow key: the first press turns MK, the next ones walk. */
  function stepMe(d) {
    if (W.ride) rideSkip();
    if (W.scene) { mailSkip(); return; }
    var me = W.me; if (me.path.length) { W.queued = d; return; }
    if (me.dir !== d) { me.dir = d; showFacing(); if (W.quick) draw(performance.now()); return; }
    tryStep(d);
  }
  function pressA() {
    if (W.ride) rideSkip();
    if (W.scene) { mailSkip(); return; }
    buzz();
    if (W.dialog) { var f = W.box.c.querySelector('button'); if (f) f.click(); return; }
    var th = facing(); if (th) use(th); else say('Nothing here', 'Face a desk, a person or a sign, then press ' + (W.full ? 'Enter' : 'A') + '.', '');
  }
  function pressB() {
    if (W.ride) rideSkip();
    if (W.scene) { mailSkip(); return; }
    buzz();
    if (W.menuOn) { menu(false); return; }
    if (W.dialog) { endTalk(); showFacing(); return; }
    W.api.open('tray'); say('Needs you', W.needN ? W.needN + ' waiting.' : 'Nothing waits on you.', '');
  }
  /** The text box: what MK faces. A quiet call (a data refresh) only refreshes the box if it still shows that thing. */
  function showFacing(quietly) {
    var th = facing();
    if (quietly && W.boxSet && (!th || th.label !== W.boxKey)) return;
    if (th) say(th.label, th.sub, th.said);
    else if (W.full) say('MK', 'Walk with the arrow keys or WASD. Enter opens; B shows Needs you' + (W.needN ? ' (' + W.needN + ')' : '') + '; ? lists the keys.', '');
    else say('MK', 'Tap a desk or a sign, or walk with the pad. A opens; B shows Needs you' + (W.needN ? ' (' + W.needN + ')' : '') + '.', '');
  }
  /** The text box's portrait: the bot MK faces (its standing frame), the thing (its art), or MK himself. */
  function boxFace(head) {
    var pc = W.box.p; if (!pc) return;
    var c = pc.getContext('2d'), th = W.dialog && W.byCode[W.dialog] ? thingOfBot(W.byCode[W.dialog]) : facing();
    c.clearRect(0, 0, pc.width, pc.height); c.imageSmoothingEnabled = false;
    var a = W.scene ? W.byCode.pa : th && th.bot && th.label === head ? th.bot : null, ob = th && th.ob && th.label === head ? th.ob : null;
    if (ob && ob.kind) {
      var img = art(ob.kind, PLATED[ob.kind] ? ob.plate : ''), k = Math.min(2, Math.floor(pc.width / img.width), Math.floor(pc.height / img.height)) || 1;
      c.drawImage(img, 0, 0, img.width, img.height, Math.round((pc.width - img.width * k) / 2), Math.round((pc.height - img.height * k) / 2), img.width * k, img.height * k);
    } else {
      var sh = (a || W.me).sheet; if (sh) c.drawImage(sh, 0, 3, T, T, 0, 0, pc.width, pc.height); // the head and shoulders of the standing frame
    }
  }
  /** Fill the text box. The words type out on screen (instant under reduced motion); screen readers get them whole. */
  function say(head, sub, said) {
    if (W.full && sub) sub = String(sub).replace(/\bA (opens|closes|presses|picks)\b/g, 'Enter $1'); // in full screen the keys speak
    var same = W.boxSet && W.boxKey === head && W.boxSub === sub;
    W.boxSet = true; W.boxKey = head; W.boxSub = sub;
    boxFace(head);
    W.box.h.textContent = head || ''; W.box.q.textContent = said ? '“' + String(said).slice(0, 160) + '”' : ''; W.box.q.hidden = !said;
    W.box.sr.textContent = [head, sub, said].filter(Boolean).join('. ');
    clearTimeout(W.typing); var full = sub || '';
    if (W.quick || same || !full) { W.box.s.textContent = full; return; }
    var n = 0, step = Math.max(1, Math.ceil(full.length / 45));
    (function type() { n = Math.min(full.length, n + step); W.box.s.textContent = full.slice(0, n); if (n < full.length) W.typing = setTimeout(type, 22); })();
  }

  /* ---------- the loop ---------- */
  function frame(now) {
    W.raf = 0;
    if (!W.on || document.hidden || W.visible === false) return;
    var dt = Math.min(100, now - (W.last || now)); W.last = now;
    if (W.scene) { if (W.scene.kind === 'sync') syncTick(now, dt); else mailTick(now, dt); }
    if (W.ride) rideTick(now);
    if (!W.quick && now > (W.nextAmbient || 0)) { if (W.nextAmbient) ambient(Date.now()); W.nextAmbient = now + 9000 + Math.random() * 14000; }
    W.bots.concat([W.me]).forEach(function (a) { move(a, dt); });
    var me = W.me;
    if (!me.path.length) {
      if (W.queued != null) { var q = W.queued; W.queued = null; if (me.dir === q) tryStep(q); else me.dir = q; }
      else if (W.held) { if (me.dir !== W.held.d) { me.dir = W.held.d; W.held.since = now; showFacing(); } else if (W.held.moved || now - W.held.since > 140) { if (tryStep(W.held.d)) W.held.moved = true; } }
    }
    // Full speed only while someone walks; otherwise about 8 frames a second, enough for typing and blinking.
    var moving = !!((W.scene && W.scene.step !== 'hold') || W.ride || W.held || W.queued != null || me.path.length || W.bots.some(function (a) { return a.path && a.path.length; }));
    if (now - (W.drawn || 0) >= (W.ride ? 15 : moving ? 33 : 120)) { W.drawn = now; draw(now); }
    if (moving) W.raf = requestAnimationFrame(frame);
    else W.timer = setTimeout(function () { W.timer = 0; if (W.on && !W.raf) W.raf = requestAnimationFrame(frame); }, 120);
  }
  function move(a, dt) {
    if (a.path && a.path.length) {
      var nx = a.path[0][0] * T, ny = a.path[0][1] * T, dx = nx - a.px, dy = ny - a.py, step = SPEED * dt * (a.fast || (a === W.me && W.run ? 2 : 1)), dist = Math.abs(dx) + Math.abs(dy);
      if (dx || dy) a.dir = Math.abs(dx) > Math.abs(dy) ? (dx < 0 ? 2 : 3) : (dy < 0 ? 1 : 0);
      if (dist <= step) {
        a.px = nx; a.py = ny; a.tx = a.path[0][0]; a.ty = a.path[0][1]; a.path.shift(); a.moved += dist;
        if (a === W.me && a.path.length) { var rm = roomOf(a.tx, a.ty); if (rm && rm !== W.room) { banner(rm); W.room = rm; } }
        if (!a.path.length) arrive(a);
      }
      else { if (dx) a.px += (dx < 0 ? -1 : 1) * Math.min(step, Math.abs(dx)); else a.py += (dy < 0 ? -1 : 1) * Math.min(step, Math.abs(dy)); a.moved += step; }
    } else if (a.job && a.job.phase === 'stay') {
      a.wait -= dt; if (a.wait <= 0) { freeMeetSeat(a); goHome(a); }
    }
  }
  function kick() {
    if (!W || !W.on || W.quick || document.hidden || W.visible === false) return;
    if (W.timer) { clearTimeout(W.timer); W.timer = 0; }
    if (!W.raf) { W.last = 0; W.raf = requestAnimationFrame(frame); }
  }
  function stop() { if (!W) return; if (W.raf) { cancelAnimationFrame(W.raf); W.raf = 0; } if (W.timer) { clearTimeout(W.timer); W.timer = 0; } }

  /* ---------- Mail day: Pia brings the mail to MK's desk ---------- */
  /**
   * The scene in four steps. page: a sign, Pia looks up. walk: MK sits down at his desk while Pia comes over with the
   * mail, the view on her. zoom: the view closes in on the two of them, one whole pixel of scale at a time. hold: the
   * cards are up (app.js), and the floor waits as it is until mailEnd(). Nothing here reads or writes the office's data.
   */
  function mailScene(n, done) {
    if (W.scene) return;
    toLobby();
    var pia = W.byCode && W.byCode.pa, tray = objectById('tray')[0];
    if (!W.on || W.quick || W.visible === false || document.hidden || !pia || !tray) { done(); return; }
    if (W.menuOn) menu(false); if (W.dialog) endTalk();
    W.pending = null; W.queued = null; W.held = null; W.keysDown = []; W.target = null;
    var me = W.me, seat = [tray.x, tray.y + 1], beside = [tray.x - 1, tray.y + 1];
    var sc = W.scene = { step: 'page', at: performance.now(), n: n, done: done, seat: seat, look: { px: me.px, py: me.py }, mid: { px: (tray.x - 0.25) * T, py: (tray.y + 0.6) * T } };
    // MK takes his chair, quickly from wherever he is
    var mp = route(me.tx, me.ty, goalMap([seat])) || []; me.path = mp; me.moved = 0; me.fast = Math.max(2, mp.length * 250 / 1500); if (!mp.length) mailArrive(me);
    // Pia leaves whatever she was doing
    freeMeetSeat(pia); pia.gid = null; pia.path = []; pia.bubble = ''; pia.job = { mail: true, tiles: [seat], stay: 1e9, phase: 'wait' };
    pia.flash = { emote: '!', until: Date.now() + 900 };
    var goals = walkable(beside[0], beside[1]) ? [beside] : standFor([seat], null);
    sc.path = route(pia.tx, pia.ty, goalMap(goals)) || [];
    banner('PAGING PIA'); buzz(); say(piaName(), 'On my way with the mail.', ''); W.cv.focus({ preventScroll: true });
    setTimeout(function () { if (W.scene === sc) mailDone(); }, 9500); kick(); // whatever happens on the floor, the cards open
  }
  /** Mail day and the daily sync play in the lobby: MK is taken there first, without the doors. */
  function toLobby() { W.ride = null; if (W.on && !W.quick && W.visible !== false && !document.hidden && W.floor !== lobbyKey()) land(lobbyKey()); }
  function piaName() { var a = W.byCode && W.byCode.pa; return (a && (a.name || (a.t && a.t.name))) || 'Pia'; }
  function mailArrive(a) {
    var sc = W.scene;
    if (a === W.me) { a.tx = sc.seat[0]; a.ty = sc.seat[1]; a.px = a.tx * T; a.py = a.ty * T; a.path = []; a.seated = true; a.sitDir = 1; a.dir = 1; a.ox = 8; a.fast = 0; sc.sat = true; return; }
    a.job.phase = 'stay'; a.wait = 1e9; a.fast = 0; faceToward(a, a.job.tiles); sc.here = true;
  }
  function mailTick(now, dt) {
    var sc = W.scene, pia = W.byCode.pa, age = now - sc.at;
    if (!pia || age > 9000) { mailDone(); return; }
    if (sc.step === 'page' && age > 520) {
      sc.step = 'walk'; pia.seated = false; pia.ox = 0; pia.carry = true; pia.moved = 0; pia.job.phase = 'go'; pia.lastJob = Date.now();
      pia.fast = Math.max(1.5, sc.path.length * 250 / 2600); pia.path = sc.path; if (!pia.path.length) mailArrive(pia);
    }
    // the view: to Pia, then with her; to the middle of the desk once she is there
    var to = sc.here ? sc.mid : posOf(pia), k = Math.min(1, dt * (sc.here ? 0.008 : 0.012));
    if (sc.step !== 'hold') { sc.look.px += ((to.px == null ? to.x : to.px) - sc.look.px) * k; sc.look.py += ((to.py == null ? to.y : to.py) - sc.look.py) * k; }
    if (sc.step === 'walk' && sc.here && sc.sat) { sc.step = 'zoom'; sc.z = now; mailZoom(0); pia.speech = { text: 'MAIL DAY', until: Date.now() + 60000 }; say(piaName(), sc.n ? 'Mail day. ' + sc.n + (sc.n === 1 ? ' thing needs you.' : ' things need you.') : 'Nothing needs you. The tray is empty.', ''); }
    if (sc.step === 'zoom') { var f = Math.min(1, (now - sc.z) / 750); mailZoom(f * f * (3 - 2 * f)); if (now - sc.z > 1350) mailDone(); }
  }
  /** Close in by f (0 to 1): the screen keeps its size, the scale goes up a whole pixel at a time. */
  function mailZoom(f) {
    var sc = W.scene;
    if (!sc.S0) { sc.S0 = W.S; sc.cw = W.cv.width * W.S; sc.ch = W.cv.height * W.S; sc.S1 = Math.max(W.S + 1, Math.min(12, Math.floor(sc.cw / (4.6 * T)))); W.screen.style.height = W.screen.offsetHeight + 'px'; W.screen.style.alignItems = 'center'; }
    var S = Math.round(sc.S0 + (sc.S1 - sc.S0) * f); if (S === sc.S && f) return; sc.S = S;
    W.cv.width = Math.floor(sc.cw / S); W.cv.height = Math.floor(sc.ch / S); W.cols = W.cv.width / T; W.rows = W.cv.height / T;
    W.cv.style.width = W.cv.width * S + 'px'; W.cv.style.height = W.cv.height * S + 'px'; W.ctx.imageSmoothingEnabled = false;
  }
  function mailDone() { var sc = W.scene; if (!sc || sc.step === 'hold') return; sc.step = 'hold'; stop(); sc.done(); }
  /** A key or a tap while the scene plays: straight to the cards. */
  function mailSkip() { mailDone(); }
  function mailEnd() {
    var sc = W.scene; if (!sc) return; W.scene = null;
    W.screen.style.height = ''; W.screen.style.alignItems = '';
    if (sc.kind === 'sync') { syncLeave(sc); return; }
    var me = W.me, pia = W.byCode.pa, tray = objectById('tray')[0]; // the floor may have grown since
    me.path = []; me.tx = tray ? tray.x : sc.seat[0]; me.ty = tray ? tray.y + 1 : sc.seat[1]; me.px = me.tx * T; me.py = me.ty * T; me.seated = false; me.ox = 0; me.fast = 0; me.dir = 1;
    if (pia) { pia.speech = null; pia.carry = false; pia.fast = 0; if (pia.job && pia.job.mail) { if (sc.here) { delete pia.job.mail; goHome(pia); } else home(pia); } }
    if (!W.on) return;
    fit(); showFacing(); if (W.quick) draw(performance.now()); else kick();
  }

  /* ---------- the daily sync: MK walks into the small boardroom ---------- */
  /**
   * MK goes to his seat in the small boardroom while Pia and Sloane take theirs (or already sit there), the view on
   * him; once all three sit, the view closes in on the table and app.js opens the sync. The same steps, skip and
   * time limit as Mail day (mailDone, mailZoom, mailEnd).
   */
  function syncScene(n, done) {
    if (W.scene) return;
    toLobby();
    var tb = objectById('stable')[0], who = ['pa', 'ea'].map(function (k) { return W.byCode && W.byCode[k]; }).filter(Boolean);
    if (!W.on || W.quick || W.visible === false || document.hidden || !tb || !who.length) { done(); return; }
    if (W.menuOn) menu(false); if (W.dialog) endTalk();
    W.pending = null; W.queued = null; W.held = null; W.keysDown = []; W.target = null;
    Object.keys(W.gath).forEach(function (k) { if (W.gath[k].room === 'small' && W.gath[k].kind !== 'sync') adjourn(k); });
    var me = W.me, s = W.halls.small[4], sc = W.scene = { kind: 'sync', step: 'walk', at: performance.now(), n: n, done: done, seat: [s.x, s.y], spot: s, took: [], who: who, look: { px: me.px, py: me.py }, mid: { px: (tb.x + 1) * T, py: (tb.y + 0.1) * T } };
    who.forEach(function (a, i) {
      if (a.job && W.halls.small.indexOf(a.job.seat) >= 0) return;
      takeSeat(a, W.halls.small[i], 'scene', false); a.fast = Math.max(2, a.path.length * 250 / 2200); sc.took.push(a.code);
    });
    var mp = route(me.tx, me.ty, goalMap([sc.seat])) || []; me.path = mp; me.moved = 0; me.fast = Math.max(1.6, mp.length * 250 / 2600);
    if (!mp.length) syncSat();
    banner('DAILY SYNC'); buzz(); say('Daily sync', 'Into the small boardroom with ' + who.map(function (a) { return a.name; }).join(' and ') + '.', ''); W.cv.focus({ preventScroll: true });
    setTimeout(function () { if (W.scene === sc) mailDone(); }, 8000); kick(); // whatever happens on the floor, the sync opens
  }
  function syncSat() {
    var sc = W.scene, me = W.me; me.tx = sc.seat[0]; me.ty = sc.seat[1]; me.px = me.tx * T; me.py = me.ty * T; me.path = []; me.fast = 0;
    me.seated = true; me.sitDir = 1; me.dir = 1; me.ox = 0; me.seat = sc.spot; sc.sat = true;
  }
  function syncTick(now, dt) {
    var sc = W.scene, me = W.me, age = now - sc.at, in_ = sc.who.every(function (a) { return a.seated; });
    if (age > 7600) { mailDone(); return; }
    var to = sc.sat ? sc.mid : { px: me.px, py: me.py }, k = Math.min(1, dt * 0.01);
    if (sc.step !== 'hold') { sc.look.px += (to.px - sc.look.px) * k; sc.look.py += (to.py - sc.look.py) * k; }
    if (sc.step === 'walk' && sc.sat && in_) { sc.step = 'zoom'; sc.z = now; mailZoom(0); sc.who[0].speech = { text: 'DAILY SYNC', until: Date.now() + 60000 }; say('Daily sync', sc.n ? sc.n + (sc.n === 1 ? ' thing' : ' things') + ' for you today.' : 'Nothing waits on you today.', ''); }
    if (sc.step === 'zoom') { var f = Math.min(1, (now - sc.z) / 750); mailZoom(f * f * (3 - 2 * f)); if (now - sc.z > 1350) mailDone(); }
  }
  /** The sync is over: MK stands by the door; the leads go home unless their meeting is still on. */
  function syncLeave(sc) {
    var me = W.me, at = walkable(sc.seat[0], sc.seat[1] + 1) ? [sc.seat[0], sc.seat[1] + 1] : [13, W.map.ry + 1];
    me.path = []; me.tx = at[0]; me.ty = at[1]; me.px = me.tx * T; me.py = me.ty * T; me.seated = false; me.seat = null; me.ox = 0; me.fast = 0; me.dir = 1;
    sc.who.forEach(function (a) { a.speech = null; a.fast = 0; if (a.gid === 'scene') { a.gid = null; freeMeetSeat(a); if (W.quick) home(a); else goHome(a); } });
    if (!W.on) return;
    sync(); fit(); showFacing(); if (W.quick) draw(performance.now()); else kick();
  }

  /**
   * The close-up over the daily sync, for every layout: Pia and Sloane behind the table, MK across from them, a paper
   * for each thing that waits on him. Whoever speaks (say(code)) has the three dots.
   * o: { pia, sloane: team members, n: how many wait }. Returns { say(code), left(n), clear(), stop() }.
   */
  function roomScene(cv, o) {
    var P = palette(), quick = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), c = cv.getContext('2d');
    var pia = sheetFor(specFor(o.pia, P), P), slo = sheetFor(specFor(o.sloane, P), P), mk = sheetFor(meSpec(), P), table = canvas(48, 32), chair = canvas(16, 16), plant = canvas(16, 24), tree = etMonth() === 12;
    DRAW.stable(table.getContext('2d'), P); outline(table, P.line); DRAW.chair(chair.getContext('2d'), P); outline(chair, P.line); DRAW[tree ? 'tree' : 'plant'](plant.getContext('2d'), P); outline(plant, P.line);
    var H = 68, st = { n: o.n, who: '', at: performance.now(), clear: false, raf: 0, on: true };
    function size() { var w = cv.clientWidth || 360, S = window.innerHeight >= 760 ? 3 : 2; cv.width = Math.max(110, Math.floor(w / S)); cv.height = H; cv.style.height = H * S + 'px'; c.imageSmoothingEnabled = false; }
    function person(sh, pose, dir, x, y) { c.drawImage(sh, POSES.indexOf(pose) * T, dir * PH, T, PH, x, y - (PH - T), T, PH); }
    function dots(x, y, now) {
      r(c, P.line, x + 1, y, 11, 1); r(c, P.line, x, y + 1, 13, 7); r(c, P.line, x + 1, y + 8, 11, 1); r(c, P.line, x + 5, y + 9, 2, 1); r(c, P.paper, x + 1, y + 1, 11, 7);
      var k = quick ? 3 : 1 + Math.floor(now / 340) % 3; for (var i = 0; i < k; i++) r(c, P.line, x + 3 + i * 3, y + 4, 1, 1);
    }
    function paint(now) {
      var w = cv.width, m = Math.round(w / 2), tx = m - 24, ty = 30, i, j;
      r(c, P.wallT, 0, 0, w, 3); r(c, P.wallTL, 0, 3, w, 1); r(c, P.face, 0, 4, w, 13); r(c, P.faceD, 0, 15, w, 1); r(c, P.base, 0, 16, w, 2);
      r(c, P.small, 0, 18, w, H - 18); c.fillStyle = P.smallD; for (j = 20; j < H; j += 4) for (i = (j % 8 ? 2 : 0); i < w; i += 4) c.fillRect(i, j, 1, 1);
      // the screen on the wall
      var lab = st.clear ? 'ALL CLEAR' : 'DAILY SYNC', sw = lab.length * 4 + 9, sx = m - Math.round(sw / 2); r(c, P.dark, sx, 3, sw, 11); r(c, P.screen, sx + 1, 4, sw - 2, 9); text(c, lab, sx + 5, 6, st.clear ? P.good : P.glow);
      c.drawImage(plant, 5, 17); c.drawImage(plant, w - 21, 17);
      // Pia and Sloane behind the table: whoever speaks leans up a pixel now and then
      [[pia, 'pa', tx + 1], [slo, 'ea', tx + 31]].forEach(function (q, k) {
        var on = st.who === q[1], up = on && !quick && Math.floor(now / 300) % 4 === 0 ? 1 : 0, shut = !quick && (now + k * 1900) % 4700 < 140;
        c.drawImage(chair, q[2], 21); person(q[0], shut ? 'blink' : on && !quick && Math.floor(now / 280) % 2 ? 'sit2' : 'sit1', 0, q[2], 21 - up); if (on) dots(q[2] + (k ? 15 : -12), 15, now);
      });
      r(c, P.shadow, tx + 2, ty + 28, 44, 2); c.drawImage(table, 0, 0, 48, 32, tx, ty, 48, 32);
      var h = Math.min(st.n, 10); for (i = 0; i < h; i++) r(c, i % 2 ? shade(P.paper, -0.08) : P.paper, tx + 20 + (i % 3 === 1 ? 1 : 0), ty + 14 - i, 8, 1); if (h) r(c, P.amber, tx + 23, ty + 14 - h + 1, 2, 1);
      // MK on the near side, his back to us
      person(mk, 'sit1', 1, m - 8, 49); c.drawImage(chair, m - 8, 55);
      if (st.clear) for (i = 0; i < 11; i++) if (quick || (Math.floor(now / 220) + i) % 3) r(c, [P.amber, P.pa, P.good, P.c5][i % 4], (m - 55 + i * 11 + (i % 2) * 3) | 0, 20 + ((i * 7) % 12), 1 + (i % 2), 1 + (i % 2));
    }
    var last = 0;
    function loop(now) { st.raf = 0; if (!st.on || document.hidden) return; if (now - last > 120) { last = now; paint(now); } st.raf = requestAnimationFrame(loop); }
    function wake() { if (st.on && !quick && !st.raf && !document.hidden) st.raf = requestAnimationFrame(loop); }
    function resize() { size(); paint(performance.now()); }
    resize(); wake(); window.addEventListener('resize', resize); document.addEventListener('visibilitychange', wake);
    var again = function () { paint(performance.now()); };
    return {
      say: function (k) { st.who = k || ''; again(); }, left: function (n) { st.n = n; again(); }, clear: function () { st.n = 0; st.who = ''; st.clear = true; again(); },
      stop: function () { st.on = false; if (st.raf) cancelAnimationFrame(st.raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', wake); }
    };
  }

  /**
   * The close-up over the cards, for every layout: MK at his desk, Pia beside him with the mail, and the pile on the
   * desk as tall as what is left. Draws on the canvas it is given; needs no World to be open.
   * o: { pia: a team member, n: how many wait, here: Pia is already at the desk }. Returns { left(n), clear(), stop() }.
   */
  function deskScene(cv, o) {
    var P = palette(), quick = !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), c = cv.getContext('2d');
    var pia = sheetFor(specFor(o.pia, P), P), mk = sheetFor(meSpec(), P), desk = canvas(32, 24), plant = canvas(16, 24), tree = etMonth() === 12;
    DRAW.mkdesk(desk.getContext('2d'), P); outline(desk, P.line); DRAW[tree ? 'tree' : 'plant'](plant.getContext('2d'), P); outline(plant, P.line);
    var H = 50, st = { n: o.n, x: o.here ? null : -20, hop: -1e9, clear: false, raf: 0, on: true, t0: performance.now() };
    function size() { var w = cv.clientWidth || 360, S = window.innerHeight >= 760 ? 3 : 2; cv.width = Math.max(100, Math.floor(w / S)); cv.height = H; cv.style.height = H * S + 'px'; c.imageSmoothingEnabled = false; }
    function person(sh, pose, dir, x, y) { c.drawImage(sh, POSES.indexOf(pose) * T, dir * PH, T, PH, x, y - (PH - T), T, PH); }
    function paint(now) {
      var w = cv.width, dx = Math.round(w / 2) - 6, dy = 24, stand = dx - 21, i;
      // wall, skirting, floor
      r(c, P.wallT, 0, 0, w, 4); r(c, P.wallTL, 0, 4, w, 1); r(c, P.face, 0, 5, w, 13); r(c, P.faceD, 0, 16, w, 1); r(c, P.base, 0, 17, w, 2); r(c, P.floor, 0, 19, w, H - 19);
      for (i = 0; i < 4; i++) { r(c, P.floorD, 0, 26 + i * 8, w, 1); for (var q = (i % 2) * 12 + 6; q < w; q += 24) r(c, P.floorD, q, 19 + i * 8 - (i ? 0 : 0), 1, 7); }
      r(c, P.cpa, dx - 30, 36, 72, 12); r(c, P.cpaD, dx - 30, 36, 72, 1); r(c, P.cpaD, dx - 30, 47, 72, 1);
      // the sign on the wall
      var sw = 9 * 4 + 5, sx = Math.max(2, dx - 35); r(c, P.line, sx, 6, sw, 9); r(c, P.pa, sx + 1, 7, sw - 2, 7); text(c, st.clear ? 'ALL CLEAR' : 'MAIL DAY', sx + (st.clear ? 3 : 5), 8, P.scheme === 'dark' ? P.line : '#ffffff');
      c.drawImage(plant, 6, 18);
      // MK behind his desk, the desk, the pile
      r(c, P.dark, dx + 11, dy - 7, 10, 10);
      person(mk, !quick && (now % 4600 < 140) ? 'blink' : 'sit1', 0, dx + 8, dy - 6);
      r(c, P.shadow, dx + 2, dy + 22, 28, 2); c.drawImage(desk, 0, 0, 32, 24, dx, dy, 32, 24);
      var h = Math.min(st.n, 14); for (i = 0; i < h; i++) r(c, i % 2 ? shade(P.paper, -0.08) : P.paper, dx + 4 + (i % 3 === 1 ? 1 : 0), dy + 13 - i, 8, 1); if (h) r(c, P.pa, dx + 7, dy + 13 - h + 1, 2, 1);
      // Pia
      var walk = false, x = stand; if (st.x != null) { x = st.x; walk = true; }
      var hop = now - st.hop, up = !quick && hop < 260 ? Math.round(Math.sin(hop / 260 * Math.PI) * 4) : 0, ph = Math.floor(Math.abs(x + 40) / 7) % 4, step = ph === 0 ? 1 : ph === 2 ? 2 : 0;
      r(c, P.shadow, Math.round(x) + 3, dy + 20, 10, 2);
      person(pia, walk ? 'carry' + step : st.n && !st.clear ? 'carry0' : 'stand', walk ? 3 : hop < 420 ? 3 : 0, Math.round(x), dy + 6 - up);
      if (st.clear) for (i = 0; i < 9; i++) if (quick || (Math.floor(now / 220) + i) % 3) r(c, [P.amber, P.pa, P.good, P.c5][i % 4], (dx - 34 + i * 11 + (i % 2) * 3) | 0, 21 + ((i * 7) % 12), 1 + (i % 2), 1 + (i % 2));
    }
    var last = 0;
    function loop(now) {
      st.raf = 0; if (!st.on || document.hidden) return;
      if (st.x != null) { st.x += Math.min(60, now - (st.seen || now)) * 0.075; if (st.x >= Math.round(cv.width / 2) - 27) { st.x = null; st.hop = now; } } st.seen = now;
      if (now - last > (st.x != null || now - st.hop < 500 || st.clear ? 33 : 120)) { last = now; paint(now); }
      st.raf = requestAnimationFrame(loop);
    }
    function wake() { if (st.on && !quick && !st.raf && !document.hidden) { st.seen = 0; st.raf = requestAnimationFrame(loop); } }
    function resize() { size(); paint(performance.now()); }
    if (quick) st.x = null; resize(); wake();
    window.addEventListener('resize', resize); document.addEventListener('visibilitychange', wake);
    return {
      left: function (n) { st.n = n; st.hop = performance.now(); if (quick) paint(st.hop); },
      clear: function () { st.n = 0; st.clear = true; st.hop = performance.now(); if (quick) paint(st.hop); },
      stop: function () { st.on = false; if (st.raf) cancelAnimationFrame(st.raf); window.removeEventListener('resize', resize); document.removeEventListener('visibilitychange', wake); }
    };
  }

  /* ---------- the page around the screen ---------- */
  /**
   * Size the screen in whole tiles at a whole-number scale. In full screen it fills the space it has: the whole floor
   * when it fits at 3x or more, else about 20 x 12 tiles, then MK's zoom (+ and -, kept on the device).
   */
  function fit() {
    if (!W.map || (W.scene && W.scene.S0)) return;
    var m = W.map, S;
    if (W.full) {
      var aw = W.screen.clientWidth || 320, ah = W.screen.clientHeight || 240;
      var all = Math.floor(Math.min(aw / (m.w * T), ah / (m.h * T))), base = all >= 3 ? all : Math.floor(Math.min(aw / (20 * T), ah / (12 * T)));
      S = Math.max(1, Math.min(8, Math.max(2, base) + (W.zoom || 0)));
      while (S > 1 && (aw < 8 * T * S || ah < 6 * T * S)) S--;
      W.cols = Math.max(1, Math.min(m.w, Math.floor(aw / (T * S)))); W.rows = Math.max(1, Math.min(m.h, Math.floor(ah / (T * S))));
    } else {
      var avail = W.screen.clientWidth || 320, wide = window.matchMedia && window.matchMedia('(min-width: 900px)').matches;
      S = Math.floor(avail / (m.w * T));
      if (S >= 2) { W.cols = m.w; S = Math.min(S, 3); } else { S = avail >= 8 * T * 2 ? 2 : 1; W.cols = Math.max(8, Math.min(m.w, Math.floor(avail / (T * S)))); }
      var maxH = Math.max(T * S * 8, Math.round(window.innerHeight * (wide ? 0.56 : 0.46)));
      W.rows = Math.max(8, Math.min(m.h, Math.floor(maxH / (T * S))));
    }
    W.S = S; W.cv.width = W.cols * T; W.cv.height = W.rows * T;
    W.cv.style.width = (W.cols * T * S) + 'px'; W.cv.style.height = (W.rows * T * S) + 'px';
    W.ctx.imageSmoothingEnabled = false;
    draw(performance.now());
  }
  function buildNav() {
    var nav = W.nav; nav.textContent = '';
    var add = function (label, fn) { var b = document.createElement('button'); b.type = 'button'; b.textContent = label; b.addEventListener('click', fn); nav.appendChild(b); return b; };
    W.navBots = {};
    floorsNow().forEach(function (f) { if (f.key !== W.floor) add('Go to floor ' + f.level + ', ' + f.name, function () { goFloor(f.key); }); });
    W.all.forEach(function (a) { W.navBots[a.code] = add(a.name, function () { toPerson(a, function (b) { use(thingOfBot(b)); }); }); });
    W.navNeeds = add('Needs you', function () { W.api.open('tray'); });
    W.objs.filter(function (o) { return o.open && o.open !== 'tray' && o.id !== 'table' && o.kind !== 'lift'; }).forEach(function (o, i, all) {
      if (all.findIndex(function (x) { return x.open === o.open; }) !== i) return;
      add(o.label, function () { use(thingOfObj(o)); });
    });
  }
  function updateNav() {
    if (!W.navBots) return;
    W.all.forEach(function (a) { var b = W.navBots[a.code], f = floorBy(a.floor); if (b) b.textContent = a.name + ', ' + [a.title, f ? 'floor ' + f.level : '', a.state, a.needs ? a.needs + ' waiting on you' : ''].filter(Boolean).join(', '); });
    if (W.navNeeds) W.navNeeds.textContent = 'Needs you' + (W.needN ? ', ' + W.needN + ' waiting' : '');
    if (W.mailN) { W.mailN.hidden = !W.needN; W.mailN.textContent = W.needN > 99 ? '99+' : String(W.needN || ''); }
  }
  /** The Start menu: Needs you, Go to a person, every list, My look and the map, as a pixel box over the screen. */
  function menu(on, page) {
    W.menuOn = !!on; W.menuPage = on ? (page || 'main') : ''; W.menu.hidden = !on; W.startBtn.setAttribute('aria-expanded', on ? 'true' : 'false');
    if (!on) { W.cv.focus({ preventScroll: true }); return; }
    var m = W.menu, add = function (icon, label, fn, cls) { var b = document.createElement('button'); b.type = 'button'; if (cls) b.className = cls; W.api.label(b, icon, label); b.addEventListener('click', fn); m.appendChild(b); return b; };
    m.textContent = '';
    if (page === 'go') {
      m.appendChild(Object.assign(document.createElement('strong'), { textContent: 'Go to' }));
      floorsNow().forEach(function (f) {
        var on = peopleOn(f.key); if (!on.length) return;
        m.appendChild(Object.assign(document.createElement('small'), { className: 'wfl', textContent: f.level + ' ' + f.name }));
        on.forEach(function (a) { add(a.needs ? 'inbox' : 'chevR', a.name + (a.needs ? ' (' + a.needs + ')' : ''), function () { menu(false); toPerson(a, function (b) { goUse(thingOfBot(b)); }); }); });
      });
      add('chevL', 'Back', function () { menu(true); }, 'wback');
    } else if (page === 'floors') {
      m.appendChild(Object.assign(document.createElement('strong'), { textContent: 'Floors' }));
      floorsNow().slice().reverse().forEach(function (f) { var b = add(f.key === W.floor ? 'check' : f.level > floorHere().level ? 'chevU' : 'chevD', f.level + ' ' + f.name + ' (' + peopleOn(f.key).length + ')', function () { menu(false); goFloor(f.key); }); if (f.key === W.floor) b.setAttribute('aria-current', 'true'); });
      add('layers', 'All floors at once', function () { cutaway(); });
      add('building', 'Who sits where', function () { menu(false); W.api.open('floors'); });
      add('chevL', 'Back', function () { menu(true); }, 'wback');
    } else if (page === 'look') {
      m.appendChild(Object.assign(document.createElement('strong'), { textContent: 'My look' }));
      var cur = meSpec();
      [['skin', 'Skin'], ['hair', 'Hair'], ['style', 'Style'], ['shirt', 'Shirt']].forEach(function (k) {
        var row = document.createElement('div'), list = LOOKS[k[0]], i = Math.max(0, list.indexOf(cur[k[0]])); row.className = 'wlook';
        var lab = document.createElement('span'); lab.textContent = k[1]; row.appendChild(lab);
        var sw = document.createElement('span'); sw.className = 'wsw'; if (k[0] === 'style') sw.textContent = cur.style; else sw.style.background = cur[k[0]]; row.appendChild(sw);
        [[-1, 'chevL', 'previous'], [1, 'chevR', 'next']].forEach(function (d) {
          var b = document.createElement('button'); b.type = 'button'; W.api.label(b, d[1], ''); b.setAttribute('aria-label', k[1] + ', ' + d[2]);
          b.addEventListener('click', function () {
            var o = {}; try { o = JSON.parse(localStorage.getItem('mkc-world-me') || '{}') || {}; } catch (e) { o = {}; }
            o[k[0]] = list[(i + d[0] + list.length) % list.length];
            try { localStorage.setItem('mkc-world-me', JSON.stringify(o)); } catch (e) { /* this device only */ }
            W.me.sheet = sheetFor(meSpec(), W.P); draw(performance.now()); menu(true, 'look');
            var again = W.menu.querySelector('[aria-label="' + k[1] + ', ' + d[2] + '"]'); if (again) again.focus();
          });
          row.appendChild(b);
        });
        m.appendChild(row);
      });
      add('chevL', 'Back', function () { menu(true); }, 'wback');
    } else if (page === 'controls') {
      // What every control does: the buttons and taps, then the keys where there is a keyboard (or in full screen).
      var rows = function (head, list) {
        m.appendChild(Object.assign(document.createElement('strong'), { textContent: head }));
        list.forEach(function (k) {
          var row = document.createElement('p'), kb = document.createElement('kbd'); row.className = 'wkey'; kb.textContent = k[0];
          row.appendChild(kb); row.appendChild(document.createTextNode(k[1])); m.appendChild(row);
        });
      };
      var fsShown = W.fsBtn && getComputedStyle(W.fsBtn).display !== 'none';
      rows('Controls', BUTTONS.filter(function (k) { return k[0] !== 'Full screen' || fsShown; }));
      if (W.full || (window.matchMedia && window.matchMedia('(hover: hover) and (pointer: fine)').matches)) rows('Keys', KEYS);
      add('chevL', 'Back', function () { menu(true); }, 'wback');
    } else {
      add('inbox', 'Needs you' + (W.needN ? ' (' + W.needN + ')' : ''), function () { menu(false); W.api.open('tray'); });
      if (W.api.mail) add('mail', 'Mail day: page Pia', function () { menu(false); W.api.mail(); });
      if (W.api.sync) add('calendar', 'Daily sync', function () { menu(false); W.api.open('sync'); });
      add('building', 'Floors…', function () { menu(true, 'floors'); });
      add('chevR', 'Go to…', function () { menu(true, 'go'); });
      [['todos', 'todos', 'To-dos'], ['org', 'org', 'Team chart'], ['activity', 'hub', 'Live activity'], ['hanger', 'hanger', 'The Hanger'], ['sun', 'plan', 'Mission Control'], ['userplus', 'hire', 'Hiring desk'], ['log', 'log', 'Checks board'], ['library', 'library', 'Library'], ['grid', 'tools', 'Tools']].forEach(function (x) {
        add(x[0], x[2], function () { menu(false); W.api.open(x[1]); });
      });
      add('sliders', 'My look', function () { menu(true, 'look'); });
      add('sun', W.lamp !== false ? 'Lights by the hour' : 'Lights on', function () { setLamp(W.lamp === false); menu(false); });
      add('map', W.mini ? 'Hide the map' : 'Show the map', function () { W.mapBtn.click(); menu(true); });
      if (W.api.full) add(W.full ? 'shrink' : 'expand', W.full ? 'Leave full screen' : 'Full screen', function () { menu(false); setFull(!W.full); });
      add('info', 'Controls', function () { menu(true, 'controls'); });
      add('x', 'Close', function () { menu(false); }, 'wback');
    }
    var first = m.querySelector('button'); if (first) first.focus({ preventScroll: true });
  }
  function padButton(api, cls, icon, label, d) {
    var b = document.createElement('button'); b.type = 'button'; b.className = cls; api.label(b, icon, ''); b.setAttribute('aria-label', label);
    b.addEventListener('pointerdown', function (ev) {
      ev.preventDefault(); W.ptr = true;
      var turned = W.me.dir !== d; stepMe(d);
      W.held = W.quick ? null : { d: d, since: performance.now(), moved: !turned }; kick();
    });
    var up = function () { W.held = null; };
    b.addEventListener('pointerup', up); b.addEventListener('pointerleave', up); b.addEventListener('pointercancel', up);
    b.addEventListener('click', function () { if (W.ptr) { W.ptr = false; return; } stepMe(d); });
    b.addEventListener('contextmenu', function (ev) { ev.preventDefault(); });
    return b;
  }

  /** Is any of the screen in view? The observer says so too, but only a moment after the World is shown again. */
  function onScreen() { var q = W.screen.getBoundingClientRect(); return q.bottom >= 0 && q.top <= window.innerHeight; }
  /** Full screen on or off: app.js fills the screen (or the window) and answers through face.full(). */
  function setFull(on) { if (W.api.full) W.api.full(!!on); }
  /** + and - in full screen: one whole-pixel step, kept on the device. */
  function zoom(n) {
    if (!W.full) return;
    W.zoom = Math.max(-3, Math.min(3, (W.zoom || 0) + n));
    try { localStorage.setItem('mkc-world-zoom', String(W.zoom)); } catch (e) { /* this device only */ }
    fit();
  }
  /**
   * One key, from the screen or (in full screen) from anywhere outside a field and the sheet. A walk key turns MK on its
   * first press and walks while held, like the pad; Shift runs. Under reduced motion each press is one instant step.
   */
  function onKey(ev) {
    if (ev.ctrlKey || ev.metaKey || ev.altKey) return;
    var k = ev.key, d = DIRKEY[k];
    if (W.ride && k !== 'PageUp' && k !== 'PageDown' && k !== 'Shift') { if (ev.repeat) { if (d != null) ev.preventDefault(); return; } rideSkip(); } // a key never waits for the lift
    if (W.scene) { if (!ev.repeat && k !== 'Shift') { ev.preventDefault(); mailSkip(); } return; }
    W.run = !!ev.shiftKey;
    if (d != null) {
      ev.preventDefault();
      if (ev.repeat && !W.quick) return;
      var turned = W.me.dir !== d; stepMe(d);
      if (!W.quick) { W.keysDown = (W.keysDown || []).filter(function (x) { return x !== d; }).concat([d]); W.held = { d: d, since: performance.now(), moved: !turned }; kick(); }
      return;
    }
    if (ev.repeat) return;
    if (k === 'Enter' || k === ' ' || k === 'e' || k === 'E') { ev.preventDefault(); pressA(); }
    else if (k === 'Escape' && W.full && !W.dialog && !W.menuOn) { ev.preventDefault(); setFull(false); }
    else if (k === 'b' || k === 'B' || k === 'q' || k === 'Q' || k === 'Escape') { ev.preventDefault(); pressB(); }
    else if (/^[1-9]$/.test(k) && W.dialog) { var c = W.box.c.querySelectorAll('button')[+k - 1]; if (c) { ev.preventDefault(); c.click(); } }
    else if ((k === 'c' || k === 'C') && W.api.cutaway) { ev.preventDefault(); cutaway(); }
    else if (k === 'PageUp' || k === 'PageDown') { ev.preventDefault(); stepFloor(k === 'PageUp' ? 1 : -1); }
    else if (k === 'm' || k === 'M') { ev.preventDefault(); menu(true); }
    else if (k === 'g' || k === 'G') { ev.preventDefault(); menu(true, 'go'); }
    else if (k === '?' || k === 'h' || k === 'H') { ev.preventDefault(); menu(true, 'controls'); }
    else if (k === 'n' || k === 'N') { ev.preventDefault(); W.mapBtn.click(); }
    else if ((k === 'p' || k === 'P') && W.api.mail) { ev.preventDefault(); W.api.mail(); }
    else if ((k === 'j' || k === 'J') && W.api.sync) { ev.preventDefault(); W.api.open('sync'); }
    else if (k === 'l' || k === 'L') { ev.preventDefault(); setLamp(W.lamp === false); }
    else if ((k === 'f' || k === 'F') && W.api.full) { ev.preventDefault(); setFull(!W.full); }
    else if ((k === '+' || k === '=') && W.full) { ev.preventDefault(); zoom(1); }
    else if ((k === '-' || k === '_') && W.full) { ev.preventDefault(); zoom(-1); }
  }
  /** A walk key let go: walk on in the other held direction, if any. Shift let go: walk again. */
  function onKeyUp(ev) {
    if (!W) return;
    if (ev.key === 'Shift') W.run = false;
    var d = DIRKEY[ev.key]; if (d == null || !W.keysDown) return;
    W.keysDown = W.keysDown.filter(function (x) { return x !== d; });
    if (W.held && W.held.d === d) { var n = W.keysDown[W.keysDown.length - 1]; W.held = n != null ? { d: n, since: performance.now(), moved: true } : null; if (W.held) kick(); }
  }

  function mount(api) {
    if (W) return W.face;
    var host = api.host, P = palette();
    W = { api: api, host: host, P: P, art: {}, met: {}, on: false, born: performance.now(), today: [], soon: [], quick: !!(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches), all: [], bots: [], objs: [] };
    try { W.floor = localStorage.getItem('mkc-world-floor') || ''; } catch (e) { W.floor = ''; }
    host.textContent = '';
    W.floorBar = document.createElement('div'); W.floorBar.className = 'floorbar'; host.appendChild(W.floorBar); // the floor buttons, over the screen
    W.screen = document.createElement('div'); W.screen.className = 'wscreen';
    W.cv = document.createElement('canvas'); W.cv.tabIndex = 0; W.cv.setAttribute('role', 'img');
    W.cv.setAttribute('aria-label', 'The office world. Use the arrow keys to walk, Enter to open what you face, B for Needs you, F for full screen and ? for every key. The list below has every person and place.');
    W.ctx = W.cv.getContext('2d'); W.screen.appendChild(W.cv); host.appendChild(W.screen);
    var box = document.createElement('div'); box.className = 'wbox';
    W.box = { h: document.createElement('strong'), s: document.createElement('span'), q: document.createElement('em'), sr: document.createElement('p') };
    W.box.sr.className = 'wsr'; W.box.sr.setAttribute('aria-live', 'polite');
    W.box.p = document.createElement('canvas'); W.box.p.width = 32; W.box.p.height = 32; W.box.p.className = 'wface'; W.box.p.setAttribute('aria-hidden', 'true'); box.appendChild(W.box.p);
    [W.box.h, W.box.s, W.box.q].forEach(function (n) { n.setAttribute('aria-hidden', 'true'); box.appendChild(n); }); box.appendChild(W.box.sr);
    W.box.c = document.createElement('div'); W.box.c.className = 'wchoices'; W.box.c.hidden = true; box.appendChild(W.box.c); host.appendChild(box);
    // the key strip: shown in place of the pad in full screen on a desktop (the full list is the menu's Controls page)
    var strip = document.createElement('p'); strip.className = 'wkeys'; strip.setAttribute('aria-hidden', 'true');
    [['Arrows', 'walk'], ['Shift', 'run'], ['Enter', 'open'], ['B', 'Needs you'], ['M', 'menu'], ['G', 'go to'], ['N', 'map'], ['+ -', 'zoom'], ['F', 'leave'], ['?', 'controls']].forEach(function (x) {
      var s = document.createElement('span'), kb = document.createElement('kbd'); kb.textContent = x[0]; s.appendChild(kb); s.appendChild(document.createTextNode(x[1])); strip.appendChild(s);
    });
    host.appendChild(strip);
    // the Map button over the screen's corner; the choice is kept on this device
    try { W.mini = localStorage.getItem('mkc-world-map') === '1'; } catch (e) { W.mini = false; }
    var mapBtn = document.createElement('button'); mapBtn.type = 'button'; mapBtn.className = 'wmap'; api.label(mapBtn, 'map', ''); mapBtn.setAttribute('aria-label', 'Show the whole floor'); mapBtn.setAttribute('aria-pressed', W.mini ? 'true' : 'false');
    mapBtn.addEventListener('click', function () { W.mini = !W.mini; mapBtn.setAttribute('aria-pressed', W.mini ? 'true' : 'false'); try { localStorage.setItem('mkc-world-map', W.mini ? '1' : '0'); } catch (e) { /* this device only */ } draw(performance.now()); });
    W.screen.appendChild(mapBtn); W.mapBtn = mapBtn;
    // the Full screen button beside it, on a desktop (CSS shows it where a pointer and keys are likely)
    try { W.zoom = Math.max(-3, Math.min(3, parseInt(localStorage.getItem('mkc-world-zoom') || '0', 10) || 0)); } catch (e) { W.zoom = 0; }
    if (api.full) {
      var fsBtn = document.createElement('button'); fsBtn.type = 'button'; fsBtn.className = 'wmap wfs'; api.label(fsBtn, 'expand', ''); fsBtn.setAttribute('aria-label', 'Full screen (F)'); fsBtn.setAttribute('aria-pressed', 'false');
      fsBtn.addEventListener('click', function () { setFull(!W.full); });
      W.screen.appendChild(fsBtn); W.fsBtn = fsBtn;
    }
    // Mail day: the envelope under the Map button, with how many things wait
    if (api.mail) {
      var mb0 = document.createElement('button'); mb0.type = 'button'; mb0.className = 'wmap wmail'; api.label(mb0, 'mail', ''); mb0.setAttribute('aria-label', 'Mail day: page Pia (P)');
      W.mailN = document.createElement('span'); W.mailN.className = 'wmailn'; W.mailN.hidden = true; mb0.appendChild(W.mailN);
      mb0.addEventListener('click', function () { api.mail(); }); W.screen.appendChild(mb0); W.mailBtn = mb0;
    }
    var pad = document.createElement('div'); pad.className = 'wpad';
    var dp = document.createElement('div'); dp.className = 'dpad';
    [['up', 'chevU', 'Walk up', 1], ['left', 'chevL', 'Walk left', 2], ['right', 'chevR', 'Walk right', 3], ['down', 'chevD', 'Walk down', 0]].forEach(function (x) { dp.appendChild(padButton(api, 'dp-' + x[0], x[1], x[2], x[3])); });
    pad.appendChild(dp);
    var ab = document.createElement('div'); ab.className = 'wab';
    [['b', 'B', 'inbox', 'Needs you', pressB], ['a', 'A', 'check', 'Open', pressA]].forEach(function (x) {
      var w = document.createElement('div'); w.className = 'wbtn';
      var b = document.createElement('button'); b.type = 'button'; b.className = 'ab-' + x[0]; b.textContent = x[1]; b.setAttribute('aria-label', x[3] + ' (' + x[1] + ')'); b.addEventListener('click', x[4]);
      var cap = document.createElement('span'); cap.className = 'wcap'; api.label(cap, x[2], x[3]);
      w.appendChild(b); w.appendChild(cap); ab.appendChild(w);
    });
    pad.appendChild(ab); host.appendChild(pad);
    var sys = document.createElement('div'); sys.className = 'wsys';
    var startBtn = document.createElement('button'); startBtn.type = 'button'; startBtn.className = 'wstart'; api.label(startBtn, 'more', 'Start'); startBtn.setAttribute('aria-label', 'Menu (Start)'); startBtn.setAttribute('aria-expanded', 'false');
    startBtn.addEventListener('click', function () { menu(!W.menuOn); }); sys.appendChild(startBtn); W.startBtn = startBtn;
    // a quiet Controls link beside Start: what every button, tap and key does
    var ctlBtn = document.createElement('button'); ctlBtn.type = 'button'; ctlBtn.className = 'wctl'; api.label(ctlBtn, 'info', 'Controls'); ctlBtn.setAttribute('aria-label', 'Controls: what each button and key does (?)');
    ctlBtn.addEventListener('click', function () { if (W.menuOn && W.menuPage === 'controls') menu(false); else menu(true, 'controls'); }); sys.appendChild(ctlBtn); host.appendChild(sys);
    W.menu = document.createElement('div'); W.menu.className = 'wmenu'; W.menu.hidden = true; W.menu.setAttribute('role', 'dialog'); W.menu.setAttribute('aria-label', 'World menu'); W.screen.appendChild(W.menu);
    W.menu.addEventListener('keydown', function (ev) {
      var bs = Array.prototype.slice.call(W.menu.querySelectorAll('button')), i = bs.indexOf(document.activeElement);
      if (ev.key === 'Escape' || ev.key === 'b' || ev.key === 'B' || ev.key === 'm' || ev.key === 'M') { ev.preventDefault(); menu(false); }
      else if (ev.key === 'ArrowDown' || ev.key === 'ArrowUp') { ev.preventDefault(); var n = bs[(i + (ev.key === 'ArrowDown' ? 1 : bs.length - 1)) % bs.length]; if (n) n.focus(); }
    });
    W.nav = document.createElement('nav'); W.nav.className = 'wnav'; W.nav.setAttribute('aria-label', 'People and places in the office world'); host.appendChild(W.nav);
    // input
    W.cv.addEventListener('click', function (ev) {
      if (W.ride) { var shut = W.ride.step !== 'open'; rideSkip(); if (shut) { W.cv.focus({ preventScroll: true }); return; } } // a tap ends the ride; it counts once the floor shows
      if (W.scene) { mailSkip(); return; }
      var rc = W.cv.getBoundingClientRect(); if (!rc.width) return;
      var sx = (ev.clientX - rc.left) / rc.width * W.cv.width, sy = (ev.clientY - rc.top) / rc.height * W.cv.height, mb = W.miniBox;
      if (W.mini && mb && sx >= mb[0] && sx < mb[0] + mb[2] && sy >= mb[1] && sy < mb[1] + mb[3]) {
        var gx = Math.floor((sx - mb[0]) / 2), gy = Math.floor((sy - mb[1]) / 2), av = {}; bodies().forEach(function (b) { av[b.ty * W.map.w + b.tx] = true; });
        var near = standFor([[gx, gy]], av); if (walkable(gx, gy) && !av[gy * W.map.w + gx]) near.unshift([gx, gy]);
        var pm = near.length ? route(W.me.tx, W.me.ty, goalMap(near), av) : null; if (pm) { W.pending = null; walkMe(pm); }
        W.cv.focus({ preventScroll: true }); return;
      }
      var x = sx + W.cam.x, y = sy + W.cam.y;
      var hit = null;
      bodies().forEach(function (a) { var p = posOf(a); if (x >= p.x + 2 && x < p.x + 14 && y >= p.y && y < p.y + 16) hit = thingOfBot(a); });
      var tx = Math.floor(x / T), ty = Math.floor(y / T);
      if (!hit) { hit = thingAt(tx, ty); if (!hit) { for (var i = 0; i < W.objs.length; i++) { var ob = W.objs[i], a = ART[ob.kind]; if (a && a[2] < 0 && tx >= ob.x && tx < ob.x + ob.w && ty === ob.y - 1 && y >= ob.y * T + a[2]) { hit = thingOfObj(ob); break; } } } }
      if (hit) goUse(hit);
      else if (walkable(tx, ty)) { var avoid = {}; bodies().forEach(function (b) { avoid[b.ty * W.map.w + b.tx] = true; }); var p = route(W.me.tx, W.me.ty, goalMap([[tx, ty]]), avoid); if (p) { W.pending = null; walkMe(p); } }
      W.cv.focus({ preventScroll: true });
    });
    W.cv.addEventListener('keydown', onKey);
    // In full screen the keys also work from anywhere but a field, the menu, the talk's choices and the sheet's controls.
    document.addEventListener('keydown', function (ev) {
      if (!W.full || !W.on || ev.target === W.cv) return;
      var t = ev.target, tag = t && t.tagName;
      if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
      if (W.menu.contains(t) || W.box.c.contains(t)) return;
      if (t && t !== document.body && !W.host.contains(t) && t.closest && !t.closest('.stage')) return;
      if (t && t !== document.body && t.closest && t.closest('.sheet')) return;
      if ((tag === 'BUTTON' || tag === 'A') && (ev.key === 'Enter' || ev.key === ' ')) return;
      onKey(ev);
    });
    document.addEventListener('keyup', onKeyUp);
    window.addEventListener('blur', function () { if (!W) return; W.held = null; W.keysDown = []; W.run = false; });
    document.addEventListener('visibilitychange', function () { if (document.hidden) stop(); else if (W.on) { sync(); kick(); } });
    // Off screen (scrolled down to the sheet on a phone) the world stops too.
    if ('IntersectionObserver' in window) new IntersectionObserver(function (es) { W.visible = es[es.length - 1].isIntersecting; if (!W.visible) stop(); else if (W.on) { if (W.quick) draw(performance.now()); else kick(); } }).observe(W.screen);
    var t = 0; window.addEventListener('resize', function () { clearTimeout(t); t = setTimeout(function () { if (W.on) fit(); }, 150); });
    if (window.matchMedia) {
      var mq = window.matchMedia('(prefers-reduced-motion: reduce)'), cs = window.matchMedia('(prefers-color-scheme: dark)');
      var onMq = function () { W.quick = mq.matches; if (W.quick) { stop(); if (W.ride) rideSkip(); W.bots.slice().forEach(function (a) { if (a.job || a.gid) { freeMeetSeat(a); home(a); } }); W.gath = {}; if (W.on) sync(); draw(performance.now()); } else kick(); };
      var onCs = function () { W.P = palette(); W.art = {}; W.sig = ''; sync(); };
      if (mq.addEventListener) { mq.addEventListener('change', onMq); cs.addEventListener('change', onCs); }
    }
    W.face = {
      /** Shown or hidden; k is the floor the office's other layout was on. */
      show: function (on, k) { W.on = !!on; if (on) { W.visible = onScreen(); if (k && k !== W.floor && floorBy(k)) { W.floor = k; W.sig = ''; W.arrive = true; W.boxSet = false; W.room = ''; } sync(); fit(); if (!W.boxSet) showFacing(); kick(); } else { stop(); if (W.ride) rideSkip(); if (W.scene) mailDone(); } },
      sync: function () { sync(); },
      event: event,
      /** Which floor is on screen, and riding to one (the Building sheet, the hiring desk). */
      floor: function (k) { if (k) goFloor(k); return W.floor; },
      /** Coming from the cutaway: the doors open on the floor picked there, then MK goes to a person, if one was picked. */
      arrive: function (code) {
        var fn = code ? function () { var b = W.byCode[code]; if (b && b.here) goUse(thingOfBot(b)); } : null;
        W.visible = onScreen(); if (W.quick || !W.on || document.hidden || !W.visible) { if (fn) fn(); return; }
        var all = floorsNow(), i = all.indexOf(floorHere()); W.ride = rideNew(all, i, i); W.ride.k = 1; W.ride.step = 'open'; W.ride.key = W.floor; W.ride.then = fn; updateFloors(); kick();
      },
      /** For the checks: the floor's desks and people as laid out now. */
      plan: function () { return { floor: W.floor, w: W.map.w, h: W.map.h, me: [W.me.tx, W.me.ty], riding: !!W.ride, desks: W.objs.filter(function (o) { return o.owner; }).map(function (o) { return o.owner + '~' + (o.plate || '').split('~').slice(1).join('~'); }), open: W.objs.filter(function (o) { return o.spare; }).length, stuck: W.objs.filter(function (o) { if (o.decor || (!o.label && !o.owner)) return false; var g = standFor(tilesOf(o), seatKeys()); return !g.length || !route(W.me.tx, W.me.ty, goalMap(g)); }).map(function (o) { return o.id; }), bots: bodies().map(function (a) { return a.code; }), out: W.bots.filter(function (a) { return a.out; }).map(function (a) { return a.code; }) }; },
      /** Mail day: play Pia's walk to MK's desk and the zoom, then call done. mailEnd() puts the floor back. */
      mail: function (n, done) { mailScene(n, done); },
      mailEnd: function () { mailEnd(); },
      /** The daily sync: walk MK into the small boardroom and close in on the table, then call done. mailEnd() ends it too. */
      join: function (n, done) { syncScene(n, done); },
      /** For the checks: who is in which room now. */
      rooms: function () { return Object.keys(W.gath || {}).map(function (k) { var g = W.gath[k]; return { id: g.id, kind: g.kind, room: g.room, codes: g.codes.slice(), at: g.codes.map(function (q) { var a = W.byCode[q]; return a ? [a.tx, a.ty, !!a.seated] : null; }) }; }); },
      /** app.js tells the World when full screen starts or ends (the button, F, Escape or the browser's own exit). */
      full: function (on) {
        W.full = !!on; W.held = null; W.keysDown = []; W.run = false;
        if (W.fsBtn) { W.api.label(W.fsBtn, on ? 'shrink' : 'expand', ''); W.fsBtn.setAttribute('aria-label', on ? 'Leave full screen (F or Esc)' : 'Full screen (F)'); W.fsBtn.setAttribute('aria-pressed', on ? 'true' : 'false'); }
        if (W.on) { fit(); requestAnimationFrame(function () { if (W.on) fit(); }); setTimeout(function () { if (W.on) fit(); }, 250); }
        W.cv.focus({ preventScroll: true }); showFacing();
      }
    };
    return W.face;
  }

  /**
   * A bot's face for the office's other layouts (cards, the team chart, avatars): the head and shoulders of
   * its World sprite on a 32 x 32 canvas, so a bot looks the same on every tab. Needs no World to be open.
   * member: { code, color, voice, sprite }. Sheets are kept per look and scheme.
   */
  var PORTRAITS = {};
  function portrait(t) {
    var P = palette(), spec = specFor(t || {}, P), key = JSON.stringify(spec) + P.scheme;
    var sh = PORTRAITS[key] || (PORTRAITS[key] = sheetFor(spec, P));
    var cv = canvas(32, 32), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    c.drawImage(sh, 0, 3, T, T, 0, 0, 32, 32);
    cv.className = 'px'; cv.setAttribute('aria-hidden', 'true');
    return cv;
  }
  /** MK's own sheet for a palette, outside the World. */
  function meSheet(P) { return PORTRAITS['mk' + P.scheme + JSON.stringify(meSpec())] || (PORTRAITS['mk' + P.scheme + JSON.stringify(meSpec())] = sheetFor(meSpec(), P)); }
  /**
   * The same ride over the Office layout: draws on a canvas laid over the room. at.there(key) is called once the car stands
   * at the floor (app.js draws it), at.done() when the doors are open. Returns { go(key), key(), end() }.
   */
  function rideOver(cv, list, from, to, at) {
    var P = palette(), c = cv.getContext('2d'), ix = function (k) { return list.map(function (f) { return f.key; }).indexOf(k); }, d = rideNew(list, ix(from), ix(to)), raf = 0, sheet = meSheet(P); d.key = to; c.imageSmoothingEnabled = false;
    var fin = function (land) { cancelAnimationFrame(raf); if (land) at.there(d.key); at.done(); };
    var tick = function (now) {
      var ev = rideStep(d, now); if (ev === 'done') { fin(false); return; }
      if (ev === 'there') { at.there(d.key); d.last = performance.now(); }
      c.clearRect(0, 0, cv.width, cv.height); drawRide(c, P, cv.width, cv.height, d, sheet); raf = requestAnimationFrame(tick);
    };
    if (at.open) { d.k = 1; d.pos = d.to; d.step = 'open'; drawRide(c, P, cv.width, cv.height, d, sheet); }
    raf = requestAnimationFrame(tick);
    return { go: function (k) { rideTurn(d, ix(k)); d.key = k; }, key: function () { return d.key; }, end: function () { fin(d.step !== 'open'); } };
  }
  /** One person at a desk, seen from the front, for the cutaway: 22 by 21 art pixels. Paused sleeps; being built is half there. */
  function seat(t, stand) {
    var P = palette(), spec = specFor(t || {}, P), key = JSON.stringify(spec) + P.scheme, sh = PORTRAITS[key] || (PORTRAITS[key] = sheetFor(spec, P));
    var cv = canvas(22, 21), c = cv.getContext('2d'), dk = canvas(22, 21), k = dk.getContext('2d'); c.imageSmoothingEnabled = false;
    c.globalAlpha = stand === 'building' ? 0.5 : 1; c.drawImage(sh, POSES.indexOf(stand === 'paused' ? 'sleep' : 'sit1') * T, 0, T, PH, 3, -4, T, PH); c.globalAlpha = 1;
    r(k, P.woodL, 1, 13, 20, 2); r(k, shade(P.woodL, 0.25), 1, 13, 20, 1); r(k, P.wood, 1, 15, 20, 5); r(k, shade(P.wood, -0.16), 3, 17, 5, 2); r(k, shade(P.wood, -0.16), 14, 17, 5, 2);
    r(k, P.metalD, 16, 8, 5, 5); r(k, stand === 'paused' || stand === 'building' ? P.metal : P.glow, 17, 9, 3, 3);
    outline(dk, P.line); c.drawImage(dk, 0, 0); cv.className = 'px'; cv.setAttribute('aria-hidden', 'true');
    return cv;
  }
  /** The lift's car in the cutaway's shaft, with MK in it: 18 by 27 art pixels. */
  function car() {
    var P = palette(), cv = canvas(18, 27), c = cv.getContext('2d'); c.imageSmoothingEnabled = false;
    r(c, P.line, 0, 0, 18, 27); r(c, mix(P.amber, '#ffffff', P.scheme === 'dark' ? 0.25 : 0.72), 1, 1, 16, 25); r(c, '#fff8df', 5, 1, 8, 1); r(c, P.metalD, 1, 24, 16, 2);
    c.drawImage(meSheet(P), 0, 0, T, PH, 1, 1, T, PH); cv.className = 'px'; cv.setAttribute('aria-hidden', 'true'); return cv;
  }
  window.MKCWorld = { seat: seat, car: car, ride: rideOver, mount: mount, portrait: portrait, desk: deskScene, room: roomScene, roomFor: roomFor };
})();
