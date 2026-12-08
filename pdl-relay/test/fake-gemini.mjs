/**
 * fake-gemini.mjs — a stand-in for Gemini's generateContent, for offline tests.
 *
 * PURPOSE
 *   Reads the relay's real prompt (the <source> block, the requested count, types and
 *   lectures) and answers with questions built from that source, so the relay's validation,
 *   de-duplication and saving run exactly as they would live. Explanation prompts get a
 *   short canned answer.
 *
 * OPTIONS
 *   badEvery: every Nth question gets a quote that isn't in the source (tests the guard).
 *   failNext: the next call answers HTTP 500.
 *   refuseThinking / refuseOrdering: answer 400 when thinkingConfig / propertyOrdering is sent.
 *   stepsBug: copy what live Gemini did (relay v8): when the schema offers "steps", scenario
 *             questions put their answers there and leave out "options".
 *   hangCall: the call with this number (1 = the first) never answers; it ends only when the
 *             relay's deadline aborts it, like the request that stalled a live starter run.
 *
 * VERSION HISTORY
 *   v1  2026-12-07  First version.
 *   v2  2026-12-07  Options as { text, correct } (scenario keeps the old index shape); a thought
 *                   part before the answer; records generationConfig; refuseThinking option.
 *   v3  2026-12-07  Scenario text in "situation"; scenarios come back as single + situation.
 *   v4  2026-12-08  stepsBug and refuseOrdering options; records each call's schema fields.
 *   v5  2026-12-08  hangCall option (a call that only ends when the relay gives up on it).
 *   v6  2026-12-08  Vault figures: answers /figure/generate and /figure/import prompts;
 *                   badFigure makes the figure unusable.
 *   v7  2026-12-08  Figures v2: tables with icons, marks and a scale; cards; import answers
 *                   with "figures" (a table and cards).
 *   v8  2026-12-08  Import's two prompts (text; figures) are answered separately.
 *   v9  2026-12-08  Import's plan and per-figure prompts; refuses a figure schema that has
 *                   length limits, as live Gemini did.
 *   v10 2026-12-08  Best fit's choose prompt (answers chooseType, default "table");
 *                   badFigures: the next N figures come back unusable, then good ones.
 */

/**
 * Creates the fake. `handle(request)` answers like the Gemini REST API.
 * @param {{badEvery?: number}} [opts]
 */
export function createFakeGemini(opts) {
  const state = { calls: 0, prompts: [], configs: [], badEvery: (opts && opts.badEvery) || 0, failNext: false, refuseThinking: false, refuseOrdering: false, stepsBug: false, hangCall: 0, badFigure: false, badFigures: 0, chooseType: "", serial: 0 };

  /** Splits the prompt's <source> block into lectures: { number, title, text }. */
  function lecturesFrom(prompt) {
    const m = prompt.match(/<source>\n([\s\S]*?)\n<\/source>/);
    if (!m) return [];
    const parts = m[1].split(/\n?(?=\[Lecture \d+ · )/).filter(Boolean);
    return parts.map(p => {
      const h = p.match(/^\[Lecture (\d+) · ([^\]·]+?)(?: · OB [^\]]+)?\]\n?/);
      return h ? { number: Number(h[1]), title: h[2].trim(), text: p.slice(h[0].length) } : null;
    }).filter(Boolean);
  }

  /** Sentences of at least six words, used as supporting quotes. */
  function sentences(text) {
    return text.replace(/\n…\n/g, " ").split(/(?<=[.?!])\s+/).map(s => s.trim()).filter(s => s.split(/\s+/).length >= 6);
  }

  /** Builds one question of the given type from a lecture. */
  function makeQuestion(type, lecture, i, difficulty) {
    const n = ++state.serial;
    const ss = sentences(lecture.text);
    const sentence = ss.length ? ss[(i + n) % ss.length] : lecture.text.slice(0, 80);
    const words = sentence.replace(/[.?!]$/, "").split(/\s+/);
    let quote = words.slice(0, Math.min(14, words.length)).join(" ");
    if (state.badEvery && n % state.badEvery === 0) quote = "this sentence was never said in any lecture at all";
    // Two serial-based code words keep fake stems distinct enough for the near-duplicate check.
    const W = ["amber", "birch", "cobalt", "delta", "ember", "fjord", "garnet", "harbor", "indigo", "juniper", "kestrel", "lumen", "maple", "nimbus", "onyx", "prairie", "quartz", "raven", "sierra", "tundra", "umber", "velvet", "willow", "xenon", "yonder", "zephyr"];
    const tag = `${lecture.title} (${W[n % 26]} ${W[(n * 7 + 3) % 26]} ${n})`;
    const base = { type, lecture: lecture.number, difficulty, explanation: `The lecture says: "${quote}". That is why the answer fits and the others don't.`, sourceQuote: quote };
    switch (type) {
      // Options come back as { text, correct } (what the relay asks for since v2)...
      case "single": return Object.assign(base, { stem: `Which statement about ${tag} matches the lecture?`, options: [`Right idea ${n}`, `Wrong idea A${n}`, `Wrong idea B${n}`, `Wrong idea C${n}`].map((t, k) => ({ text: t, correct: k === 0 })) });
      case "multi": return Object.assign(base, { stem: `Which two are true about ${tag}? Choose two.`, options: [`True one ${n}`, `False one ${n}`, `True two ${n}`, `False two ${n}`, `False three ${n}`].map((t, k) => ({ text: t, correct: k === 0 || k === 2 })) });
      // Scenarios come back the way the relay asks for them: a single with a situation. (The
      // old index shape is covered by validateGenerated's unit tests; under a schema it can't
      // come back.)
      case "scenario": return Object.assign(base, { type: "single", situation: `A small company is reviewing ${tag} after an incident. The manager wants the option the lecture recommends.`, stem: "What should the team do first?", options: [`Plan step ${n}`, `Skip step ${n}`, `Delay step ${n}`, `Ignore step ${n}`].map((t, k) => ({ text: t, correct: k === 0 })) });
      case "truefalse": return Object.assign(base, { stem: `${tag}: ${quote}.`, answerTrue: true });
      case "fill": return Object.assign(base, { stem: `The lecture on ${tag} calls this idea ____.`, accepted: [`term${n}`, `term ${n}`] });
      case "matching": return Object.assign(base, { stem: `Match each item to its description (${tag}).`, pairs: [1, 2, 3, 4].map(k => ({ left: `Item ${k}-${n}`, right: `Description ${k}-${n}` })) });
      case "ordering": return Object.assign(base, { stem: `Put these steps for ${tag} in order.`, steps: [1, 2, 3, 4, 5].map(k => `Step ${k} of ${n}`) });
      default: return base;
    }
  }

  /** Answers one generateContent request. */
  async function handle(request) {
    state.calls++;
    if (request.headers.get("x-goog-api-key") !== "gemini-key-test") return new Response(JSON.stringify({ error: { message: "API key not valid" } }), { status: 400 });
    if (state.failNext) { state.failNext = false; return new Response(JSON.stringify({ error: { message: "overloaded" } }), { status: 500 }); }
    if (state.hangCall && state.calls === state.hangCall) {
      // Never answers: wait for the caller's abort signal, then fail the way fetch does.
      // (Node doesn't keep the process alive for AbortSignal.timeout, so a plain timer holds
      // the event loop open while we wait; it never fires before the relay's deadline.)
      await new Promise((resolve, reject) => {
        const keepAlive = setTimeout(() => reject(new Error("fake Gemini: the relay never gave up")), 5000);
        const fail = () => { clearTimeout(keepAlive); reject(request.signal.reason); };
        if (request.signal.aborted) fail(); else request.signal.addEventListener("abort", fail);
      });
    }
    const body = await request.json();
    const prompt = body.contents[0].parts[0].text;
    state.prompts.push(prompt);
    state.configs.push(body.generationConfig);
    if (state.refuseThinking && body.generationConfig.thinkingConfig) {
      return new Response(JSON.stringify({ error: { message: "Invalid JSON payload received. Unknown name \"thinkingLevel\" at 'generation_config.thinking_config'" } }), { status: 400 });
    }
    const schemaText = JSON.stringify(body.generationConfig.responseSchema || {});
    if (state.refuseOrdering && schemaText.includes("propertyOrdering")) {
      return new Response(JSON.stringify({ error: { message: "Invalid JSON payload received. Unknown name \"propertyOrdering\" at 'generation_config.response_schema'" } }), { status: 400 });
    }
    const itemProps = (((((body.generationConfig.responseSchema || {}).properties || {}).questions || {}).items || {}).properties) || {};
    let out;
    if (prompt.includes("Choose the one kind of figure")) {
      const pick = { type: state.chooseType || "table" };
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(pick) }] }, finishReason: "STOP" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (prompt.includes("Make one small figure") || prompt.includes("pasted the text below from another chat")) {
      // Vault figures: a figure of the asked type (or a table), sometimes deliberately broken.
      const asked = (prompt.match(/Make a "(\w+)" figure/) || [])[1] || "table";
      // Real Gemini refuses a figure schema with length limits on its nested lists.
      if (/"maxItems"/.test(JSON.stringify(itemProps)) || (body.generationConfig.responseSchema.properties.columns && /maxItems/.test(schemaText))) {
        return new Response(JSON.stringify({ error: { message: "The specified schema produces a constraint that has too many states for serving." } }), { status: 400 });
      }
      const figures = {
        table: { type: "table", title: "Sample models compared", scaleLow: "Cheaper", scaleHigh: "Deeper", columns: ["Model", "Best for", "Weakness"], markLabel: "Default",
          rows: [{ icon: "pencil", cells: ["Alpha", "Long writing", "Slower"], mark: 2 }, { icon: "not-an-icon", cells: ["Beta", "Quick answers", "Less depth"], mark: 9 }, { cells: ["Gamma", "Images <b>and</b> text", "Costs more"] }], caption: "Read across each row." },
        cards: { type: "cards", title: "Sample models as vehicles", cards: [
          { icon: "bike", name: "Alpha", tagline: "Quick little trips", meters: [{ label: "Speed", value: 5 }, { label: "Thinking", value: 1 }, { label: "Bad", value: 9 }], points: ["Copy things", "Rename things"] },
          { icon: "car", name: "Beta", tagline: "Everyday trips", badge: "Start here", meters: [{ label: "Speed", value: 4 }], points: ["Write an email"] },
          { icon: "unknown", name: "Gamma" }, { name: "" }] },
        flow: { type: "flow", title: "Sample steps", steps: [{ label: "Collect", detail: "Gather what you have." }, { label: "Sort" }, { label: "Review", detail: "Check it weekly." }] },
        tree: { type: "tree", title: "Sample parts", root: "Sample idea", branches: [{ label: "Part one", items: ["First point", "Second point"] }, { label: "Part two", items: ["Third point"] }] },
        map: { type: "map", title: "Sample map", xLabel: "Cost", yLabel: "Capability", points: [{ label: "Alpha", x: 80, y: 90 }, { label: "Beta", x: 20, y: 45 }, { label: "Gamma", x: 55, y: 140 }] }
      };
      let figure = figures[asked] || figures.table;
      if (state.badFigure) figure = { type: "table", title: "Broken", columns: ["Only one"], rows: [] };
      else if (state.badFigures > 0 && prompt.includes("Make one small figure")) { state.badFigures--; figure = { type: asked, title: "Empty" }; }
      // Import asks twice: once for the entry's text, once for its figures.
      const out = prompt.includes("List each separate table")
        ? { figures: [{ type: "table", about: "the comparison" }, { type: "cards", about: "the vehicles" }, { type: "cards", about: "The vehicles" }, { type: "flow", about: "the steps" }, { type: "tree", about: "the parts" }] }
        : prompt.includes("figure of this part of it")
          ? figure
          : prompt.includes("pasted the text below from another chat")
          ? { title: "Sample models compared", subjects: ["AI", "Models, tools"], simple: "Three sample models suit different jobs.", full: "Alpha\n- Best for: long writing\nBeta\n- Best for: quick answers" }
            : figure;
      return new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text: JSON.stringify(out) }] }, finishReason: "STOP" }] }), { status: 200, headers: { "Content-Type": "application/json" } });
    }
    if (prompt.includes('{ "questions": [ ... ] }')) {
      const count = Number((prompt.match(/Write exactly (\d+) question/) || [])[1] || 1);
      let types = ((prompt.match(/Write only these types: ([^.]+)\./) || [])[1] || "single").split(",").map(s => s.trim());
      // Scenarios are asked for as singles with a situation (relay v8): add them back for the mix.
      if (/Every question is a single question that starts from a situation/.test(prompt)) types = ["scenario"];
      else if (/single questions scenarios/.test(prompt)) types = types.concat("scenario");
      const diffLine = (prompt.match(/Difficulty: ([^\n]+)/) || [])[1] || "medium";
      const lectures = lecturesFrom(prompt);
      const questions = [];
      for (let i = 0; i < count; i++) {
        const diff = /mix/.test(diffLine) ? ["easy", "medium", "hard"][i % 3] : diffLine.replace(/\.$/, "").trim();
        const q = makeQuestion(types[i % types.length], lectures[i % lectures.length], i, diff);
        // Live Gemini (relay v8): offered "steps", a scenario's answers went there, no options.
        if (state.stepsBug && q.situation && itemProps.steps) { q.steps = (q.options || []).map(o => (typeof o === "string" ? o : o.text)); delete q.options; delete q.correctIndex; }
        // Constrained output: fields the schema doesn't offer never come back.
        if (Object.keys(itemProps).length) Object.keys(q).forEach(k => { if (!(k in itemProps)) delete q[k]; });
        questions.push(q);
      }
      out = { questions };
    } else {
      out = { answer: "Because the lecture explains it this way: the right option follows from the definition, and the one you chose describes a different control." };
    }
    // Like a thinking model: a thought part first, then the answer.
    return new Response(JSON.stringify({ candidates: [{ finishReason: "STOP", content: { parts: [{ text: "Planning the questions…", thought: true }, { text: JSON.stringify(out) }] } }] }), { status: 200, headers: { "Content-Type": "application/json" } });
  }

  return { state, handle };
}
