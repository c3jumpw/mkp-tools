/**
 * How a change on the iPhone reaches a PingPath contact. One way only, and
 * PingPath edits always win: something changed on the phone is copied over
 * only if that same field in PingPath still matches what the phone used to say.
 */
import type { PhoneEntry } from "@/lib/types";
import type { CardData } from "@/lib/vcard";
import { normPhone, phoneKey } from "@/lib/contactImport";

export type ContactFields = {
  full_name: string;
  phones: PhoneEntry[];
  email: string | null;
  nickname: string | null;
};

export type ContactPatch = Partial<Pick<ContactFields, "full_name" | "phones" | "email" | "nickname">>;

const key = (n: string) => phoneKey(n) ?? `raw:${normPhone(n) || n.trim()}`;
const same = (a?: string | null, b?: string | null) => (a ?? "").trim() === (b ?? "").trim();
const samePhones = (a: PhoneEntry[], b: PhoneEntry[]) =>
  a.length === b.length && a.every((p, i) => p.number === b[i].number && p.label === b[i].label);

/** A new card for someone already in PingPath: add numbers they don't have yet and fill blank details. */
export function fillFromCard(contact: ContactFields, card: CardData): ContactPatch | null {
  const patch: ContactPatch = {};
  const have = new Set(contact.phones.map((p) => key(p.number)));
  const extra = card.phones.filter((p) => !have.has(key(p.number)));
  if (extra.length) patch.phones = [...contact.phones, ...extra];
  if (!contact.email?.trim() && card.email) patch.email = card.email;
  if (!contact.nickname?.trim() && card.nickname) patch.nickname = card.nickname;
  return Object.keys(patch).length ? patch : null;
}

/**
 * A linked card changed on the phone: `before` is what the card said last
 * time, `card` is what it says now.
 */
export function mergeCardChange(contact: ContactFields, before: CardData, card: CardData): ContactPatch | null {
  const patch: ContactPatch = {};

  if (card.name.trim() && !same(card.name, before.name) && same(contact.full_name, before.name)) {
    patch.full_name = card.name.trim();
  }

  const was = new Map(before.phones.map((p) => [key(p.number), p]));
  const now = new Map(card.phones.map((p) => [key(p.number), p]));
  let phones = contact.phones.map((p) => ({ ...p }));
  // Removed on the phone.
  phones = phones.filter((p) => {
    const k = key(p.number);
    return !(was.has(k) && !now.has(k));
  });
  // Relabelled on the phone (unless relabelled in PingPath too).
  for (const p of phones) {
    const k = key(p.number);
    const old = was.get(k);
    const neu = now.get(k);
    if (old && neu && old.label !== neu.label && p.label === old.label) p.label = neu.label;
  }
  // Added on the phone.
  const have = new Set(phones.map((p) => key(p.number)));
  for (const [k, p] of now) if (!was.has(k) && !have.has(k)) phones.push({ ...p });
  if (!samePhones(phones, contact.phones)) patch.phones = phones;

  for (const f of ["email", "nickname"] as const) {
    if (!same(card[f], before[f]) && (same(contact[f], before[f]) || !contact[f]?.trim())) {
      patch[f] = card[f]?.trim() || null;
    }
  }
  return Object.keys(patch).length ? patch : null;
}
