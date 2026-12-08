/*
  figure.js — Vault figures for My PD (loaded by index.html, beside it).

  PURPOSE
    Gives every Vault entry (term, topic, idea) up to three small figures: a comparison
    table, a set of cards, a flow of steps, a tree of parts or a two-axis map. The relay's AI writes the figure's content
    (/figure/generate, /figure/import); this file draws it, lets you edit it, and saves it in
    the entry's "figure" field through the normal Vault routes.

  RESPONSIBILITIES
    - MyPDFigure.section(detail, kind, rec, title, texts): the Figure block inside an open
      entry: Generate figure, Paste from a chat, Copy prompt, and for each saved figure Edit,
      Redo and Remove. A new figure is previewed first and saved only when you say so.
    - MyPDFigure.importFromChat(onSaved): "From a chat". Pasted text becomes a new Topic (its
      text and a figure), previewed before it's saved.
    - draw(): the four drawings. clean(): the same shape rules as the relay's validateFigure.
    - toText() / fromText(): a figure as plain lines, for the editor.

  ASSUMPTIONS / EDGE CASES
    - window.MyPD.relayFetch exists (index.html sets it before this file runs).
    - Everything from the AI, the database or a paste is untrusted: it is checked by clean()
      and put on the page with textContent only. Nothing here uses innerHTML with data.
    - A figure that fails clean() is treated as no figure, never drawn half-way.
    - The "figure" field holds a list of figures. A single figure saved by v1 still reads.
    - Icons are drawn from ICONS below by name; an unknown name draws nothing. The relay's
      figure.js lists the same names for the AI to choose from.
    - Colours come from index.html's theme variables, so figures follow dark and light.
    - Clicks inside the block don't reach the entry card (which would close it).

  VERSION HISTORY
    v1  2026-12-08  First version: table, flow, tree and map; generate, paste, edit, import.
    v2  2026-12-08  Richer figures. Cards (icon, name, tagline, 1-5 meters, points, badge).
                    Tables: one marked cell per row (the default pick), an icon per row, a
                    low-to-high scale, and on a phone a one-at-a-time view (tap a row, see its
                    columns stacked) with a switch back to the grid. A built-in icon set,
                    drawn here by name. Up to three figures per entry; From a chat keeps each
                    table or set of cards it finds.
*/
(function(){
  "use strict";

  const TYPES = ["table", "flow", "tree", "map", "cards"];
  const TYPE_NAMES = { table: "Table", flow: "Flow", tree: "Tree", map: "Map", cards: "Cards" };
  const L = { title: 90, caption: 240, cell: 220, label: 70, detail: 200, columns: [2, 6], rows: [1, 14], steps: [2, 9], branches: [2, 7], items: 7, points: [2, 14],
              cards: [2, 8], meters: 3, cardPoints: 5, badge: 24 };
  const MAX_FIGURES = 3;
  /** Below this width a table with four or more columns opens one row at a time. */
  const PHONE_WIDTH = 600;

  /**
   * The icon set: simple line drawings on a 24 x 24 grid, as SVG path data. Drawn by name;
   * the names match ICONS in the relay's figure.js. A path of the form "Mx yh.01" is a dot.
   */
  const C9 = "M12 3a9 9 0 1 0 0 18a9 9 0 0 0 0-18z";
  const ICONS = {
    palette: ["M12 3a9 9 0 1 0 0 18c1.2 0 2-.9 2-2 0-.6-.3-1-.6-1.4-.3-.4-.4-.8-.4-1.2 0-1 .8-1.9 1.9-1.9H17a4 4 0 0 0 4-4c0-4.2-4-7.5-9-7.5z", "M7.5 11.5h.01", "M10 7.5h.01", "M14.5 7.5h.01"],
    table: ["M4 5h16v14H4z", "M4 10h16", "M4 15h16", "M10 5v14"],
    file: ["M7 3h7l5 5v13H7z", "M14 3v5h5", "M10 13h6", "M10 17h6"],
    search: ["M11 4a7 7 0 1 0 0 14a7 7 0 0 0 0-14z", "M16.5 16.5L21 21"],
    chart: ["M4 20h16", "M7 20v-6", "M12 20V7", "M17 20v-9"],
    code: ["M8 8l-4 4 4 4", "M16 8l4 4-4 4", "M13.5 6l-3 12"],
    browser: ["M3 5h18v14H3z", "M3 9h18", "M6 7h.01", "M8.5 7h.01"],
    bike: ["M6 13a4 4 0 1 0 0 8a4 4 0 0 0 0-8z", "M18 13a4 4 0 1 0 0 8a4 4 0 0 0 0-8z", "M6 17l4-8h5l3 8", "M10 9l4 8", "M9 6h3", "M15 9l-1-3h2"],
    car: ["M3 16v-3.5l2.5-5.5h13L21 12.500V16z", "M3 12.5h18", "M6.5 16v2.5", "M17.5 16v2.5"],
    truck: ["M2 7h11v9H2z", "M13 10h4l4 3v3h-8z", "M6 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4z", "M17 16a2 2 0 1 0 0 4a2 2 0 0 0 0-4z"],
    rocket: ["M12 3c3 2.5 4.5 6 4.5 9.5V16h-9v-3.5C7.5 9 9 5.5 12 3z", "M7.5 13L5 16v3l2.5-1.5", "M16.5 13l2.5 3v3l-2.5-1.5", "M10 19.5c.5 1 1.200 1.5 2 1.5s1.500-.5 2-1.5", "M12 9a1.500 1.500 0 1 0 0 3a1.500 1.500 0 0 0 0-3z"],
    plane: ["M3 13l18-8-6 16-3.500-6.500z", "M11.5 14.500L21 5"],
    bolt: ["M13 3L5 13.500h6L10 21l8-10.500h-6z"],
    lightbulb: ["M9 17h6", "M10 20.500h4", "M12 3a6 6 0 0 0-3.500 10.900c.6.5 1 1.200 1 2.100h5c0-.9.4-1.600 1-2.100A6 6 0 0 0 12 3z"],
    clock: [C9, "M12 7.500V12l3 2"],
    coin: [C9, "M12 7v10", "M14.500 9.500c-.5-.8-1.400-1.200-2.500-1.200-1.400 0-2.500.7-2.500 1.800 0 2.500 5 1.300 5 3.800 0 1.100-1.100 1.800-2.500 1.800-1.100 0-2-.4-2.500-1.200"],
    star: ["M12 3.500l2.600 5.400 5.900.8-4.300 4.100 1 5.900L12 16.900l-5.200 2.800 1-5.900L3.500 9.700l5.900-.8z"],
    check: [C9, "M8 12.500l2.800 2.800L16 9.500"],
    target: [C9, "M12 7a5 5 0 1 0 0 10a5 5 0 0 0 0-10z", "M12 12h.01"],
    book: ["M4 5.500C6.500 4.500 9.500 4.500 12 6c2.500-1.500 5.500-1.500 8-.5v13c-2.500-1-5.500-1-8 .5-2.500-1.500-5.500-1.500-8-.5z", "M12 6v13"],
    pencil: ["M4 20l1-4L16.500 4.500l3 3L8 19z", "M14.500 6.500l3 3"],
    chat: ["M4 5h16v11H10l-4 4v-4H4z"],
    image: ["M4 5h16v14H4z", "M4 16l4.500-4.500 3.500 3.500 3-3 5 5", "M9 9h.01"],
    mail: ["M3 6h18v12H3z", "M3 7l9 6.500L21 7"],
    calendar: ["M4 6h16v14H4z", "M4 10h16", "M8 3.500v4", "M16 3.500v4"],
    users: ["M9 5a3.500 3.500 0 1 0 0 7a3.500 3.500 0 0 0 0-7z", "M3 20c0-3 2.700-5 6-5s6 2 6 5", "M16 5.500a3 3 0 0 1 0 6", "M17.500 15.200c2 .6 3.500 2.300 3.500 4.800"],
    person: ["M12 4a3.500 3.500 0 1 0 0 7a3.500 3.500 0 0 0 0-7z", "M5 20.500c0-3.600 3-6 7-6s7 2.400 7 6"],
    heart: ["M12 20s-7.500-4.600-7.500-10A4.300 4.300 0 0 1 12 7.300 4.300 4.300 0 0 1 19.500 10c0 5.400-7.500 10-7.500 10z"],
    shield: ["M12 3l7.500 3v5.500c0 4.500-3 8-7.500 9.500-4.500-1.500-7.500-5-7.500-9.500V6z"],
    globe: [C9, "M3 12h18", "M12 3c2.500 2.500 3.800 5.500 3.800 9s-1.300 6.500-3.800 9c-2.500-2.500-3.800-5.500-3.800-9S9.500 5.500 12 3z"],
    sun: ["M12 8a4 4 0 1 0 0 8a4 4 0 0 0 0-8z", "M12 2.500v2.500", "M12 19v2.500", "M2.500 12H5", "M19 12h2.500", "M5.300 5.300l1.800 1.800", "M16.900 16.900l1.800 1.800", "M5.300 18.700l1.800-1.800", "M16.900 7.100l1.800-1.800"],
    sliders: ["M4 7h8", "M16 7h4", "M14 5a2 2 0 1 0 0 4a2 2 0 0 0 0-4z", "M4 17h3", "M11 17h9", "M9 15a2 2 0 1 0 0 4a2 2 0 0 0 0-4z"],
    list: ["M9 6h11", "M9 12h11", "M9 18h11", "M4.500 6h.01", "M4.500 12h.01", "M4.500 18h.01"],
    layers: ["M12 3l9 5-9 5-9-5z", "M3 12.500l9 5 9-5", "M3 16.500l9 5 9-5"],
    flag: ["M5 21V4", "M5 4.500h12l-2.500 4 2.500 4H5"],
    key: ["M7.500 10a4.500 4.500 0 1 0 0 9a4.500 4.500 0 0 0 0-9z", "M10.800 11.300L20 3.500", "M16.500 6.500l2.500 2.900", "M13.800 8.800l2 2.300"],
    compass: [C9, "M15.500 8.500l-2 5-5 2 2-5z"],
    leaf: ["M5 19c0-8 5-14 15-14 0 10-6 15-14 15", "M5 19c3-5 6-8 10-10"],
    music: ["M9 18V5l11-2v13", "M6.500 15.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z", "M17.500 13.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z"],
    home: ["M4 11l8-7 8 7", "M6 10v10h12V10", "M10 20v-6h4v6"],
    briefcase: ["M3 8h18v12H3z", "M9 8V5h6v3", "M3 13h18"],
    graduation: ["M2 9l10-5 10 5-10 5z", "M6 11.500V16c1.500 1.500 3.500 2.200 6 2.200s4.500-.7 6-2.200v-4.500", "M22 9v6"],
    phone: ["M7 3h10v18H7z", "M11 18h2"],
    cart: ["M3 4h3l2.500 11h10l2-8H7", "M9.500 19.500h.01", "M17.500 19.500h.01"],
    microphone: ["M12 3a3 3 0 0 0-3 3v5a3 3 0 0 0 6 0V6a3 3 0 0 0-3-3z", "M6 11a6 6 0 0 0 12 0", "M12 17v4"],
    video: ["M3 6h13v12H3z", "M16 10l5-3v10l-5-3"],
    scale: ["M12 4v16", "M5 7h14", "M5 7l-3 7a3 3 0 0 0 6 0z", "M19 7l-3 7a3 3 0 0 0 6 0z", "M8 20h8"],
    mountain: ["M3 19l6-11 4 7 2.500-4L21 19z"],
    eye: ["M2.500 12C5 7.500 8.200 5.500 12 5.500s7 2 9.500 6.500c-2.500 4.500-5.700 6.500-9.500 6.500S5 16.500 2.500 12z", "M12 9.500a2.500 2.500 0 1 0 0 5a2.500 2.500 0 0 0 0-5z"],
    lock: ["M6 11h12v9H6z", "M8.500 11V8a3.500 3.500 0 0 1 7 0v3"]
  };
  const ICON_NAMES = Object.keys(ICONS);
  /** Vault kinds: the relay path each one saves to. */
  const PATHS = { vault: "/vault", topics: "/topics", ideas: "/ideas" };
  const REQUEST_TIMEOUT_MS = 120000;

  /* ---------- small helpers ---------- */

  /** Creates an element with a class, text and attributes (text is always textContent). */
  function h(tag, cls, text, attrs){
    const n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text !== undefined && text !== null) n.textContent = text;
    if (attrs) Object.keys(attrs).forEach(k => n.setAttribute(k, attrs[k]));
    return n;
  }
  /** Creates an SVG element; colours go in style so they can use theme variables. */
  function s(tag, attrs, style, text){
    const n = document.createElementNS("http://www.w3.org/2000/svg", tag);
    Object.keys(attrs || {}).forEach(k => n.setAttribute(k, attrs[k]));
    if (style) n.setAttribute("style", style);
    if (text !== undefined) n.textContent = text;
    return n;
  }
  /**
   * Draws a named icon as a small SVG, or returns null for an unknown name. Decorative: the
   * text beside it carries the meaning.
   */
  function drawIcon(name, size){
    const paths = ICONS[name];
    if (!paths) return null;
    const svg = s("svg", { viewBox: "0 0 24 24", width: size || 16, height: size || 16, "aria-hidden": "true", class: "fig-icon" });
    paths.forEach(d => svg.appendChild(s("path", { d }, "fill:none;stroke:currentColor;stroke-width:1.8;stroke-linecap:round;stroke-linejoin:round;")));
    return svg;
  }
  /** An icon name from the set, or "". */
  function iconName(v){ const n = str(v, 20).toLowerCase(); return ICONS[n] ? n : ""; }

  /** A clean one-line string of at most max characters. */
  function str(v, max){ return (v === null || v === undefined) ? "" : String(v).replace(/\s+/g, " ").trim().slice(0, max); }
  /** A whole number clamped to 0-100, or null. */
  function pct(v){ const n = Number(v); return (v === "" || v === null || !Number.isFinite(n)) ? null : Math.max(0, Math.min(100, Math.round(n))); }
  const between = (n, r) => n >= r[0] && n <= r[1];

  /**
   * Calls the relay with JSON and returns JSON. Errors carry the relay's message. A request
   * that hasn't finished after two minutes is abandoned with a plain message.
   */
  async function api(path, method, body){
    const ac = new AbortController();
    let timedOut = false;
    const timer = setTimeout(() => { timedOut = true; ac.abort(); }, REQUEST_TIMEOUT_MS);
    try{
      const res = await window.MyPD.relayFetch(path, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body), signal: ac.signal });
      const text = await res.text();
      let data = null;
      try{ data = text ? JSON.parse(text) : null; } catch(e){ /* not JSON */ }
      if (!res.ok) throw new Error((data && data.message) || `The relay answered ${res.status}.`);
      return data;
    } catch(e){
      if (timedOut) throw new Error("That took too long. Try again.");
      throw e;
    } finally { clearTimeout(timer); }
  }

  /* ---------- the shape rules (the same as the relay's validateFigure) ---------- */

  /**
   * Checks and cleans a figure. Returns { figure } or { error }.
   * @param {object} g A figure from the relay, the database or the editor.
   */
  function clean(g){
    if (!g || typeof g !== "object") return { error: "There's no figure here." };
    const type = str(g.type, 20).toLowerCase();
    if (!TYPES.includes(type)) return { error: "Unknown kind of figure." };
    const out = { type, title: str(g.title, L.title) };
    const caption = str(g.caption, L.caption);
    if (caption) out.caption = caption;
    if (type === "table"){
      const columns = (Array.isArray(g.columns) ? g.columns : []).map(c => str(c, L.label)).filter(Boolean);
      if (!between(columns.length, L.columns)) return { error: `A table needs ${L.columns[0]} to ${L.columns[1]} columns.` };
      // A row is an array of cells, or { cells, icon, mark } (mark counts columns from 1).
      // Saved figures keep the extras beside the rows: rowIcons[] and marks[] (0-based).
      const raw = (Array.isArray(g.rows) ? g.rows : []).map((r, i) => {
        const cells = Array.isArray(r) ? r : (r && Array.isArray(r.cells) ? r.cells : []);
        let mark = null;
        if (Array.isArray(g.marks) && Number.isInteger(g.marks[i])) mark = g.marks[i];
        else if (r && !Array.isArray(r) && Number.isInteger(r.mark)) mark = r.mark - 1;
        return {
          cells: columns.map((c, k) => str(cells[k], L.cell)),
          icon: iconName(Array.isArray(g.rowIcons) ? g.rowIcons[i] : (r && !Array.isArray(r) ? r.icon : "")),
          mark: mark !== null && mark >= 1 && mark < columns.length ? mark : null
        };
      }).filter(r => r.cells.some(Boolean)).slice(0, L.rows[1]);
      if (!raw.length) return { error: "A table needs at least one row." };
      out.columns = columns; out.rows = raw.map(r => r.cells);
      if (raw.some(r => r.icon)) out.rowIcons = raw.map(r => r.icon);
      const marks = raw.map(r => (r.mark !== null && r.cells[r.mark] ? r.mark : null));
      if (marks.some(m => m !== null)){
        out.marks = marks;
        const label = str(g.markLabel, L.badge);
        if (label) out.markLabel = label;
      }
      const low = str(g.scaleLow || (g.scale && g.scale.low), L.label), high = str(g.scaleHigh || (g.scale && g.scale.high), L.label);
      if (low && high) out.scale = { low, high };
    } else if (type === "flow"){
      const steps = (Array.isArray(g.steps) ? g.steps : [])
        .map(x => typeof x === "string" ? { label: x } : (x || {}))
        .map(x => { const o = { label: str(x.label, L.label) }; const d = str(x.detail, L.detail); if (d) o.detail = d; return o; })
        .filter(x => x.label).slice(0, L.steps[1]);
      if (!between(steps.length, L.steps)) return { error: `A flow needs ${L.steps[0]} to ${L.steps[1]} steps.` };
      out.steps = steps;
    } else if (type === "tree"){
      const root = str(g.root, L.label) || out.title;
      const branches = (Array.isArray(g.branches) ? g.branches : [])
        .map(b => ({ label: str(b && b.label, L.label), items: (Array.isArray(b && b.items) ? b.items : []).map(i => str(i, L.detail)).filter(Boolean).slice(0, L.items) }))
        .filter(b => b.label).slice(0, L.branches[1]);
      if (!root) return { error: "A tree needs a root." };
      if (!between(branches.length, L.branches)) return { error: `A tree needs ${L.branches[0]} to ${L.branches[1]} branches.` };
      out.root = root; out.branches = branches;
    } else if (type === "cards"){
      const cards = (Array.isArray(g.cards) ? g.cards : []).map(c => {
        c = c || {};
        const o = { name: str(c.name, L.label) };
        const ic = iconName(c.icon), tagline = str(c.tagline, L.detail), badge = str(c.badge, L.badge);
        if (ic) o.icon = ic;
        if (tagline) o.tagline = tagline;
        if (badge) o.badge = badge;
        const meters = (Array.isArray(c.meters) ? c.meters : [])
          .map(m => ({ label: str(m && m.label, 24), value: Math.round(Number(m && m.value)) }))
          .filter(m => m.label && m.value >= 1 && m.value <= 5).slice(0, L.meters);
        if (meters.length) o.meters = meters;
        const points = (Array.isArray(c.points) ? c.points : []).map(x => str(x, L.detail)).filter(Boolean).slice(0, L.cardPoints);
        if (points.length) o.points = points;
        return o;
      }).filter(c => c.name).slice(0, L.cards[1]);
      if (!between(cards.length, L.cards)) return { error: `Cards need ${L.cards[0]} to ${L.cards[1]} cards.` };
      out.cards = cards;
    } else {
      const xLabel = str(g.xLabel, L.label), yLabel = str(g.yLabel, L.label);
      if (!xLabel || !yLabel) return { error: "A map needs a name for each axis." };
      const points = (Array.isArray(g.points) ? g.points : [])
        .map(p => ({ label: str(p && p.label, L.label), x: pct(p && p.x), y: pct(p && p.y) }))
        .filter(p => p.label && p.x !== null && p.y !== null).slice(0, L.points[1]);
      if (!between(points.length, L.points)) return { error: `A map needs ${L.points[0]} to ${L.points[1]} points.` };
      out.xLabel = xLabel; out.yLabel = yLabel; out.points = points;
    }
    if (!out.title) return { error: "The figure needs a title." };
    return { figure: out };
  }

  /**
   * An entry's saved figures as a clean list (at most MAX_FIGURES). Reads a list, or the
   * single figure v1 saved; anything that fails clean() is left out.
   */
  function figuresOf(value){
    const list = Array.isArray(value) ? value : (value ? [value] : []);
    return list.map(f => clean(f).figure).filter(Boolean).slice(0, MAX_FIGURES);
  }

  /* ---------- drawing ---------- */

  /** Draws a cleaned figure. Returns a <figure> element. */
  function draw(fig){
    // "fig-kind-…" (not "fig-table" etc.): those names belong to the drawings inside.
    const box = h("figure", "fig fig-kind-" + fig.type);
    box.appendChild(h("div", "fig-title", fig.title));
    if (fig.type === "table") box.appendChild(drawTable(fig));
    else if (fig.type === "flow") box.appendChild(drawFlow(fig));
    else if (fig.type === "tree") box.appendChild(drawTree(fig));
    else if (fig.type === "cards") box.appendChild(drawCards(fig));
    else box.appendChild(drawMap(fig));
    if (fig.caption) box.appendChild(h("figcaption", "fig-caption", fig.caption));
    return box;
  }

  /**
   * A comparison table; the first column names each row. Two views, with a switch:
   * - grid: the whole table (scrolls sideways when wide);
   * - one at a time: tap a row's name and its columns stack underneath, which reads better
   *   on a phone. A table with four or more columns opens this way on a narrow screen.
   * A marked cell (the default pick) is highlighted in both views.
   */
  function drawTable(fig){
    const wrap = h("div", "fig-tablewrap");
    if (fig.scale){
      const sc = h("div", "fig-scale");
      sc.appendChild(h("span", null, fig.scale.low));
      sc.appendChild(h("span", "fig-scale-line", "", { "aria-hidden": "true" }));
      sc.appendChild(h("span", null, fig.scale.high));
      wrap.appendChild(sc);
    }
    const body = h("div");
    wrap.appendChild(body);
    const marks = fig.marks || [], icons = fig.rowIcons || [];
    const markText = fig.markLabel || "Pick";
    let view = (fig.columns.length >= 4 && window.innerWidth < PHONE_WIDTH) ? "one" : "grid";
    let chosen = 0;

    /** The row's name with its icon in front. */
    function rowName(tag, cls, i){
      const n = h(tag, cls);
      const ic = drawIcon(icons[i], 15);
      if (ic) n.appendChild(ic);
      n.appendChild(h("span", null, fig.rows[i][0]));
      return n;
    }

    function grid(){
      const scroll = h("div", "fig-scroll", null, { tabindex: "0", role: "region", "aria-label": fig.title });
      const table = h("table", "fig-table");
      const head = h("tr");
      fig.columns.forEach(c => head.appendChild(h("th", null, c, { scope: "col" })));
      const thead = h("thead"); thead.appendChild(head); table.appendChild(thead);
      const tb = h("tbody");
      fig.rows.forEach((r, i) => {
        const tr = h("tr");
        r.forEach((cell, k) => {
          if (k === 0){ const th = rowName("th", "fig-rowname", i); th.setAttribute("scope", "row"); tr.appendChild(th); return; }
          const td = h("td", marks[i] === k ? "fig-mark" : null);
          if (marks[i] === k) td.appendChild(h("span", "fig-mark-label", markText));
          td.appendChild(h("span", null, cell));
          tr.appendChild(td);
        });
        tb.appendChild(tr);
      });
      table.appendChild(tb);
      scroll.appendChild(table);
      return scroll;
    }

    function one(){
      const box = h("div", "fig-one");
      const picker = h("div", "fig-one-rows", null, { role: "group", "aria-label": fig.columns[0] });
      fig.rows.forEach((r, i) => {
        const b = rowName("button", "fig-one-row" + (i === chosen ? " on" : ""), i);
        b.setAttribute("type", "button");
        b.setAttribute("aria-pressed", i === chosen ? "true" : "false");
        b.addEventListener("click", () => { chosen = i; render(); });
        picker.appendChild(b);
      });
      box.appendChild(picker);
      const list = h("div", "fig-one-cells", null, { "aria-live": "polite" });
      fig.columns.slice(1).forEach((c, k) => {
        const cell = fig.rows[chosen][k + 1];
        if (!cell) return;
        const item = h("div", "fig-one-cell" + (marks[chosen] === k + 1 ? " fig-mark" : ""));
        const top = h("div", "fig-one-col", c);
        if (marks[chosen] === k + 1) top.appendChild(h("span", "fig-mark-label", markText));
        item.appendChild(top);
        item.appendChild(h("div", "fig-one-text", cell));
        list.appendChild(item);
      });
      box.appendChild(list);
      return box;
    }

    function render(){
      body.textContent = "";
      body.appendChild(view === "one" ? one() : grid());
      // Two columns read fine either way; the switch is for wider tables.
      if (fig.columns.length >= 3){
        const sw = h("button", "fig-switch", view === "one" ? "Show the whole table" : "Show one at a time", { type: "button" });
        sw.addEventListener("click", () => { view = view === "one" ? "grid" : "one"; render(); });
        body.appendChild(sw);
      }
    }
    render();
    return wrap;
  }

  /**
   * A few things side by side: icon, name, tagline, 1-5 meters and points. The card with a
   * badge (the one to start with) is outlined.
   */
  function drawCards(fig){
    const grid = h("div", "fig-cards");
    fig.cards.forEach(c => {
      const card = h("div", "fig-card" + (c.badge ? " fig-card-pick" : ""));
      const top = h("div", "fig-card-top");
      const ic = drawIcon(c.icon, 24);
      if (ic){ const circle = h("span", "fig-card-icon"); circle.appendChild(ic); top.appendChild(circle); }
      const names = h("div", "fig-card-names");
      names.appendChild(h("div", "fig-card-name", c.name));
      if (c.tagline) names.appendChild(h("div", "fig-card-tag", c.tagline));
      top.appendChild(names);
      if (c.badge) top.appendChild(h("span", "fig-mark-label", c.badge));
      card.appendChild(top);
      (c.meters || []).forEach(m => {
        const row = h("div", "fig-meter", null, { role: "img", "aria-label": `${m.label}: ${m.value} of 5` });
        row.appendChild(h("span", "fig-meter-label", m.label));
        for (let i = 1; i <= 5; i++) row.appendChild(h("i", "fig-dot" + (i <= m.value ? " on" : "")));
        card.appendChild(row);
      });
      if (c.points){
        const ul = h("ul");
        c.points.forEach(p => ul.appendChild(h("li", null, p)));
        card.appendChild(ul);
      }
      grid.appendChild(card);
    });
    return grid;
  }

  /** Numbered steps, top to bottom, joined by arrows. */
  function drawFlow(fig){
    const ol = h("ol", "fig-flow");
    fig.steps.forEach((st, i) => {
      const li = h("li", "fig-step");
      li.appendChild(h("span", "fig-step-n", String(i + 1), { "aria-hidden": "true" }));
      const body = h("div", "fig-step-body");
      body.appendChild(h("div", "fig-step-label", st.label));
      if (st.detail) body.appendChild(h("div", "fig-step-detail", st.detail));
      li.appendChild(body);
      ol.appendChild(li);
    });
    return ol;
  }

  /** One idea at the top, its parts as cards underneath. */
  function drawTree(fig){
    const wrap = h("div", "fig-tree");
    wrap.appendChild(h("div", "fig-root", fig.root));
    const grid = h("div", "fig-branches");
    fig.branches.forEach(b => {
      const card = h("div", "fig-branch");
      card.appendChild(h("div", "fig-branch-label", b.label));
      if (b.items.length){
        const ul = h("ul");
        b.items.forEach(i => ul.appendChild(h("li", null, i)));
        card.appendChild(ul);
      }
      grid.appendChild(card);
    });
    wrap.appendChild(grid);
    return wrap;
  }

  /**
   * Things placed on two scales. Points are numbered and listed underneath, so labels never
   * overlap on a small screen.
   */
  function drawMap(fig){
    const wrap = h("div", "fig-map");
    const W = 320, H = 240, pad = { l: 34, r: 12, t: 12, b: 30 };
    const pw = W - pad.l - pad.r, ph = H - pad.t - pad.b;
    const svg = s("svg", { viewBox: `0 0 ${W} ${H}`, role: "img", "aria-label": `${fig.title}: ${fig.yLabel} against ${fig.xLabel}` });
    svg.appendChild(s("rect", { x: pad.l, y: pad.t, width: pw, height: ph, rx: 6 }, "fill:var(--bg-2);stroke:var(--line);"));
    // Faint cross-hairs at the middle of each scale.
    svg.appendChild(s("line", { x1: pad.l + pw / 2, y1: pad.t, x2: pad.l + pw / 2, y2: pad.t + ph }, "stroke:var(--line);stroke-dasharray:3 4;"));
    svg.appendChild(s("line", { x1: pad.l, y1: pad.t + ph / 2, x2: pad.l + pw, y2: pad.t + ph / 2 }, "stroke:var(--line);stroke-dasharray:3 4;"));
    const axis = "fill:var(--text-dim);font-size:10px;font-family:var(--sans);";
    svg.appendChild(s("text", { x: pad.l + pw / 2, y: H - 8, "text-anchor": "middle" }, axis + "font-weight:700;", `${fig.xLabel} →`));
    svg.appendChild(s("text", { x: 12, y: pad.t + ph / 2, "text-anchor": "middle", transform: `rotate(-90 12 ${pad.t + ph / 2})` }, axis + "font-weight:700;", `${fig.yLabel} →`));
    fig.points.forEach((p, i) => {
      // Keep the dot fully inside the plot at 0 and 100.
      const cx = pad.l + 11 + (p.x / 100) * (pw - 22), cy = pad.t + ph - 11 - (p.y / 100) * (ph - 22);
      svg.appendChild(s("circle", { cx, cy, r: 9 }, "fill:var(--brass);stroke:var(--panel);stroke-width:1.5;"));
      svg.appendChild(s("text", { x: cx, y: cy + 3.5, "text-anchor": "middle" }, "fill:var(--bg);font-size:10px;font-weight:700;font-family:var(--sans);", String(i + 1)));
    });
    wrap.appendChild(svg);
    const key = h("ol", "fig-map-key");
    fig.points.forEach(p => key.appendChild(h("li", null, p.label)));
    wrap.appendChild(key);
    return wrap;
  }

  /* ---------- a figure as plain lines (the editor) ---------- */

  /** Writes a figure as editable lines. */
  function toText(fig){
    const out = [`Title: ${fig.title}`];
    if (fig.type === "table"){
      if (fig.scale) out.push(`Scale: ${fig.scale.low} -> ${fig.scale.high}`);
      if (fig.markLabel) out.push(`Mark label: ${fig.markLabel}`);
      out.push(fig.columns.join(" | "));
      fig.rows.forEach((r, i) => {
        const cells = r.map((c, k) => (fig.marks && fig.marks[i] === k ? "*" : "") + c);
        if (fig.rowIcons && fig.rowIcons[i]) cells[0] = `[${fig.rowIcons[i]}] ${cells[0]}`;
        out.push(cells.join(" | "));
      });
    } else if (fig.type === "cards"){
      fig.cards.forEach(c => {
        out.push(`# ${c.icon ? `[${c.icon}] ` : ""}${c.name}${c.tagline ? ` — ${c.tagline}` : ""}`);
        if (c.badge) out.push(`Badge: ${c.badge}`);
        (c.meters || []).forEach(m => out.push(`${m.label}: ${m.value}`));
        (c.points || []).forEach(p => out.push(`- ${p}`));
      });
    } else if (fig.type === "flow"){
      fig.steps.forEach(st => out.push(st.detail ? `${st.label}: ${st.detail}` : st.label));
    } else if (fig.type === "tree"){
      out.push(`Root: ${fig.root}`);
      fig.branches.forEach(b => out.push(`${b.label}: ${b.items.join("; ")}`));
    } else {
      out.push(`Across: ${fig.xLabel}`, `Up: ${fig.yLabel}`);
      fig.points.forEach(p => out.push(`${p.label}: ${p.x}, ${p.y}`));
    }
    if (fig.caption) out.push(`Caption: ${fig.caption}`);
    return out.join("\n");
  }

  /** One line of help for the editor, by figure type. */
  const EDIT_HELP = {
    table: "One row per line, cells separated by | . The first row is the headings. Put * in front of the one cell to highlight in a row, and [icon] in front of a row's name. Scale: names the two ends, with -> between them.",
    cards: "Start each card with # then its name. Add — and a tagline, and [icon] before the name. Under it: Badge: for the one to start with, a meter as Name: 1 to 5, and points as lines starting with - .",
    flow: "One step per line: the step, then a colon and a detail if you want one.",
    tree: "Root: the idea. Then one part per line: the part, a colon, and its points separated by ; .",
    map: "Across: and Up: name the scales. Then one line per point: its name, a colon, and two numbers from 0 to 100 (across, up)."
  };

  /**
   * Reads the editor's lines back into a figure of the given type. Returns { figure } or
   * { error } (from clean()).
   */
  function fromText(type, text){
    const g = { type, title: "" };
    const lines = String(text || "").split("\n").map(x => x.trim()).filter(Boolean);
    const rest = [];
    const field = (line, name) => { const m = line.match(new RegExp("^" + name + "\\s*:\\s*(.*)$", "i")); return m ? m[1] : null; };
    lines.forEach(line => {
      let v;
      if ((v = field(line, "Title")) !== null) g.title = v;
      else if ((v = field(line, "Caption")) !== null) g.caption = v;
      else if (type === "tree" && (v = field(line, "Root")) !== null) g.root = v;
      else if (type === "map" && (v = field(line, "Across")) !== null) g.xLabel = v;
      else if (type === "map" && (v = field(line, "Up")) !== null) g.yLabel = v;
      else if (type === "table" && (v = field(line, "Mark label")) !== null) g.markLabel = v;
      else if (type === "table" && (v = field(line, "Scale")) !== null){ const ends = v.split("->"); g.scaleLow = ends[0]; g.scaleHigh = ends[1] || ""; }
      else rest.push(line);
    });
    /** Splits "name: rest" at the first colon. */
    const split = line => { const i = line.indexOf(":"); return i < 0 ? [line, ""] : [line.slice(0, i), line.slice(i + 1)]; };
    /** Takes a leading "[icon]" off a string: returns [icon, rest]. */
    const lead = text => { const m = text.match(/^\[([a-z]+)\]\s*(.*)$/i); return m ? [m[1], m[2]] : ["", text]; };
    if (type === "table"){
      const rows = rest.map(r => r.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim()));
      g.columns = rows[0] || [];
      g.rowIcons = []; g.marks = [];
      g.rows = rows.slice(1).map(r => {
        const [ic, name] = lead(r[0] || "");
        g.rowIcons.push(ic);
        const at = r.findIndex((c, k) => k > 0 && c.startsWith("*"));
        g.marks.push(at > 0 ? at : null);
        return r.map((c, k) => (k === 0 ? name : c.replace(/^\*\s*/, "")));
      });
    } else if (type === "cards"){
      g.cards = [];
      rest.forEach(line => {
        let m;
        if (line.startsWith("#")){
          const [ic, text] = lead(line.replace(/^#+\s*/, ""));
          const cutAt = text.search(/\s[—–-]\s/);
          g.cards.push({ icon: ic, name: cutAt < 0 ? text : text.slice(0, cutAt), tagline: cutAt < 0 ? "" : text.slice(cutAt + 3), meters: [], points: [] });
          return;
        }
        const card = g.cards[g.cards.length - 1];
        if (!card) return;
        if ((m = line.match(/^badge\s*:\s*(.*)$/i))) card.badge = m[1];
        else if ((m = line.match(/^[-•]\s*(.+)$/))) card.points.push(m[1]);
        else if ((m = line.match(/^(.+?)\s*:\s*([1-5])$/))) card.meters.push({ label: m[1], value: Number(m[2]) });
      });
    } else if (type === "flow"){
      g.steps = rest.map(r => { const [label, detail] = split(r); return { label, detail }; });
    } else if (type === "tree"){
      g.branches = rest.map(r => { const [label, items] = split(r); return { label, items: items.split(";") }; });
    } else {
      g.points = rest.map(r => { const [label, xy] = split(r); const n = xy.split(","); return { label, x: (n[0] || "").trim(), y: (n[1] || "").trim() }; });
    }
    return clean(g);
  }

  /* ---------- the Figure block inside an open entry ---------- */

  /** A row of small buttons. defs: [label, handler, extraClass]. */
  function buttons(defs){
    const row = h("div", "fig-actions");
    defs.forEach(d => { const b = h("button", "fig-btn" + (d[2] ? " " + d[2] : ""), d[0], { type: "button" }); b.addEventListener("click", d[1]); row.appendChild(b); });
    return row;
  }

  /** The editor's help line, with the icon names behind a "Icon names" toggle where they apply. */
  function editHelp(type){
    const box = h("div");
    box.appendChild(h("div", "fig-hint", EDIT_HELP[type]));
    if (type === "table" || type === "cards"){
      const d = h("details", "fig-icons");
      d.appendChild(h("summary", null, "Icon names"));
      const list = h("div", "fig-icon-list");
      ICON_NAMES.forEach(n => { const chip = h("span", "fig-icon-chip"); chip.appendChild(drawIcon(n, 14)); chip.appendChild(h("span", null, n)); list.appendChild(chip); });
      d.appendChild(list);
      box.appendChild(d);
    }
    return box;
  }

  /**
   * Adds the Figure block to an open Vault entry, above its action buttons.
   * @param {HTMLElement} detail The entry's open detail area (.vault-detail).
   * @param {"vault"|"topics"|"ideas"} kind Which Vault list the entry is in.
   * @param {object} rec The entry's record; rec.figure is read and updated in place.
   * @param {string} title The entry's name.
   * @param {Array<string|null>} texts The entry's text fields, in reading order.
   */
  function section(detail, kind, rec, title, texts){
    const block = h("div", "fig-block");
    // The card closes when clicked; nothing in the figure block should do that.
    block.addEventListener("click", e => e.stopPropagation());
    const actions = detail.querySelector(".vault-actions");
    detail.insertBefore(block, actions);
    const entryText = (texts || []).filter(Boolean).join("\n\n");
    /** The entry's saved figures. */
    const saved = () => figuresOf(rec.figure);

    /** Saves the entry's whole list of figures (null when it's empty) and redraws. */
    async function save(list, status){
      status.textContent = "Saving…";
      try{
        const value = list.length ? list : null;
        await api(`${PATHS[kind]}/${rec.id}`, "PATCH", { figure: value });
        rec.figure = value;
        show();
      } catch(e){ status.textContent = `Couldn't save: ${e.message}`; }
    }
    /** The saved list with one figure put at index at (added at the end when at is -1). */
    const withFigure = (fig, at) => { const list = saved(); if (at >= 0) list[at] = fig; else list.push(fig); return list; };

    /** The resting state: each saved figure with its tools, then the ways to add one. */
    function show(){
      block.textContent = "";
      const list = saved();
      block.appendChild(h("div", "vault-detail-label", list.length > 1 ? "Figures" : "Figure"));
      const status = h("div", "fig-status", "", { role: "status" });
      list.forEach((fig, i) => {
        block.appendChild(draw(fig));
        block.appendChild(buttons([
          ["✎ Edit figure", () => edit(fig, i)],
          ["↻ Redo", () => choose(i)],
          ["Remove", () => { if (confirm("Remove this figure? The entry's text stays.")) save(list.filter((f, k) => k !== i), status); }, "fig-btn-quiet"]
        ]));
      });
      if (!list.length) block.appendChild(h("div", "fig-hint", "A small table or diagram that sums this entry up."));
      if (list.length < MAX_FIGURES){
        block.appendChild(buttons([
          [list.length ? "✨ Add a figure" : "✨ Generate figure", () => choose(-1)],
          ["📋 Paste from a chat", () => paste(-1)],
          ["Copy prompt", () => copyPrompt(status), "fig-btn-quiet"]
        ]));
      }
      block.appendChild(status);
    }

    /** Asks which kind of figure to make, then makes it from the entry's text. */
    function choose(at){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure"));
      if (entryText.length < 20){
        block.appendChild(h("div", "fig-hint", "This entry needs a little more text first. Add an explanation or notes, or paste from a chat."));
        block.appendChild(buttons([["📋 Paste from a chat", () => paste(at)], ["Cancel", show, "fig-btn-quiet"]]));
        return;
      }
      block.appendChild(h("div", "fig-hint", "What kind? Best fit lets the AI choose."));
      block.appendChild(buttons([["Best fit", () => make("", entryText, at)]]
        .concat(TYPES.map(t => [TYPE_NAMES[t], () => make(t, entryText, at)]))
        .concat([["Cancel", show, "fig-btn-quiet"]])));
    }

    /** A box to paste a table or an answer from another chat; the figure keeps its content. */
    function paste(at){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure from a chat"));
      block.appendChild(h("div", "fig-hint", "Paste the table or the answer from your other chat. The figure keeps what you paste."));
      const ta = h("textarea", "fig-textarea", null, { rows: "7", "aria-label": "Text pasted from a chat", placeholder: "Paste here…" });
      block.appendChild(ta);
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Make figure", () => { const t = ta.value.trim(); if (t.length < 20){ status.textContent = "Paste a little more first."; return; } make("", t, at); }],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
      block.appendChild(status);
      ta.focus();
    }

    /**
     * Asks the relay for a figure and previews it. Nothing is saved until Save is tapped.
     * @param {string} type A figure type, or "" for best fit.
     * @param {string} text The text to draw from.
     * @param {number} at Which saved figure it replaces, or -1 for a new one.
     */
    async function make(type, text, at){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure"));
      const status = h("div", "fig-status fig-working", "Drawing your figure…", { role: "status" });
      block.appendChild(status);
      let fig;
      try{
        const out = await api("/figure/generate", "POST", { title, text, type: type || undefined });
        const v = clean(out && out.figure);
        if (v.error) throw new Error(v.error);
        fig = v.figure;
      } catch(e){
        status.classList.remove("fig-working");
        status.textContent = e.message;
        block.appendChild(buttons([["Try again", () => make(type, text, at)], ["Back", show, "fig-btn-quiet"]]));
        return;
      }
      preview(fig, at, () => make(type, text, at));
    }

    /** Shows a figure that isn't saved yet, with Save, Edit, Try again and Cancel. */
    function preview(fig, at, again){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure · not saved yet"));
      block.appendChild(draw(fig));
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Save figure", () => save(withFigure(fig, at), status), "fig-btn-main"],
        ["✎ Edit", () => edit(fig, at)],
        ["Try again", again],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
      block.appendChild(status);
    }

    /** Edits a figure as plain lines. */
    function edit(fig, at){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", `Edit figure · ${TYPE_NAMES[fig.type]}`));
      block.appendChild(editHelp(fig.type));
      const ta = h("textarea", "fig-textarea fig-mono", null, { rows: "10", "aria-label": "Figure, as lines", spellcheck: "false" });
      ta.value = toText(fig);
      block.appendChild(ta);
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Save figure", () => { const v = fromText(fig.type, ta.value); if (v.error){ status.textContent = v.error; return; } save(withFigure(v.figure, at), status); }, "fig-btn-main"],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
      block.appendChild(status);
    }

    /** Copies a prompt for making a custom graphic in another AI chat. */
    async function copyPrompt(status){
      const prompt = `Create one clean, simple graphic that helps me remember the idea below. Use a clear title, short labels and plenty of white space; no decoration. Give it to me as a PNG image I can save.\n\nIdea: ${title}\n\n${entryText || "(no notes yet)"}`;
      try{
        await navigator.clipboard.writeText(prompt);
        status.textContent = "Prompt copied. Run it in another chat, save the image, then add it here with ✎ Edit → attach.";
      } catch(e){
        status.textContent = "Couldn't copy on this device.";
      }
    }

    show();
  }

  /* ---------- From a chat: pasted text becomes a new Topic ---------- */

  /**
   * Opens the "From a chat" sheet. Pasted text becomes a Topic (text and figure), previewed
   * before it's saved.
   * @param {function} onSaved Called after the topic is saved (to show the Topics list).
   */
  function importFromChat(onSaved){
    const overlay = h("div", "fig-overlay", null, { role: "dialog", "aria-modal": "true", "aria-label": "New topic from a chat" });
    const sheet = h("div", "fig-sheet");
    overlay.appendChild(sheet);
    const close = () => { document.removeEventListener("keydown", onKey); overlay.remove(); };
    const onKey = e => { if (e.key === "Escape") close(); };
    document.addEventListener("keydown", onKey);
    overlay.addEventListener("click", e => { if (e.target === overlay) close(); });

    const row = buttons;

    /** Step 1: the paste box. */
    function askText(prefill, message){
      sheet.textContent = "";
      sheet.appendChild(h("h2", "fig-sheet-title", "New topic from a chat"));
      sheet.appendChild(h("div", "fig-hint", "Paste a table or an answer from another chat. My PD turns it into a topic and keeps each table or set of cards as a figure. You check it before it's saved."));
      const ta = h("textarea", "fig-textarea", null, { rows: "10", "aria-label": "Text pasted from a chat", placeholder: "Paste here…" });
      ta.value = prefill || "";
      sheet.appendChild(ta);
      const status = h("div", "fig-status", message || "", { role: "status" });
      sheet.appendChild(row([
        ["Make topic", () => { const t = ta.value.trim(); if (t.length < 40){ status.textContent = "Paste a little more first."; return; } convert(t); }, "fig-btn-main"],
        ["Cancel", close, "fig-btn-quiet"]
      ]));
      sheet.appendChild(status);
      ta.focus();
    }

    /** Step 2: the relay converts the text. */
    async function convert(text){
      sheet.textContent = "";
      sheet.appendChild(h("h2", "fig-sheet-title", "New topic from a chat"));
      sheet.appendChild(h("div", "fig-status fig-working", "Reading what you pasted…", { role: "status" }));
      try{
        const out = await api("/figure/import", "POST", { text });
        // The relay sends "figures" (v2); a single "figure" is read too.
        const figs = figuresOf(out && (Array.isArray(out.figures) ? out.figures : out.figure));
        review(text, {
          topic: str(out && out.title, 120),
          subject: (Array.isArray(out && out.subjects) ? out.subjects : []).map(x => str(x, 30).replace(/,/g, "")).filter(Boolean).slice(0, 4).join(", "),
          simple_explanation: String((out && out.simple) || "").trim(),
          full_explanation: String((out && out.full) || "").trim(),
          figure: figs.length ? figs : null
        });
      } catch(e){
        askText(text, e.message);
      }
    }

    /** Step 3: check the result, then save it as a topic. */
    function review(text, topic){
      sheet.textContent = "";
      sheet.appendChild(h("h2", "fig-sheet-title", "Check your new topic"));
      const name = h("input", "fig-input", null, { type: "text", "aria-label": "Topic name", maxlength: "120" });
      name.value = topic.topic;
      sheet.appendChild(name);
      if (topic.subject) sheet.appendChild(h("div", "fig-hint", `Subjects: ${topic.subject}`));
      if (topic.simple_explanation){
        sheet.appendChild(h("div", "vault-detail-label", "Simple explanation"));
        sheet.appendChild(h("div", "vault-detail-text", topic.simple_explanation));
      }
      sheet.appendChild(h("div", "vault-detail-label", topic.figure && topic.figure.length > 1 ? "Figures" : "Figure"));
      if (topic.figure) topic.figure.forEach(f => sheet.appendChild(draw(f)));
      else sheet.appendChild(h("div", "fig-hint", "No figure could be made from this. The text is still saved; you can add a figure from the topic later."));
      if (topic.full_explanation){
        sheet.appendChild(h("div", "vault-detail-label", "Full explanation"));
        sheet.appendChild(h("div", "vault-detail-text fig-clip", topic.full_explanation));
      }
      const status = h("div", "fig-status", "", { role: "status" });
      sheet.appendChild(row([
        ["Save as topic", async () => {
          const record = Object.assign({}, topic, { topic: name.value.trim() });
          if (!record.topic){ status.textContent = "Name the topic first."; return; }
          ["subject", "simple_explanation", "full_explanation"].forEach(k => { if (!record[k]) record[k] = null; });
          status.textContent = "Saving…";
          try{
            await api("/topics", "POST", record);
            close();
            if (onSaved) onSaved();
          } catch(e){ status.textContent = `Couldn't save: ${e.message}`; }
        }, "fig-btn-main"],
        ["Back", () => askText(text), ""],
        ["Cancel", close, "fig-btn-quiet"]
      ]));
      sheet.appendChild(status);
    }

    document.body.appendChild(overlay);
    askText("");
  }

  /* ---------- styles (theme variables come from index.html) ---------- */

  const css = `
  .fig-block{margin-top:12px; padding-top:10px; border-top:1px dashed var(--line);}
  .fig-hint{font-size:12px; color:var(--text-dim); margin-top:4px; line-height:1.45;}
  .fig-status{font-size:12px; color:var(--text-dim); margin-top:8px; min-height:1em; line-height:1.4;}
  .fig-working::before{content:""; display:inline-block; width:10px; height:10px; margin-right:7px; border-radius:50%; border:2px solid var(--brass-dim); border-top-color:var(--brass); vertical-align:-1px; animation:fig-spin .9s linear infinite;}
  @keyframes fig-spin{to{transform:rotate(360deg);}}
  @media (prefers-reduced-motion: reduce){ .fig-working::before{animation:none;} }
  .fig-actions{display:flex; flex-wrap:wrap; gap:8px; margin-top:10px;}
  .fig-btn{padding:7px 12px; border-radius:8px; font-size:11.5px; font-weight:700; cursor:pointer; border:1px solid var(--line); background:var(--bg-2); color:var(--text); font-family:var(--sans);}
  .fig-btn:hover{border-color:var(--brass);}
  .fig-btn:focus-visible, .fig-textarea:focus-visible, .fig-input:focus-visible, .fig-scroll:focus-visible{outline:2px solid var(--brass); outline-offset:2px;}
  .fig-btn-main{background:var(--brass); border-color:var(--brass); color:var(--bg);}
  .fig-btn-quiet{background:transparent; border-color:transparent; color:var(--text-dim);}
  .fig-textarea, .fig-input{display:block; width:100%; margin-top:8px; padding:10px; border-radius:8px; border:1px solid var(--line); background:var(--bg); color:var(--text); font-family:var(--sans); font-size:14px; line-height:1.45;}
  .fig-textarea{resize:vertical;}
  .fig-mono{font-family:ui-monospace, SFMono-Regular, Menlo, Consolas, monospace; font-size:12.5px; white-space:pre; overflow-x:auto;}
  .fig{margin:8px 0 0; padding:12px; border:1px solid var(--line); border-radius:10px; background:var(--panel);}
  .fig-title{font-family:var(--serif); font-size:15px; color:var(--text); margin-bottom:10px; line-height:1.3;}
  .fig-caption{font-size:11.5px; color:var(--text-dim); margin-top:10px; line-height:1.45;}
  .fig-scroll{overflow-x:auto; -webkit-overflow-scrolling:touch; border-radius:6px;}
  .fig-table{border-collapse:collapse; width:100%; font-size:12.5px; line-height:1.4;}
  .fig-table th, .fig-table td{padding:7px 9px; border:1px solid var(--line); text-align:left; vertical-align:top; min-width:92px;}
  .fig-table thead th{background:var(--brass-soft); color:var(--brass); font-size:10.5px; letter-spacing:.06em; text-transform:uppercase;}
  .fig-table tbody th{font-weight:700; color:var(--text); background:var(--bg-2);}
  .fig-table td{color:var(--text);}
  .fig-flow{list-style:none; margin:0; padding:0;}
  .fig-step{display:flex; gap:10px; align-items:flex-start; padding:9px 10px; border:1px solid var(--line); border-radius:8px; background:var(--bg-2); position:relative;}
  .fig-step + .fig-step{margin-top:22px;}
  .fig-step + .fig-step::before{content:"↓"; position:absolute; top:-21px; left:14px; color:var(--brass); font-size:14px; line-height:20px;}
  .fig-step-n{flex:none; width:22px; height:22px; border-radius:50%; background:var(--brass); color:var(--bg); font-size:11px; font-weight:700; display:flex; align-items:center; justify-content:center;}
  .fig-step-label{font-weight:700; font-size:13px; color:var(--text); line-height:1.35;}
  .fig-step-detail{font-size:12px; color:var(--text-dim); margin-top:2px; line-height:1.45;}
  .fig-root{text-align:center; font-weight:700; font-size:13.5px; padding:9px 12px; border-radius:8px; background:var(--brass-soft); color:var(--brass); border:1px solid var(--brass-dim);}
  .fig-branches{display:grid; grid-template-columns:repeat(auto-fit, minmax(130px, 1fr)); gap:8px; margin-top:8px;}
  .fig-branch{padding:9px 10px; border:1px solid var(--line); border-top:2px solid var(--brass); border-radius:8px; background:var(--bg-2);}
  .fig-branch-label{font-weight:700; font-size:12.5px; color:var(--text); line-height:1.35;}
  .fig-branch ul{margin:6px 0 0; padding-left:16px; font-size:12px; color:var(--text-dim); line-height:1.45;}
  .fig-map svg{display:block; width:100%; max-width:440px; height:auto; margin:0 auto;}
  .fig-map-key{margin:8px 0 0; padding-left:22px; font-size:12px; color:var(--text); line-height:1.5; columns:2; column-gap:22px;}
  .fig-icon{flex:none; vertical-align:-3px;}
  .fig + .fig-actions{margin-top:8px;}
  .fig-actions + .fig{margin-top:16px;}
  .fig-scale{display:flex; align-items:center; gap:8px; font-size:11px; color:var(--text-dim); margin-bottom:8px;}
  .fig-scale-line{flex:1; height:0; border-top:1px solid var(--line); position:relative;}
  .fig-scale-line::after{content:""; position:absolute; right:0; top:-4px; border-left:6px solid var(--text-dim); border-top:3.5px solid transparent; border-bottom:3.5px solid transparent;}
  .fig-rowname{white-space:normal;}
  .fig-rowname .fig-icon, .fig-one-row .fig-icon{margin-right:6px; color:var(--brass);}
  .fig-table td.fig-mark, .fig-one-cell.fig-mark{background:var(--brass-soft); box-shadow:inset 0 0 0 1.5px var(--brass);}
  .fig-mark-label{display:inline-block; font-size:9.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--bg); background:var(--brass); border-radius:4px; padding:1px 6px; white-space:nowrap;}
  .fig-table td .fig-mark-label{display:block; width:max-content; margin-bottom:4px;}
  .fig-one-rows{display:flex; flex-wrap:wrap; gap:6px;}
  .fig-one-row{display:inline-flex; align-items:center; padding:7px 11px; border-radius:999px; border:1px solid var(--line); background:var(--bg-2); color:var(--text); font-size:12px; font-weight:700; font-family:var(--sans); cursor:pointer; min-height:34px;}
  .fig-one-row.on{background:var(--brass-dim); border-color:var(--brass); color:var(--brass);}
  .fig-one-row:focus-visible, .fig-switch:focus-visible{outline:2px solid var(--brass); outline-offset:2px;}
  .fig-one-cells{margin-top:10px; display:grid; gap:6px;}
  .fig-one-cell{padding:9px 11px; border-radius:8px; border:1px solid var(--line); background:var(--bg-2);}
  .fig-one-col{display:flex; align-items:center; gap:8px; font-size:10.5px; font-weight:700; letter-spacing:.06em; text-transform:uppercase; color:var(--brass);}
  .fig-one-text{font-size:13px; color:var(--text); margin-top:3px; line-height:1.45;}
  .fig-switch{margin-top:10px; padding:4px 0; background:none; border:none; color:var(--text-dim); font-size:11.5px; font-family:var(--sans); text-decoration:underline; cursor:pointer;}
  .fig-cards{display:grid; grid-template-columns:repeat(auto-fit, minmax(210px, 1fr)); gap:8px;}
  .fig-card{padding:11px 12px; border:1px solid var(--line); border-radius:10px; background:var(--bg-2);}
  .fig-card-pick{box-shadow:inset 0 0 0 1.5px var(--brass);}
  .fig-card-top{display:flex; align-items:center; gap:10px; margin-bottom:8px;}
  .fig-card-icon{flex:none; width:42px; height:42px; border-radius:50%; background:var(--brass-soft); color:var(--brass); display:flex; align-items:center; justify-content:center;}
  .fig-card-names{flex:1; min-width:0;}
  .fig-card-name{font-weight:700; font-size:14px; color:var(--text); line-height:1.3;}
  .fig-card-tag{font-size:12px; color:var(--text-dim); line-height:1.35;}
  .fig-meter{display:flex; align-items:center; gap:4px; font-size:11.5px; color:var(--text-dim); margin:3px 0;}
  .fig-meter-label{width:70px; flex:none;}
  .fig-dot{width:9px; height:9px; border-radius:50%; border:1px solid var(--text-dim); display:inline-block;}
  .fig-dot.on{background:var(--brass); border-color:var(--brass);}
  .fig-card ul{margin:8px 0 0; padding-left:17px; font-size:12.5px; color:var(--text); line-height:1.5;}
  .fig-icons{margin-top:6px; font-size:12px; color:var(--text-dim);}
  .fig-icons summary{cursor:pointer;}
  .fig-icon-list{display:flex; flex-wrap:wrap; gap:4px 10px; margin-top:6px;}
  .fig-icon-chip{display:inline-flex; align-items:center; gap:4px; font-size:11.5px; color:var(--text);}
  .fig-overlay{position:fixed; inset:0; z-index:400; background:rgba(0,0,0,0.6); display:flex; align-items:flex-end; justify-content:center;}
  .fig-sheet{width:100%; max-width:640px; max-height:92vh; overflow-y:auto; background:var(--panel); border:1px solid var(--line); border-bottom:none; border-radius:16px 16px 0 0; padding:18px 16px calc(18px + env(safe-area-inset-bottom));}
  .fig-sheet-title{font-family:var(--serif); font-size:19px; font-weight:400; margin:0 0 4px; color:var(--text);}
  .fig-sheet .vault-detail-label{margin-top:14px;}
  .fig-clip{max-height:140px; overflow-y:auto; padding-right:4px;}
  `;
  document.head.appendChild(h("style", null, css));

  window.MyPDFigure = { section, importFromChat, clean, figuresOf, draw, drawIcon, toText, fromText, ICON_NAMES };
})();
