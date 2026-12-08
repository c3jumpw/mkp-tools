/*
  figure.js — Vault figures for My PD (loaded by index.html, beside it).

  PURPOSE
    Gives every Vault entry (term, topic, idea) one small figure: a comparison table, a flow
    of steps, a tree of parts or a two-axis map. The relay's AI writes the figure's content
    (/figure/generate, /figure/import); this file draws it, lets you edit it, and saves it in
    the entry's "figure" field through the normal Vault routes.

  RESPONSIBILITIES
    - MyPDFigure.section(detail, kind, rec, title, texts): the Figure block inside an open
      entry: Generate figure, Paste from a chat, Copy prompt, and for a saved figure Edit,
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
    - Colours come from index.html's theme variables, so figures follow dark and light.
    - Clicks inside the block don't reach the entry card (which would close it).

  VERSION HISTORY
    v1  2026-12-08  First version: table, flow, tree and map; generate, paste, edit, import.
*/
(function(){
  "use strict";

  const TYPES = ["table", "flow", "tree", "map"];
  const TYPE_NAMES = { table: "Table", flow: "Flow", tree: "Tree", map: "Map" };
  const L = { title: 90, caption: 240, cell: 220, label: 70, detail: 200, columns: [2, 6], rows: [1, 14], steps: [2, 9], branches: [2, 7], items: 7, points: [2, 14] };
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
      const rows = (Array.isArray(g.rows) ? g.rows : [])
        .map(r => Array.isArray(r) ? r : (r && Array.isArray(r.cells) ? r.cells : []))
        .map(r => columns.map((c, i) => str(r[i], L.cell)))
        .filter(r => r.some(Boolean)).slice(0, L.rows[1]);
      if (!rows.length) return { error: "A table needs at least one row." };
      out.columns = columns; out.rows = rows;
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

  /* ---------- drawing ---------- */

  /** Draws a cleaned figure. Returns a <figure> element. */
  function draw(fig){
    // "fig-kind-…" (not "fig-table" etc.): those names belong to the drawings inside.
    const box = h("figure", "fig fig-kind-" + fig.type);
    box.appendChild(h("div", "fig-title", fig.title));
    if (fig.type === "table") box.appendChild(drawTable(fig));
    else if (fig.type === "flow") box.appendChild(drawFlow(fig));
    else if (fig.type === "tree") box.appendChild(drawTree(fig));
    else box.appendChild(drawMap(fig));
    if (fig.caption) box.appendChild(h("figcaption", "fig-caption", fig.caption));
    return box;
  }

  /** A comparison table; the first column names each row. Scrolls sideways when wide. */
  function drawTable(fig){
    const wrap = h("div", "fig-scroll", null, { tabindex: "0", role: "region", "aria-label": fig.title });
    const table = h("table", "fig-table");
    const head = h("tr");
    fig.columns.forEach(c => head.appendChild(h("th", null, c, { scope: "col" })));
    const thead = h("thead"); thead.appendChild(head); table.appendChild(thead);
    const body = h("tbody");
    fig.rows.forEach(r => {
      const tr = h("tr");
      r.forEach((cell, i) => tr.appendChild(i === 0 ? h("th", null, cell, { scope: "row" }) : h("td", null, cell)));
      body.appendChild(tr);
    });
    table.appendChild(body);
    wrap.appendChild(table);
    return wrap;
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
      out.push(fig.columns.join(" | "));
      fig.rows.forEach(r => out.push(r.join(" | ")));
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
    table: "One row per line, cells separated by | . The first row is the headings.",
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
      else rest.push(line);
    });
    /** Splits "name: rest" at the first colon. */
    const split = line => { const i = line.indexOf(":"); return i < 0 ? [line, ""] : [line.slice(0, i), line.slice(i + 1)]; };
    if (type === "table"){
      const rows = rest.map(r => r.replace(/^\|/, "").replace(/\|$/, "").split("|").map(c => c.trim()));
      g.columns = rows[0] || [];
      g.rows = rows.slice(1);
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

    /** Saves (or clears, with null) the entry's figure and redraws the block. */
    async function save(fig, status){
      status.textContent = fig ? "Saving…" : "Removing…";
      try{
        await api(`${PATHS[kind]}/${rec.id}`, "PATCH", { figure: fig });
        rec.figure = fig;
        show();
      } catch(e){ status.textContent = `Couldn't save: ${e.message}`; }
    }

    /** A row of small buttons. defs: [label, handler, extraClass]. */
    function buttons(defs){
      const row = h("div", "fig-actions");
      defs.forEach(d => { const b = h("button", "fig-btn" + (d[2] ? " " + d[2] : ""), d[0], { type: "button" }); b.addEventListener("click", d[1]); row.appendChild(b); });
      return row;
    }

    /** The resting state: the saved figure with its tools, or the ways to add one. */
    function show(){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure"));
      const status = h("div", "fig-status", "", { role: "status" });
      const saved = rec.figure ? clean(rec.figure).figure : null;
      if (saved){
        block.appendChild(draw(saved));
        block.appendChild(buttons([
          ["✎ Edit figure", () => edit(saved)],
          ["↻ Redo", () => choose()],
          ["Remove", () => { if (confirm("Remove this figure? The entry's text stays.")) save(null, status); }, "fig-btn-quiet"]
        ]));
      } else {
        block.appendChild(h("div", "fig-hint", "A small table or diagram that sums this entry up."));
        block.appendChild(buttons([
          ["✨ Generate figure", () => choose()],
          ["📋 Paste from a chat", () => paste()],
          ["Copy prompt", () => copyPrompt(status), "fig-btn-quiet"]
        ]));
      }
      block.appendChild(status);
    }

    /** Asks which kind of figure to make, then makes it from the entry's text. */
    function choose(){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure"));
      if (entryText.length < 20){
        block.appendChild(h("div", "fig-hint", "This entry needs a little more text first. Add an explanation or notes, or paste from a chat."));
        block.appendChild(buttons([["📋 Paste from a chat", () => paste()], ["Cancel", show, "fig-btn-quiet"]]));
        return;
      }
      block.appendChild(h("div", "fig-hint", "What kind? Best fit lets the AI choose."));
      block.appendChild(buttons([
        ["Best fit", () => make("", entryText)],
        ["Table", () => make("table", entryText)],
        ["Flow", () => make("flow", entryText)],
        ["Tree", () => make("tree", entryText)],
        ["Map", () => make("map", entryText)],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
    }

    /** A box to paste a table or an answer from another chat; the figure keeps its content. */
    function paste(){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure from a chat"));
      block.appendChild(h("div", "fig-hint", "Paste the table or the answer from your other chat. The figure keeps what you paste."));
      const ta = h("textarea", "fig-textarea", null, { rows: "7", "aria-label": "Text pasted from a chat", placeholder: "Paste here…" });
      block.appendChild(ta);
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Make figure", () => { const t = ta.value.trim(); if (t.length < 20){ status.textContent = "Paste a little more first."; return; } make("", t, t); }],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
      block.appendChild(status);
      ta.focus();
    }

    /**
     * Asks the relay for a figure and previews it. Nothing is saved until Save is tapped.
     * @param {string} type A figure type, or "" for best fit.
     * @param {string} text The text to draw from.
     * @param {string} [pasted] Set when the text was pasted, so Try again returns to it.
     */
    async function make(type, text, pasted){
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
        block.appendChild(buttons([["Try again", () => make(type, text, pasted)], ["Back", show, "fig-btn-quiet"]]));
        return;
      }
      preview(fig, () => make(type, text, pasted));
    }

    /** Shows a figure that isn't saved yet, with Save, Try again and Cancel. */
    function preview(fig, again){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", "Figure · not saved yet"));
      block.appendChild(draw(fig));
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Save figure", () => save(fig, status), "fig-btn-main"],
        ["✎ Edit", () => edit(fig)],
        ["Try again", again],
        ["Cancel", show, "fig-btn-quiet"]
      ]));
      block.appendChild(status);
    }

    /** Edits a figure as plain lines. */
    function edit(fig){
      block.textContent = "";
      block.appendChild(h("div", "vault-detail-label", `Edit figure · ${TYPE_NAMES[fig.type]}`));
      block.appendChild(h("div", "fig-hint", EDIT_HELP[fig.type]));
      const ta = h("textarea", "fig-textarea fig-mono", null, { rows: "9", "aria-label": "Figure, as lines", spellcheck: "false" });
      ta.value = toText(fig);
      block.appendChild(ta);
      const status = h("div", "fig-status", "", { role: "status" });
      block.appendChild(buttons([
        ["Save figure", () => { const v = fromText(fig.type, ta.value); if (v.error){ status.textContent = v.error; return; } save(v.figure, status); }, "fig-btn-main"],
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

    /** A row of buttons for the sheet. */
    function row(defs){
      const r = h("div", "fig-actions");
      defs.forEach(d => { const b = h("button", "fig-btn" + (d[2] ? " " + d[2] : ""), d[0], { type: "button" }); b.addEventListener("click", d[1]); r.appendChild(b); });
      return r;
    }

    /** Step 1: the paste box. */
    function askText(prefill, message){
      sheet.textContent = "";
      sheet.appendChild(h("h2", "fig-sheet-title", "New topic from a chat"));
      sheet.appendChild(h("div", "fig-hint", "Paste a table or an answer from another chat. My PD turns it into a topic with a figure. You check it before it's saved."));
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
        const fig = out && out.figure ? clean(out.figure).figure || null : null;
        review(text, {
          topic: str(out && out.title, 120),
          subject: (Array.isArray(out && out.subjects) ? out.subjects : []).map(x => str(x, 30).replace(/,/g, "")).filter(Boolean).slice(0, 4).join(", "),
          simple_explanation: String((out && out.simple) || "").trim(),
          full_explanation: String((out && out.full) || "").trim(),
          figure: fig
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
      sheet.appendChild(h("div", "vault-detail-label", "Figure"));
      if (topic.figure) sheet.appendChild(draw(topic.figure));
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
  .fig-overlay{position:fixed; inset:0; z-index:400; background:rgba(0,0,0,0.6); display:flex; align-items:flex-end; justify-content:center;}
  .fig-sheet{width:100%; max-width:640px; max-height:92vh; overflow-y:auto; background:var(--panel); border:1px solid var(--line); border-bottom:none; border-radius:16px 16px 0 0; padding:18px 16px calc(18px + env(safe-area-inset-bottom));}
  .fig-sheet-title{font-family:var(--serif); font-size:19px; font-weight:400; margin:0 0 4px; color:var(--text);}
  .fig-sheet .vault-detail-label{margin-top:14px;}
  .fig-clip{max-height:140px; overflow-y:auto; padding-right:4px;}
  `;
  document.head.appendChild(h("style", null, css));

  window.MyPDFigure = { section, importFromChat, clean, draw, toText, fromText };
})();
