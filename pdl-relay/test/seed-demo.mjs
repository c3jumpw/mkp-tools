/**
 * seed-demo.mjs — fills the mock relay with a believable few weeks of Study Buddy use on the
 * invented sample course, for the app's tests and the guide's screenshots.
 *
 * WHAT IT MAKES (deterministic: same data every run for the same "now")
 *   - A question bank of 31 hand-written questions (all seven types) on the sample lectures.
 *   - 8 practice quizzes and 2 exam simulations over the last three weeks, scores rising
 *     from the high 50s to 80%, with threats (domain 2), ordering and multiple select
 *     weakest, a few "sure, but wrong" answers, and answers on each of the last three days
 *     (so there's a streak and some reviews due).
 *   - An exam date about five weeks out.
 *
 * VERSION HISTORY
 *   v1  2026-12-07  First version.
 */

import { normalize, stemHash, GEMINI_MODEL } from "../study.js";

const DAY = 86400000;

/** Small deterministic random numbers. */
function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6D2B79F5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** A response that grades as right (or as a plausible wrong one) for a question. */
function responseFor(q, right, rand) {
  const b = q.body;
  switch (q.type) {
    case "single": case "scenario": {
      if (right) return b.correct;
      const wrong = b.options.map(o => o.id).filter(id => id !== b.correct);
      return wrong[Math.floor(rand() * wrong.length)];
    }
    case "multi": return right ? b.correct.slice() : [b.correct[0], b.options.map(o => o.id).find(id => !b.correct.includes(id))];
    case "truefalse": return right ? b.correct : !b.correct;
    case "fill": return right ? b.accepted[0] : "firewall";
    case "matching": {
      const r = Object.assign({}, b.correct);
      if (!right) { const ks = Object.keys(r); [r[ks[0]], r[ks[1]]] = [r[ks[1]], r[ks[0]]]; }
      return r;
    }
    case "ordering": {
      const r = b.correct.slice();
      if (!right) [r[1], r[2]] = [r[2], r[1]];
      return r;
    }
  }
  return null;
}

/** Option and item ids, as the relay stores them. */
const IDS = ["a", "b", "c", "d", "e", "f"];
const single = (stem, options, correct, extra) => Object.assign({ stem, options: options.map((t, i) => ({ id: IDS[i], text: t })), correct: IDS[correct] }, extra || {});
const multi = (stem, options, correct) => ({ stem, options: options.map((t, i) => ({ id: IDS[i], text: t })), correct: correct.map(i => IDS[i]), selectCount: correct.length });
const match = (stem, pairs) => { const c = {}; pairs.forEach((p, i) => { c[`i${i + 1}`] = `m${i + 1}`; }); return { stem, items: pairs.map((p, i) => ({ id: `i${i + 1}`, text: p[0] })), matches: pairs.map((p, i) => ({ id: `m${i + 1}`, text: p[1] })), correct: c }; };
const order = (stem, steps) => { const list = steps.map((t, i) => ({ id: `s${i + 1}`, text: t })); return { stem, steps: list, correct: list.map(x => x.id) }; };

/**
 * Hand-written questions on the sample course, so screenshots read like real use. Each quote
 * is copied from its lecture (checked below, the same rule the relay applies to AI questions).
 * [lecture, type, difficulty, body, explanation, quote]
 */
const QUESTIONS = [
  [2, "single", "easy", single("Which type of control is a bollard?", ["Physical", "Technical", "Managerial", "Operational"], 0), "Bollards protect the building itself, so they're physical controls. Technical controls are enforced by systems; managerial and operational controls are policies and people.", "Physical controls protect the building itself, for example bollards, locks and an access control vestibule"],
  [2, "multi", "medium", multi("Which two of these are technical controls? Choose two.", ["Firewalls", "Encryption", "Security guards", "Awareness training", "A risk policy"], [0, 1]), "Technical controls are enforced by systems: firewalls and encryption. Guards and training are operational (people); a risk policy is managerial.", "Technical controls are enforced by systems, such as firewalls, encryption and access lists"],
  [2, "matching", "medium", match("Match each control to its family.", [["Access list", "Technical"], ["Risk decision", "Managerial"], ["Security guard", "Operational"], ["Door lock", "Physical"]]), "Systems enforce technical controls, policies and risk decisions are managerial, people carry out operational controls, and physical controls protect the building.", "Managerial controls are the policies and risk decisions that guide everything else"],
  [2, "truefalse", "easy", { stem: "Security awareness training is an operational control.", correct: true }, "Operational controls are carried out by people, and awareness training is one of the lecture's examples.", "Operational controls are carried out by people, like guards and awareness training"],
  [3, "single", "easy", single("Which part of the CIA triad does hashing usually check?", ["Integrity", "Confidentiality", "Availability", "Non-repudiation"], 0), "Integrity means data hasn't been changed without permission, and comparing hashes is how you check that.", "Integrity means the data has not been changed without permission, and hashing is the usual way to check it"],
  [3, "fill", "medium", { stem: "Proof of who did something, usually with a digital signature, is called ____.", accepted: ["non-repudiation", "nonrepudiation"] }, "Non-repudiation means someone can't deny an action, because a digital signature proves it was them.", "Non-repudiation adds proof of who did something, usually with digital signatures"],
  [3, "scenario", "medium", single("Which part of the CIA triad is affected?", ["Availability", "Confidentiality", "Integrity", "Non-repudiation"], 0, { scenario: "An online shop's checkout keeps going down during sales, so customers can't pay. No data has been stolen or changed." }), "Nothing was read or altered, but the system isn't there when people need it: that's availability, which redundancy and backups protect.", "Availability means the system is there when people need it, which is why we build redundancy and backups"],
  [4, "single", "easy", single("Why are passwords stored as hashes?", ["A hash can't be reversed to get the password back", "Hashes are smaller than passwords", "Hashing encrypts the password with a key", "Hashes make sign-in faster"], 0), "A hash is one-way, so a stolen list of hashes doesn't reveal the passwords. Hashing uses no key, and speed or size isn't the reason.", "You cannot reverse a hash to get the original input back, which is why passwords are stored as hashes"],
  [4, "multi", "medium", multi("Which two statements about salting are true? Choose two.", ["A random value is added to each password before hashing", "Two users with the same password get different hashes", "A salt lets you reverse the hash", "One secret salt is shared by every user", "Salting makes hashes shorter"], [0, 1]), "Each password gets its own random salt, so identical passwords hash differently. Salts don't make hashes reversible or shorter, and they aren't one shared secret.", "A salt is a random value added to each password before hashing"],
  [4, "fill", "easy", { stem: "Lists of precomputed hashes used to crack common passwords are called ____ tables.", accepted: ["rainbow"] }, "Rainbow tables hold precomputed hashes of common passwords. Salting defeats them, because every salt would need its own table.", "Attackers use rainbow tables of precomputed hashes to crack common passwords quickly"],
  [4, "truefalse", "easy", { stem: "The same input always produces the same hash digest.", correct: true }, "Hash functions are deterministic: the same input always gives the same fixed-length digest, which is what makes comparisons work.", "the same input always gives the same digest"],
  [5, "scenario", "hard", single("How does the browser get the session key to the server safely?", ["It encrypts it with the server's public key", "It encrypts it with the server's private key", "It sends a hash of it", "It encrypts it with its own private key"], 0, { scenario: "A browser is opening a TLS session with a bank's website. It has just created a symmetric session key." }), "The client encrypts the session key with the server's public key; only the server's private key can decrypt it. The client never has the server's private key, and a hash can't be turned back into a key.", "the client creates a symmetric session key, encrypts it with the server's public key and sends it across"],
  [5, "single", "medium", single("What is the hard part of symmetric encryption?", ["Getting the shared key to the other side safely", "It's too slow for large amounts of data", "It needs a key pair", "It can't be used with TLS"], 0), "Symmetric encryption is fast, but both sides need the same key, and getting it there safely is the problem asymmetric encryption solves.", "The hard part of symmetric encryption is getting the key to the other side safely"],
  [5, "truefalse", "easy", { stem: "In asymmetric encryption, the private key is shared with anyone who needs it.", correct: false }, "The public key is shared; the private key never leaves its owner.", "a private key that never leaves its owner"],
  [5, "ordering", "hard", order("Put these steps of a TLS key exchange in order.", ["The client creates a symmetric session key", "The client encrypts it with the server's public key", "The server decrypts it with its private key", "Both sides switch to the symmetric key"]), "The client makes the session key, protects it with the server's public key, the server opens it with its private key, then both use the fast symmetric key.", "Only the server's private key can decrypt it, and from then on both sides use the fast symmetric key"],
  [5, "matching", "medium", match("Match each key to its description.", [["Symmetric key", "One shared key encrypts and decrypts"], ["Public key", "Anyone can have it"], ["Private key", "Never leaves its owner"], ["Session key", "Made by the client during a TLS handshake"]]), "A symmetric key is shared by both sides; a key pair has a public key for anyone and a private key for its owner; TLS uses a client-made session key.", "a public key that anyone can have and a private key that never leaves its owner"],
  [6, "matching", "easy", match("Match each attack to how it reaches people.", [["Phishing", "Email"], ["Smishing", "Text message"], ["Vishing", "Phone call"], ["Spear phishing", "A message aimed at one person or team"]]), "Phishing arrives by email, smishing by text, vishing by phone; spear phishing targets one person or team with believable details.", "Smishing uses text messages and vishing uses phone calls"],
  [6, "single", "medium", single("Why does social engineering work?", ["It exploits trust, urgency and authority", "It breaks weak encryption", "It uses unpatched software", "It guesses passwords quickly"], 0), "Social engineering targets people, not technology: it leans on trust, urgency and authority rather than a technical flaw.", "Social engineering works because it exploits trust, urgency and authority rather than a technical flaw"],
  [6, "multi", "medium", multi("Which two defences against phishing does the lecture recommend? Choose two.", ["Regular awareness training", "A simple way to report suspicious messages", "Longer passwords", "Full-disk encryption", "More firewall rules"], [0, 1]), "Phishing targets people, so training them and making reporting easy works best. Passwords, disk encryption and firewall rules don't stop someone clicking a link.", "The best defense is regular awareness training plus a simple way to report suspicious messages"],
  [7, "scenario", "medium", single("Which indicator is this?", ["Impossible travel", "Password spraying", "Missing logs", "A resource spike"], 0, { scenario: "The SIEM shows an account signing in from Chicago, then from Singapore twenty minutes later." }), "Two sign-ins too far apart for the time between them is impossible travel. Spraying shows as lockouts across many users; missing logs and spikes are different signs.", "Impossible travel is when the same account signs in from two places that are too far apart"],
  [7, "single", "medium", single("Account lockouts across many users at once can point to which attack?", ["Password spraying", "Phishing", "A rainbow table attack", "Smishing"], 0), "Password spraying tries a few common passwords against many accounts, so lockouts appear across many users at once.", "Account lockouts across many users at once can point to a password spraying attack"],
  [7, "truefalse", "medium", { stem: "A gap in the logs can itself be an indicator of malicious activity.", correct: true }, "Attackers often delete logs to cover their tracks, so missing logs are a warning sign in themselves.", "Missing logs or a gap in the logs is itself an indicator"],
  [7, "fill", "hard", { stem: "A sudden jump in outbound traffic is an example of a resource ____.", accepted: ["spike", "spikes"] }, "Resource spikes, like a jump in outbound traffic, can mean data is leaving the network.", "Resource spikes, such as a sudden jump in outbound traffic, can mean data is being sent out"],
  [9, "ordering", "medium", order("Put the incident response steps in order.", ["Preparation", "Detection and analysis", "Containment", "Eradication", "Recovery", "Lessons learned"]), "Prepare first, then detect and analyse, contain the damage, remove the cause, recover systems, and finish with lessons learned.", "The incident response process starts with preparation"],
  [9, "scenario", "medium", single("Which step comes next?", ["Containment", "Eradication", "Recovery", "Lessons learned"], 0, { scenario: "An analyst confirms ransomware on one laptop. The team wants to stop it spreading before they clean it up." }), "Stopping the spread is containment, such as isolating the laptop. Eradication (cleaning) and recovery come after.", "Containment limits the damage, for example by isolating an infected host from the network"],
  [9, "single", "easy", single("Which step reviews what happened and improves the plan?", ["Lessons learned", "Preparation", "Recovery", "Detection and analysis"], 0), "Lessons learned is the last step: the team reviews the incident and improves the plan.", "The last step is lessons learned, where the team reviews what happened and improves the plan"],
  [9, "fill", "medium", { stem: "Removing the cause of an incident is called ____.", accepted: ["eradication"] }, "Eradication removes the cause; containment only limits the damage, and recovery brings systems back.", "Eradication removes the cause"],
  [10, "single", "medium", single("What does single loss expectancy (SLE) equal?", ["Asset value × exposure factor", "Asset value × annualized rate of occurrence", "Exposure factor × annualized rate of occurrence", "Asset value + exposure factor"], 0), "SLE is the cost of one occurrence: asset value times the share of it lost (the exposure factor). The ARO comes in only for the annual figure.", "it equals the asset value multiplied by the exposure factor"],
  [10, "scenario", "hard", single("What is the annualized loss expectancy (ALE)?", ["$500", "$5,000", "$1,000", "$50,000"], 0, { scenario: "A server is worth $10,000. A flood would destroy half of it, and a flood is expected once every ten years." }), "SLE = $10,000 × 0.5 = $5,000. ARO = 1 in 10 years = 0.1. ALE = $5,000 × 0.1 = $500.", "If that flood is expected once every ten years, the annualized loss expectancy is five hundred dollars"],
  [10, "truefalse", "easy", { stem: "ALE equals SLE multiplied by ARO.", correct: true }, "The annualized loss expectancy is the single loss expectancy times the annualized rate of occurrence.", "Annualized loss expectancy equals the single loss expectancy multiplied by the annualized rate of occurrence"],
  [10, "fill", "medium", { stem: "How many times a year you expect a risk event to happen is the annualized rate of ____.", accepted: ["occurrence"] }, "That's the ARO, the annualized rate of occurrence.", "The annualized rate of occurrence is how many times a year you expect the event to happen"]
];

/**
 * Seeds the demo data.
 * @param {{call: Function, supa: object}} relay From harness.createRelay.
 * @param {object} sample The sample course package.
 * @param {number} nowMs "Now" for the demo, in ms.
 */
export async function seedDemo(relay, sample, nowMs) {
  const course = sample.id;
  const lecs = new Map(sample.sections.flatMap(s => s.lectures.map(l => [l.number, Object.assign({ section: s.number }, l)])));
  let created = nowMs - 22 * DAY;
  for (const [n, type, difficulty, body, explanation, quote] of QUESTIONS) {
    const l = lecs.get(n);
    if (!normalize(l.transcript).includes(normalize(quote))) throw new Error(`demo quote not in lecture ${n}: ${quote}`);
    relay.supa.db.pdl_study_questions.push({
      id: crypto.randomUUID(), course_id: course, section: l.section, lecture: n, objective: l.objective, domain: l.domain,
      type, difficulty, body, explanation, source_quote: quote, stem_hash: await stemHash(type, body),
      status: "active", origin: "starter", parent_id: null, model: GEMINI_MODEL, created_at: new Date(created += 60000).toISOString()
    });
  }
  await relay.call(`/study/courses/${course}`, { method: "PATCH", body: { exam_date: new Date(nowMs + 39 * DAY).toISOString().slice(0, 10), target_pct: 85 } });

  const db = relay.supa.db;
  const qs = db.pdl_study_questions.slice();
  const rand = rng(20261207);
  // [days ago, mode, size, score]
  const plan = [[19, "practice", 10, 0.6], [17, "practice", 10, 0.6], [15, "practice", 10, 0.6], [13, "exam", 20, 0.65], [11, "practice", 10, 0.7],
    [8, "practice", 10, 0.7], [6, "exam", 20, 0.7], [2, "practice", 10, 0.7], [1, "practice", 10, 0.8], [0.2, "practice", 10, 0.8]];
  let cursor = 0;
  plan.forEach(([ago, mode, size, score], k) => {
    const start = nowMs - ago * DAY - 3 * 3600000;
    const picked = [];
    for (let i = 0; i < size; i++) picked.push(qs[(cursor + i * 3) % qs.length]);
    cursor += 7;
    const quizId = crypto.randomUUID();
    const attemptId = crypto.randomUUID();
    // Harder subjects and formats get the misses first.
    const hardness = q => (q.domain === "2" ? 2 : 0) + (q.type === "ordering" || q.type === "multi" ? 2 : 0) + (q.type === "matching" ? 1 : 0) + rand();
    const ranked = picked.slice().sort((a, b) => hardness(b) - hardness(a));
    const misses = new Set(ranked.slice(0, Math.round(size * (1 - score))).map(q => q.id));
    db.pdl_study_quizzes.push({ id: quizId, course_id: course, title: mode === "exam" ? `Exam simulation · ${size} questions` : k === plan.length - 1 ? "Quick 10" : `10 questions · ${["All subjects", "Domain 1", "Domain 2", "Domain 3"][k % 4]}`,
      origin: mode === "exam" ? "exam" : "builder", config: { mode, count: size, shuffleQ: true, shuffleO: true, timer: mode === "exam" ? "minutes" : "off", minutes: size },
      question_ids: picked.map(q => q.id), seed: 1000 + k, created_at: new Date(start).toISOString() });
    let t = start;
    let correct = 0;
    picked.forEach((q, i) => {
      const right = !misses.has(q.id);
      if (right) correct++;
      const secs = 20 + Math.round(rand() * 50) + (q.type === "ordering" || q.type === "matching" ? 40 : 0);
      t += secs * 1000;
      db.pdl_study_answers.push({ id: crypto.randomUUID(), attempt_id: attemptId, question_id: q.id, position: i, shown_order: null,
        response: responseFor(q, right, rand), is_correct: right, partial: right ? 1 : 0, time_sec: secs, flagged: mode === "exam" && i % 9 === 4,
        confidence: !right && i % 3 === 0 ? "sure" : right ? (rand() < 0.7 ? "sure" : "unsure") : (rand() < 0.5 ? "unsure" : "guess"),
        answered_at: new Date(t).toISOString() });
    });
    db.pdl_study_attempts.push({ id: attemptId, quiz_id: quizId, course_id: course, mode, started_at: new Date(start).toISOString(), finished_at: new Date(t + 5000).toISOString(),
      duration_sec: Math.round((t - start) / 1000), correct, total: size, score_pct: Math.round(10000 * correct / size) / 100, breakdown: null });
  });
}
