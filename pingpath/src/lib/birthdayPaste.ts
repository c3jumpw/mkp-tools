/**
 * Reads names and birthdays out of whatever someone pastes or drops: a copied
 * web page, a saved web page, or a typed list. Runs in the browser only;
 * nothing here saves or sends anything.
 *
 * Lists come in every shape ("Maria Lopez (1/5)", a name with the date on the
 * next line, a date with several names under it…), so each line is sorted into
 * a name, a date, both, a heading, or page furniture (buttons and menus).
 * Whatever can't be read is handed back in `unread`, never dropped silently.
 */
import { normalizeName } from "@/lib/occasions";

export type PasteRow = {
  name: string;
  month: number;
  day: number;
  year: number | null;
  /** The list said "today" or "tomorrow" instead of a date, so it depends on when it was copied. */
  relative?: boolean;
};
export type UnreadLine = { text: string; month: number | null; why: string };
/** When names and dates sit on separate lines: which comes first. */
export type LineOrder = "name-first" | "date-first";
export type PasteResult = {
  rows: PasteRow[];
  unread: UnreadLine[];
  /** Buttons, menus and headings that were left out. */
  skipped: string[];
  /** Set when names and dates are on separate lines. `sure` is false when it could be read either way. */
  order: { value: LineOrder; sure: boolean; samples: Record<LineOrder, PasteRow | null> } | null;
};

const MON =
  "(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\\b\\.?";
const WEEKDAY = "(?:mon|tues?|wed(?:nes)?|thu(?:rs?)?|fri|sat(?:ur)?|sun)(?:day)?\\b\\.?";
const NTH = "(?:st|nd|rd|th)?";
const DATE = new RegExp(
  [
    // January 5, 1990 · Mon, Jan 5
    `(?:\\b${WEEKDAY},?\\s+)?\\b${MON}\\s+(\\d{1,2})${NTH}(?![\\d/]|:\\d)(?:,?\\s+(\\d{4})\\b)?`,
    // 5 January 1990 · 5th of January
    `(?:\\b${WEEKDAY},?\\s+)?\\b(\\d{1,2})${NTH}(?:\\s+of)?\\s+${MON}(?:,?\\s+(\\d{4})\\b)?`,
    // 1990-01-05
    `\\b(\\d{4})-(\\d{2})-(\\d{2})\\b`,
    // (1/5) · 1/5/1990 · 5.1.1990
    `\\(?(?<![\\d/])(\\d{1,2})[/.](\\d{1,2})(?:[/.](\\d{4}|\\d{2}))?(?![\\d/])\\)?`,
  ].join("|"),
  "giu"
);

const monthOf = (word: string) =>
  ["jan", "feb", "mar", "apr", "may", "jun", "jul", "aug", "sep", "oct", "nov", "dec"].indexOf(
    word.slice(0, 3).toLowerCase()
  ) + 1;

const REAL_DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];
const isReal = (month: number, day: number) => month >= 1 && month <= 12 && day >= 1 && day <= REAL_DAYS[month - 1];

type FoundDate = { month: number; day: number; year: number | null; start: number; end: number };

/** A year of birth, or null when the year is only "this coming January". */
function birthYear(raw: string | undefined, thisYear: number): number | null {
  if (!raw) return null;
  let y = Number(raw);
  if (raw.length === 2) y += y > thisYear % 100 ? 1900 : 2000;
  return y >= 1900 && y < thisYear - 1 ? y : null;
}

function findDates(line: string, dayFirst: boolean, thisYear: number): FoundDate[] {
  const out: FoundDate[] = [];
  for (const m of line.matchAll(DATE)) {
    let month: number, day: number, year: string | undefined;
    if (m[1]) [month, day, year] = [monthOf(m[1]), Number(m[2]), m[3]];
    else if (m[5]) [month, day, year] = [monthOf(m[5]), Number(m[4]), m[6]];
    else if (m[7]) [month, day, year] = [Number(m[8]), Number(m[9]), m[7]];
    else {
      const [a, b] = [Number(m[10]), Number(m[11])];
      const swap = a > 12 ? true : b > 12 ? false : dayFirst;
      [month, day, year] = [swap ? b : a, swap ? a : b, m[12]];
    }
    out.push({ month, day, year: birthYear(year, thisYear), start: m.index!, end: m.index! + m[0].length });
  }
  return out;
}

/** 1/5 is January 5 unless the list has a 25/1 in it and never a 1/25. */
function usesDayFirst(lines: string[]): boolean {
  let dayFirst = false;
  for (const line of lines) {
    for (const m of line.matchAll(DATE)) {
      if (!m[10]) continue;
      if (Number(m[11]) > 12) return false;
      if (Number(m[10]) > 12) dayFirst = true;
    }
  }
  return dayFirst;
}

/** Buttons, menus and small print that come along when a whole page is copied. */
const FURNITURE = new RegExp(
  "^(?:" +
    [
      "facebook",
      "meta(?: ©.*)?",
      "home",
      "friends",
      "watch|video|reels",
      "marketplace",
      "groups",
      "gaming",
      "menu",
      "messenger|chats?|messages?",
      "(?:\\d+ )?notifications?|\\d+ unread.*|unread|number of unread.*",
      "search(?: facebook)?",
      "events?|your events|create (?:new )?event|create|discover|local|classics|hosting|going|invites|interested|past events",
      "birthdays?|recent birthdays?|upcoming birthdays?|(?:all|your) friends'? birthdays?",
      "see (?:all|more|less)|show more|more|back|next|close|cancel|settings|account|profile|your profile",
      "send|post|like|comment|share|edit|gif|sticker|photo|emoji|add friend|poke",
      "write (?:on|a|something|to)\\b.*|say happy birthday.*|wish (?:them|her|him)\\b.*|post on\\b.*|help .* celebrate.*",
      "public|friends only|shared with.*|sponsored|privacy.*|terms.*|advertising|ad choices|cookies|sidebar.*|shortcuts?|skip to.*",
      "(?:full )?name(?:[,;\\t ]+(?:birthday|date|birth ?date|month|day|year))+|birth ?date|date",
      "(?:turns|turned|turning|age)? ?\\d{1,3}(?: years? old)?(?: today)?",
      WEEKDAY,
      "[^\\p{L}\\p{N}]*",
    ].join("|") +
    ")$",
  "iu"
);

const HEADING_MONTH = new RegExp(`^(?:(?:later|earlier) (?:in|this) )?${MON}(?: \\d{4})?(?:(?:'s|’s)? birthdays?)?(?: \\(?\\d+\\)?)?:?$`, "iu");
const HEADING_RELATIVE = /^(today|tomorrow|yesterday)(?:'s|’s)\s+birthdays?:?$/i;
const RELATIVE = /^(today|tomorrow|yesterday)$/i;
const AND_OTHERS = /\band\s+\d+\s+others?\b/i;

/** The name left over once the date is taken out of a line; "" when there isn't one, null when it isn't a name. */
function cleanName(raw: string): string | null {
  const s = raw
    .replace(/\p{Extended_Pictographic}|\u200d|\ufe0f/gu, " ")
    .replace(/['’]s\s+(?:birthday|b-?day|bday)\b/giu, " ")
    .replace(/\b(?:happy\s+)?(?:birthday|b-?day|bday)\b/giu, " ")
    .replace(/\(?\b(?:turns|turning|turned|age|aged)\s+\d{1,3}\b\)?/giu, " ")
    .replace(/\(?\b\d{1,3}\s+years?\s+old\b\)?/giu, " ")
    .replace(/\(\d{1,3}\)/g, " ")
    .replace(new RegExp(`(?:^|[\\s,(])${WEEKDAY}(?=[\\s,)]*$)`, "iu"), " ")
    .replace(/\(\s*\)|\[\s*\]|"/g, " ")
    .replace(/\s+(?:is\s+on|was\s+on|is|on|born(?:\s+on)?)\s*[:,]?\s*$/iu, " ")
    .replace(/^\s*(?:it['’]s|on)\s+/iu, " ")
    .replace(/^[\s\-–—:;|,.!•·*>/]+|[\s\-–—:;|,!•·*>/]+$/gu, "")
    .replace(/\s{2,}/g, " ")
    .trim();
  if (!s) return "";
  if (!/\p{L}/u.test(s) || /\d/.test(s) || s.length > 70 || s.split(" ").length > 7 || /[?!{}<>=@#]|https?:/.test(s)) return null;
  return s;
}

type Token =
  | { t: "name"; name: string; gap: boolean; month: number | null }
  | { t: "date"; date: FoundDate | null; relative: boolean; text: string; gap: boolean; month: number | null };

/** Reads plain text. `order` settles lists that could be read either way. */
export function readBirthdayText(text: string, opts: { today: Date; order?: LineOrder }): PasteResult {
  const thisYear = opts.today.getFullYear();
  const lines = text.replace(/\r\n?/g, "\n").replace(/[\u00a0\u202f]/g, " ").replace(/[\u200b-\u200f\u202a-\u202e\u2066-\u2069\ufeff]/g, "").split("\n");
  const dayFirst = usesDayFirst(lines);

  const rows: PasteRow[] = [];
  const unread: UnreadLine[] = [];
  const skipped: string[] = [];
  /** One list of names and dates per heading. `on` is set under "Today's birthdays". */
  const sections: { tokens: Token[]; on: FoundDate | null }[] = [{ tokens: [], on: null }];
  let month: number | null = null;
  let gap = false;

  const add = (name: string, d: FoundDate, line: string, relative = false) => {
    if (!isReal(d.month, d.day)) unread.push({ text: line, month, why: "That isn't a real date" });
    else rows.push({ name, month: d.month, day: d.day, year: d.year, ...(relative ? { relative: true } : {}) });
  };
  const near = (word: string): FoundDate => {
    const w = word.toLowerCase();
    const d = new Date(opts.today.getFullYear(), opts.today.getMonth(), opts.today.getDate() + (w === "tomorrow" ? 1 : w === "yesterday" ? -1 : 0));
    return { month: d.getMonth() + 1, day: d.getDate(), year: null, start: 0, end: 0 };
  };
  const push = (token: Token) => sections[sections.length - 1].tokens.push(token);

  for (const rawLine of lines) {
    const line = rawLine.replace(/\t+/g, " , ").replace(/ {2,}/g, " ").trim();
    if (!line) {
      gap = true;
      continue;
    }
    const shown = rawLine.replace(/\s+/g, " ").trim().slice(0, 200);
    const wasGap = gap;
    gap = false;

    const rel = line.match(HEADING_RELATIVE);
    if (rel) {
      sections.push({ tokens: [], on: near(rel[1]) });
      skipped.push(shown);
      continue;
    }
    const head = line.match(HEADING_MONTH);
    if (head && !/\s\d{1,2}$/.test(line)) {
      // "January", "January 2027", "Later in January". ("January 5" is a date, read below.)
      month = monthOf(head[1]);
      sections.push({ tokens: [], on: null });
      skipped.push(shown);
      continue;
    }
    if (/^(?:recent|upcoming)\s+birthdays?$/i.test(line)) sections.push({ tokens: [], on: null });

    if (RELATIVE.test(line)) {
      push({ t: "date", date: near(line), relative: true, text: shown, gap: wasGap, month });
      continue;
    }

    let dates = findDates(line, dayFirst, thisYear);
    // The same date written twice on one line is one date.
    if (dates.length > 1 && dates.every((d) => d.month === dates[0].month && d.day === dates[0].day)) {
      const rest = dates.reduceRight((s, d) => s.slice(0, d.start) + " " + s.slice(d.end), line);
      const name = cleanName(rest);
      if (name) add(name, dates[0], shown);
      else if (name === "") push({ t: "date", date: dates[0], relative: false, text: shown, gap: wasGap, month });
      else unread.push({ text: shown, month, why: "Couldn't tell which part is the name" });
      continue;
    }

    if (dates.length > 1) {
      // Several people on one line: "Maria Lopez (1/5), Dan Smith (1/6)", or the date first.
      const before = dates.map((d, i) => cleanName(line.slice(i ? dates[i - 1].end : 0, d.start)));
      const after = dates.map((d, i) => cleanName(line.slice(d.end, dates[i + 1]?.start ?? line.length)));
      const names = before.every(Boolean) ? before : before[0] === "" && after.every(Boolean) ? after : null;
      if (names) names.forEach((n, i) => add(n!, dates[i], shown));
      else unread.push({ text: shown, month, why: "More than one date on this line" });
      continue;
    }

    if (!dates.length && month) {
      // Under a month heading a lone number is the day: "5", "5 Maria Lopez", "Maria Lopez 5".
      const m = line.match(/^(\d{1,2})(?:st|nd|rd|th)?(?:[\s.:,\-–—]+(\D+))?$/iu) || line.match(/^(\D+?)[\s:,\-–—(]+(\d{1,2})(?:st|nd|rd|th)?\)?$/iu);
      if (m && !FURNITURE.test(line.replace(/^\d+$/, "x"))) {
        const first = /^\d/.test(line);
        const day = Number(first ? m[1] : m[2]);
        const other = (first ? m[2] : m[1]) || "";
        if (day >= 1 && day <= 31 && !/^(?:turns|turned|turning|age|others?|years?|friends?)\b/i.test(other.trim())) {
          dates = [{ month, day, year: null, start: 0, end: 0 }];
          const name = cleanName(other);
          if (name) add(name, dates[0], shown);
          else if (name === "") push({ t: "date", date: dates[0], relative: false, text: shown, gap: wasGap, month });
          else unread.push({ text: shown, month, why: "Couldn't tell which part is the name" });
          continue;
        }
      }
    }

    if (dates.length === 1) {
      const d = dates[0];
      const head = line.slice(0, d.start);
      const tail = line.slice(d.end);
      const name = cleanName(`${head} ${tail}`);
      const startsWithDate = cleanName(head) === "";
      if (name === "") {
        push({ t: "date", date: d, relative: false, text: shown, gap: wasGap, month });
      } else if (startsWithDate && /,|\sand\s|&/.test(tail.replace(/^[\s,:\-–—]+/, ""))) {
        // "January 5: Maria Lopez, Dan Smith and Ana Reyes"
        const parts = tail.split(/\s*[,;]\s*|\s+(?:and|&)\s+/).map(cleanName);
        for (const p of parts) {
          if (p) add(p, d, shown);
          else if (p === null) unread.push({ text: shown, month, why: "Couldn't tell which part is the name" });
        }
      } else if (name) add(name, d, shown);
      else unread.push({ text: shown, month, why: "Couldn't tell which part is the name" });
      continue;
    }

    if (FURNITURE.test(line)) {
      skipped.push(shown);
      continue;
    }
    if (AND_OTHERS.test(line)) {
      unread.push({ text: shown, month, why: "Names with no day" });
      continue;
    }
    const name = cleanName(line);
    if (name) push({ t: "name", name, gap: wasGap, month });
    else if (name === "") skipped.push(shown);
    else unread.push({ text: shown, month, why: "No date on this line" });
  }

  // Names and dates on separate lines: work out which comes first, once for the whole list.
  let nameFirst = 0;
  let dateFirst = 0;
  let pairs = 0;
  for (const { tokens } of sections) {
    tokens.forEach((token, i) => {
      if (token.t !== "date") return;
      const prev = tokens[i - 1]?.t === "name";
      const next = tokens[i + 1]?.t === "name";
      if (prev || next) pairs++;
      if (prev && !next) nameFirst += 2;
      else if (next && !prev) dateFirst += 2;
      else if (prev && next) {
        const blankAfter = tokens[i + 1].gap;
        if (token.gap && !blankAfter) dateFirst += 2;
        if (!token.gap && blankAfter) nameFirst += 2;
        if (tokens[i + 2]?.t === "name") dateFirst += 1;
      }
    });
  }
  const guess: LineOrder = dateFirst > nameFirst ? "date-first" : "name-first";
  const chosen = opts.order ?? guess;

  function pair(order: LineOrder) {
    const got: PasteRow[] = [];
    const left: UnreadLine[] = [];
    for (const { tokens, on } of sections) {
      const hasDates = tokens.some((t) => t.t === "date");
      const used = new Set<number>();
      const give = (i: number, d: FoundDate, relative: boolean) => {
        const n = tokens[i] as Extract<Token, { t: "name" }>;
        used.add(i);
        if (!isReal(d.month, d.day)) left.push({ text: `${n.name}, ${d.month}/${d.day}`, month: n.month, why: "That isn't a real date" });
        else got.push({ name: n.name, month: d.month, day: d.day, year: d.year, ...(relative ? { relative: true } : {}) });
      };
      if (!hasDates && on) tokens.forEach((t, i) => t.t === "name" && give(i, on, true));
      else if (order === "name-first") {
        tokens.forEach((t, i) => {
          if (t.t !== "date" || !t.date) return;
          if (tokens[i - 1]?.t === "name" && !used.has(i - 1)) {
            give(i - 1, t.date, t.relative);
            used.add(i);
          }
        });
      } else {
        let current: { date: FoundDate; relative: boolean; at: number } | null = null;
        tokens.forEach((t, i) => {
          if (t.t === "date") current = t.date ? { date: t.date, relative: t.relative, at: i } : null;
          else if (current) {
            give(i, current.date, current.relative);
            used.add(current.at);
          }
        });
      }
      tokens.forEach((t, i) => {
        if (used.has(i)) return;
        if (t.t === "name") left.push({ text: t.name, month: t.month, why: "No date next to this name" });
        else left.push({ text: t.text, month: t.month, why: "A date with no name next to it" });
      });
    }
    return { got, left };
  }

  const result = pair(chosen);
  return {
    rows: uniqueRows([...rows, ...result.got]),
    unread: [...unread, ...result.left],
    skipped,
    order: pairs
      ? {
          value: chosen,
          sure: opts.order !== undefined || Math.abs(nameFirst - dateFirst) >= 2,
          samples: { "name-first": pair("name-first").got[0] ?? null, "date-first": pair("date-first").got[0] ?? null },
        }
      : null,
  };
}

function uniqueRows(rows: PasteRow[]): PasteRow[] {
  const seen = new Map<string, PasteRow>();
  for (const r of rows) {
    const key = `${normalizeName(r.name) || r.name}|${r.month}|${r.day}`;
    const had = seen.get(key);
    if (!had) seen.set(key, { ...r });
    else {
      if (had.year == null) had.year = r.year;
      if (!r.relative) delete had.relative;
    }
  }
  return [...seen.values()];
}

/** Puts several readings together (a paste, then another, then a saved page). */
export function mergeResults(parts: PasteResult[]): PasteResult {
  const rows = uniqueRows(parts.flatMap((p) => p.rows));
  const known = new Set(rows.map((r) => normalizeName(r.name)));
  const seen = new Set<string>();
  const unread = parts
    .flatMap((p) => p.unread)
    .filter((u) => {
      const key = `${normalizeName(u.text) || u.text}|${u.month}`;
      // A bare name whose date turned up in another part isn't a problem any more.
      if (seen.has(key) || (u.why === "No date next to this name" && known.has(normalizeName(u.text)))) return false;
      seen.add(key);
      return true;
    });
  return {
    rows,
    unread,
    skipped: [...new Set(parts.flatMap((p) => p.skipped))],
    order: parts.map((p) => p.order).find((o) => o && !o.sure) ?? parts.map((p) => p.order).find(Boolean) ?? null,
  };
}

// ---------------------------------------------------------------------------
// Saved pages and rich pastes
// ---------------------------------------------------------------------------

/** People written as data inside a saved page: {"name":"Maria Lopez","birthdate":{"day":5,"month":1,"year":1990}}. */
export function readBirthdayData(source: string, thisYear: number): PasteRow[] {
  const rows: PasteRow[] = [];
  for (const m of source.matchAll(/"birthdate"\s*:\s*\{/g)) {
    // Step out to the { } this belongs to, then read that object.
    let depth = 0;
    let start = m.index!;
    for (const stop = Math.max(0, start - 20_000); start >= stop; start--) {
      if (source[start] === "}") depth++;
      else if (source[start] === "{" && depth-- === 0) break;
    }
    if (source[start] !== "{") continue;
    let end = start;
    depth = 0;
    for (const stop = Math.min(source.length, start + 40_000); end < stop; end++) {
      if (source[end] === "{") depth++;
      else if (source[end] === "}" && --depth === 0) break;
    }
    try {
      const o = JSON.parse(source.slice(start, end + 1)) as { name?: unknown; birthdate?: { day?: unknown; month?: unknown; year?: unknown } };
      const [month, day] = [Number(o.birthdate?.month), Number(o.birthdate?.day)];
      if (typeof o.name !== "string" || !o.name.trim() || !isReal(month, day)) continue;
      const year = o.birthdate?.year ? birthYear(String(o.birthdate.year), thisYear) : null;
      rows.push({ name: o.name.trim().slice(0, 70), month, day, year });
    } catch {
      // Not the shape we know; the page's visible text is still read.
    }
  }
  return uniqueRows(rows);
}

const BLOCK = /^(?:address|article|aside|blockquote|br|dd|div|dl|dt|fieldset|figcaption|figure|footer|form|h[1-6]|header|hr|li|main|nav|ol|p|section|table|tbody|tr|ul)$/;
const LABELS = ["aria-label", "title", "alt", "data-tooltip-content"];

/** A page's text, one line per block, plus the labels on pictures and links that carry a date. */
export function htmlToText(html: string): string {
  const doc = new DOMParser().parseFromString(html, "text/html");
  doc.querySelectorAll("script, style, noscript, template").forEach((el) => el.remove());
  const parts: string[] = [];
  const labels: string[] = [];
  const walk = (node: Node) => {
    if (node.nodeType === Node.TEXT_NODE) {
      parts.push((node.textContent || "").replace(/\s+/g, " "));
      return;
    }
    if (node.nodeType !== Node.ELEMENT_NODE) return;
    const el = node as Element;
    for (const attr of LABELS) {
      const v = el.getAttribute(attr)?.replace(/\s+/g, " ").trim();
      if (v && v.length < 160 && v.search(DATE) >= 0) labels.push(v);
    }
    const tag = el.tagName.toLowerCase();
    if (tag === "td" || tag === "th") parts.push("\t");
    const block = BLOCK.test(tag);
    if (block) parts.push("\n");
    el.childNodes.forEach(walk);
    if (block) parts.push("\n");
  };
  walk(doc.body);
  const text = parts
    .join("")
    .split("\n")
    .map((l) => l.replace(/ +/g, " ").trim())
    .filter(Boolean)
    .join("\n");
  // Labels go under a month-free heading of their own, so they can't pair up with the text around them.
  return labels.length ? `${text}\nUpcoming birthdays\n${[...new Set(labels)].join("\n")}` : text;
}

/** Chrome's "Webpage, Single File" (.mht) wraps the page in mail encoding. */
function unwrapSingleFile(source: string): string {
  if (!/^(?:From|MIME-Version|Snapshot-Content-Location):/im.test(source.slice(0, 600)) || !/quoted-printable/i.test(source)) return source;
  const joined = source.replace(/=\r?\n/g, "");
  return joined.replace(/(?:=[0-9A-F]{2})+/g, (run) => {
    const bytes = Uint8Array.from(run.slice(1).split("="), (h) => parseInt(h, 16));
    return new TextDecoder().decode(bytes);
  });
}

export const looksLikeHtml = (s: string) => /<(?:!doctype|html|body|div|table|span|ul|p)\b/i.test(s.slice(0, 5000));

/** Reads a saved page or the rich half of a paste. */
export function readBirthdayPage(source: string, opts: { today: Date; order?: LineOrder }): PasteResult {
  const page = unwrapSingleFile(source);
  const data = readBirthdayData(page, opts.today.getFullYear());
  const visible = readBirthdayText(looksLikeHtml(page) ? htmlToText(page) : page, opts);
  // The page's own data wins over what its text looks like.
  const known = new Set(data.map((r) => normalizeName(r.name)));
  visible.rows = visible.rows.filter((r) => !known.has(normalizeName(r.name)));
  return mergeResults([{ rows: data, unread: [], skipped: [], order: null }, visible]);
}
