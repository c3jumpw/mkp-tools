/** Compares birthdays read from a list with what PingPath already holds. Only suggests; nothing is linked here. */
import { normalizeName } from "@/lib/occasions";
import type { PasteRow } from "@/lib/birthdayPaste";

export type MatchContact = { id: string; full_name: string; nickname: string | null; phone: string | null };
/** A birthday PingPath already has, with or without a contact. */
export type HeldBirthday = { contact_id: string | null; label: string; month: number; day: number; dismissed: boolean };

export type Match = {
  /** Same name, same day: already here. */
  repeat: { name: string; ignored: boolean } | null;
  /** Same name, another day. */
  differs: { name: string; month: number; day: number } | null;
  /** Same day, and a name that could be the same person ("Maria" and "Maria Lopez"). */
  sameDay: string | null;
  /** Contacts who could be this person, exact names first. */
  people: (MatchContact & { exact: boolean; has: { month: number; day: number } | null })[];
};

const words = (s: string) => normalizeName(s).split(" ").filter(Boolean);
const within = (a: string[], b: string[]) => a.every((w) => b.includes(w));

export function buildMatcher(contacts: MatchContact[], held: HeldBirthday[]) {
  const byId = new Map(contacts.map((c) => [c.id, c]));
  const birthdayOf = new Map(held.filter((h) => h.contact_id).map((h) => [h.contact_id!, h]));
  const byName = new Map<string, MatchContact[]>();
  const byWord = new Map<string, { c: MatchContact; words: string[] }[]>();
  const push = <V,>(map: Map<string, V[]>, key: string, value: V) => {
    const list = map.get(key);
    if (list) list.push(value);
    else map.set(key, [value]);
  };
  for (const c of contacts) {
    const full = normalizeName(c.full_name);
    const nick = c.nickname ? normalizeName(c.nickname) : "";
    if (full) push(byName, full, c);
    if (nick && nick !== full) push(byName, nick, c);
    const w = words(c.full_name);
    if (w.length > 1) for (const x of new Set(w)) push(byWord, x, { c, words: w });
  }
  const heldNames = held.map((h) => {
    const c = h.contact_id ? byId.get(h.contact_id) : undefined;
    const names = [c?.full_name, c?.nickname, h.label].filter((n): n is string => !!n && !!normalizeName(n));
    return { h, show: c?.full_name || h.label, names: names.map(words) };
  });
  const heldByName = new Map<string, typeof heldNames>();
  const heldByDay = new Map<string, typeof heldNames>();
  for (const x of heldNames) {
    for (const n of new Set(x.names.map((w) => w.join(" ")))) push(heldByName, n, x);
    push(heldByDay, `${x.h.month}-${x.h.day}`, x);
  }

  return (row: PasteRow): Match => {
    const w = words(row.name);
    const key = w.join(" ");
    const sameName = heldByName.get(key) || [];
    const here = sameName.find((x) => x.h.month === row.month && x.h.day === row.day);
    const other = sameName.find((x) => !x.h.dismissed);
    const alike = (heldByDay.get(`${row.month}-${row.day}`) || []).find((x) =>
      x.names.some((n) => n[0] === w[0] && (within(n, w) || within(w, n)))
    );

    const people = new Map<string, Match["people"][number]>();
    const take = (c: MatchContact, exact: boolean) => {
      if (people.has(c.id)) return;
      const b = birthdayOf.get(c.id);
      people.set(c.id, { ...c, exact, has: b ? { month: b.month, day: b.day } : null });
    };
    for (const c of byName.get(key) || []) take(c, true);
    if (w.length > 1) {
      for (const { c, words: cw } of w.flatMap((x) => byWord.get(x) || [])) if (within(cw, w) || within(w, cw)) take(c, false);
    }
    return {
      repeat: here ? { name: here.show, ignored: here.h.dismissed } : null,
      differs: !here && other ? { name: other.show, month: other.h.month, day: other.h.day } : null,
      sameDay: !here && alike ? alike.show : null,
      people: [...people.values()].sort((a, b) => Number(b.exact) - Number(a.exact)).slice(0, 4),
    };
  };
}
