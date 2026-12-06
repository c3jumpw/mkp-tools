/**
 * Reads the parts of a vCard (3.0 or 4.0, as iCloud sends them) that PingPath
 * uses: name, numbers with their labels, first email, nickname.
 */
import type { PhoneEntry } from "@/lib/types";
import { cleanLabel } from "@/lib/contactImport";

export type CardData = {
  name: string;
  phones: PhoneEntry[];
  email?: string;
  nickname?: string;
};

export type ParsedCard = CardData & { uid?: string; isGroup: boolean };

type Prop = { group: string; name: string; params: Record<string, string[]>; value: string };

/** Lines joined back together (a line starting with a space continues the one before). */
function unfold(text: string): string[] {
  return text.replace(/\r\n/g, "\n").replace(/\r/g, "\n").replace(/\n[ \t]/g, "").split("\n");
}

function unescape(v: string): string {
  return v.replace(/\\([\\;,nN])/g, (_, c: string) => (c === "n" || c === "N" ? "\n" : c));
}

/** Splits on `sep` except where escaped with a backslash. */
function splitEscaped(v: string, sep: string): string[] {
  const out: string[] = [];
  let cur = "";
  for (let i = 0; i < v.length; i++) {
    const ch = v[i];
    if (ch === "\\" && i + 1 < v.length) {
      cur += ch + v[i + 1];
      i++;
    } else if (ch === sep) {
      out.push(cur);
      cur = "";
    } else cur += ch;
  }
  out.push(cur);
  return out;
}

function parseLine(line: string): Prop | null {
  // NAME;PARAM=a,b;PARAM2="x":value  — the first unquoted ":" ends the name part.
  let inQuote = false;
  let colon = -1;
  for (let i = 0; i < line.length; i++) {
    if (line[i] === '"') inQuote = !inQuote;
    else if (line[i] === ":" && !inQuote) {
      colon = i;
      break;
    }
  }
  if (colon < 1) return null;
  const head = line.slice(0, colon);
  const value = line.slice(colon + 1);
  const parts = head.split(";");
  let name = parts[0].trim();
  let group = "";
  const dot = name.indexOf(".");
  if (dot > 0) {
    group = name.slice(0, dot).toLowerCase();
    name = name.slice(dot + 1);
  }
  const params: Record<string, string[]> = {};
  for (const p of parts.slice(1)) {
    const eq = p.indexOf("=");
    // vCard 2.1 style bare types: TEL;CELL:...
    const key = (eq > 0 ? p.slice(0, eq) : "TYPE").trim().toUpperCase();
    const raw = eq > 0 ? p.slice(eq + 1) : p;
    const vals = raw
      .split(",")
      .map((v) => v.replace(/^"|"$/g, "").trim())
      .filter(Boolean);
    params[key] = [...(params[key] ?? []), ...vals];
  }
  return { group, name: name.toUpperCase(), params, value };
}

const TYPE_LABEL: [string[], string][] = [
  [["IPHONE"], "iPhone"],
  [["CELL"], "Mobile"],
  [["MAIN"], "Main"],
  [["HOME", "FAX"], "Home fax"],
  [["WORK", "FAX"], "Work fax"],
  [["FAX"], "Fax"],
  [["PAGER"], "Pager"],
  [["HOME"], "Home"],
  [["WORK"], "Work"],
  [["OTHER"], "Other"],
];

function labelFromTypes(types: string[]): string {
  const t = new Set(types.map((x) => x.toUpperCase()));
  for (const [need, label] of TYPE_LABEL) if (need.every((n) => t.has(n))) return label;
  return "";
}

/** One vCard's text → what PingPath keeps. */
export function parseVCard(text: string): ParsedCard {
  const props = unfold(text)
    .map(parseLine)
    .filter((p): p is Prop => !!p);
  const labels = new Map<string, string>();
  for (const p of props) if (p.name === "X-ABLABEL" && p.group) labels.set(p.group, cleanLabel(unescape(p.value)));

  const first = (name: string) => props.find((p) => p.name === name);
  const uid = first("UID")?.value.trim();
  const kind = (first("X-ADDRESSBOOKSERVER-KIND")?.value ?? first("KIND")?.value ?? "").trim().toLowerCase();

  let name = unescape(first("FN")?.value ?? "").trim();
  if (!name) {
    const n = splitEscaped(first("N")?.value ?? "", ";").map((x) => unescape(x).trim());
    // N is Family;Given;Middle;Prefix;Suffix
    name = [n[3], n[1], n[2], n[0], n[4]].filter(Boolean).join(" ");
  }
  if (!name) name = unescape(splitEscaped(first("ORG")?.value ?? "", ";")[0] ?? "").trim();

  const phones: PhoneEntry[] = [];
  for (const p of props) {
    if (p.name !== "TEL") continue;
    const number = unescape(p.value).replace(/^tel:/i, "").trim();
    if (!number) continue;
    const types = (p.params.TYPE ?? []).filter((t) => !["VOICE", "PREF", "INTERNET"].includes(t.toUpperCase()));
    const label = (p.group && labels.get(p.group)) || labelFromTypes(types);
    const preferred = (p.params.TYPE ?? []).some((t) => t.toUpperCase() === "PREF") || p.params.PREF?.length;
    const entry = { label, number };
    if (preferred && phones.length && !phones.some((x) => x.number === number)) phones.unshift(entry);
    else if (!phones.some((x) => x.number === number)) phones.push(entry);
  }

  const email = unescape(first("EMAIL")?.value ?? "").trim() || undefined;
  const nickname = unescape(first("NICKNAME")?.value ?? "").trim() || undefined;

  return { name, phones, email, nickname, uid, isGroup: kind === "group" };
}
