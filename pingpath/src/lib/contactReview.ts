/**
 * Review flags: what about a contact still needs sorting out. Worked out
 * from the contacts themselves each time, so a fix anywhere clears the flag.
 */
import type { Contact } from "@/lib/types";
import { looksOdd, phoneKey } from "@/lib/contactImport";

export type ReviewFlag =
  "new" | "missing" | "name" | "firstname" | "labels" | "number" | "nonumber" | "shared" | "samename";

/** The lists on the Review screen. */
export type ReviewQueue = "new" | "details" | "duplicates" | "missing" | "firstname";

/** In order; all but the last count towards the Review badge. */
export const QUEUES: { id: ReviewQueue; title: string; blurb: string; flags: ReviewFlag[]; quiet?: boolean }[] = [
  { id: "new", title: "New", blurb: "New from an import or from your iPhone, and not looked at yet.", flags: ["new"] },
  {
    id: "details",
    title: "Needs details",
    blurb: "Numbers without labels, odd numbers, no number, or a name with a lost character.",
    flags: ["name", "labels", "number", "nonumber"],
  },
  {
    id: "duplicates",
    title: "Possible duplicates",
    blurb: "Shares a number with someone else, or has the same name.",
    flags: ["shared", "samename"],
  },
  {
    id: "missing",
    title: "Not in latest list",
    blurb: "In PingPath but not in the last file you imported, or deleted from your iPhone.",
    flags: ["missing"],
  },
  {
    id: "firstname",
    title: "First name only",
    blurb: "Add a last name when you know it, or mark them as fine. No rush.",
    flags: ["firstname"],
    quiet: true,
  },
];

export const FLAG_TEXT: Record<ReviewFlag, string> = {
  new: "New from an import or your iPhone",
  missing: "Not in your last import, or deleted from your iPhone",
  name: "The name has a ? where a character (often an emoji) was lost",
  firstname: "Only a first name",
  labels: "More than one number, not all labelled",
  number: "A number that doesn't look like a phone number",
  nonumber: "No phone number",
  shared: "Shares a number with someone else",
  samename: "Same name as someone else",
};

/** Lowercased, single-spaced name. */
export const nameKey = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();

export type ReviewIndex = {
  byNumber: Map<string, string[]>;
  byName: Map<string, string[]>;
};

export function buildIndex(contacts: Pick<Contact, "id" | "full_name" | "phones">[]): ReviewIndex {
  const byNumber = new Map<string, string[]>();
  const byName = new Map<string, string[]>();
  for (const c of contacts) {
    const keys = new Set((c.phones ?? []).map((p) => phoneKey(p.number)).filter((k): k is string => !!k));
    for (const k of keys) byNumber.set(k, [...(byNumber.get(k) ?? []), c.id]);
    const nk = nameKey(c.full_name);
    if (nk) byName.set(nk, [...(byName.get(nk) ?? []), c.id]);
  }
  return { byNumber, byName };
}

/** Everyone else who shares a number or the exact name with this contact. */
export function lookalikes(c: Pick<Contact, "id" | "full_name" | "phones">, index: ReviewIndex) {
  const shared = new Set<string>();
  for (const p of c.phones ?? []) {
    const k = phoneKey(p.number);
    if (k) for (const id of index.byNumber.get(k) ?? []) if (id !== c.id) shared.add(id);
  }
  const sameName = (index.byName.get(nameKey(c.full_name)) ?? []).filter((id) => id !== c.id && !shared.has(id));
  return { shared: [...shared], sameName };
}

/** A name where an emoji was lost on the way and became "?". */
const lostCharacter = (name: string) => /^\?|\?{2,}|\uFFFD/.test(name.trim());

/** Fewer than two words with letters in them ("Aaliyah", "Red ⚽️"). */
function firstNameOnly(name: string): boolean {
  const words = name
    .replace(/[^\p{L}\p{N}'\- ]/gu, " ")
    .split(/\s+/)
    .filter((w) => /\p{L}/u.test(w));
  return words.length < 2;
}

export function reviewFlags(c: Contact, index: ReviewIndex): ReviewFlag[] {
  const flags: ReviewFlag[] = [];
  const ok = new Set(c.review_ok ?? []);
  const phones = c.phones ?? [];
  if (!c.reviewed_at) flags.push("new");
  if (c.not_in_latest_list) flags.push("missing");
  if (lostCharacter(c.full_name)) flags.push("name");
  else if (firstNameOnly(c.full_name)) flags.push("firstname");
  if (phones.length > 1 && phones.some((p) => !p.label.trim())) flags.push("labels");
  if (phones.some((p) => looksOdd(p.number))) flags.push("number");
  if (!phones.length) flags.push("nonumber");
  const { shared, sameName } = lookalikes(c, index);
  if (shared.length) flags.push("shared");
  if (sameName.length) flags.push("samename");
  return flags.filter((f) => f === "new" || f === "missing" || !ok.has(f));
}

export function inQueue(flags: ReviewFlag[], queue: ReviewQueue): boolean {
  const q = QUEUES.find((x) => x.id === queue)!;
  return flags.some((f) => q.flags.includes(f));
}

/** Flags that put someone on the Review badge (everything but "first name only"). */
export function needsAttention(flags: ReviewFlag[]): boolean {
  return flags.some((f) => f !== "firstname");
}
