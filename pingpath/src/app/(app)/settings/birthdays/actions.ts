"use server";

import { randomUUID } from "node:crypto";
import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";

export type PickedBirthday = {
  name: string;
  month: number;
  day: number;
  year: number | null;
  /** The person already in PingPath this is, or null to add them as someone new. */
  contactId: string | null;
};
export type Added = { id: string; contactId: string; name: string; month: number; day: number; year: number | null; isNew: boolean };
export type AddResult = { added: Added[]; skipped: { name: string; why: string }[] };

const NOTE = "From a birthday list";
const MAX = 100;
const DAYS = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

function refreshViews() {
  revalidatePath("/home");
  revalidatePath("/contacts", "layout");
  revalidatePath("/settings/alerts");
}

function clean(p: PickedBirthday): PickedBirthday | null {
  const name = String(p?.name ?? "").trim().slice(0, 120);
  const whole = [p?.month, p?.day].every(Number.isInteger);
  if (!name || !whole || p.month < 1 || p.month > 12 || p.day < 1 || p.day > DAYS[p.month - 1]) return null;
  const year = Number.isInteger(p.year) && p.year! >= 1900 && p.year! <= new Date().getFullYear() ? p.year : null;
  return { name, month: p.month, day: p.day, year, contactId: p.contactId || null };
}

/**
 * Saves only the birthdays that were ticked. Someone new becomes a contact with
 * just a name; someone already here gets the birthday, unless they have one.
 */
export async function addPickedBirthdays(picks: PickedBirthday[]): Promise<AddResult> {
  const { supabase, user } = await signedIn();
  if (!Array.isArray(picks) || picks.length > MAX) throw new Error("Too many at once.");
  const rows = picks.map(clean).filter((p): p is PickedBirthday => !!p);
  const skipped: AddResult["skipped"] = [];

  // Checked again here: the list on screen may be older than what's saved.
  const ids = [...new Set(rows.map((r) => r.contactId).filter((id): id is string => !!id))];
  const people = new Map<string, string>();
  const taken = new Set<string>();
  if (ids.length) {
    const [contacts, dates] = await Promise.all([
      supabase.from("pingpath_contacts").select("id, full_name").in("id", ids),
      supabase.from("pingpath_occasions").select("contact_id").eq("kind", "birthday").in("contact_id", ids),
    ]);
    if (contacts.error || dates.error) throw new Error("Couldn't check your contacts. Nothing was added.");
    contacts.data.forEach((c) => people.set(c.id, c.full_name));
    dates.data.forEach((d) => d.contact_id && taken.add(d.contact_id));
  }

  const added: Added[] = [];
  for (const r of rows) {
    if (r.contactId && !people.has(r.contactId)) skipped.push({ name: r.name, why: "That contact isn't in PingPath any more" });
    else if (r.contactId && taken.has(r.contactId)) skipped.push({ name: r.name, why: `${people.get(r.contactId)} already has a birthday` });
    else {
      if (r.contactId) taken.add(r.contactId);
      added.push({
        id: randomUUID(),
        contactId: r.contactId ?? randomUUID(),
        name: r.contactId ? people.get(r.contactId)! : r.name,
        month: r.month,
        day: r.day,
        year: r.year,
        isNew: !r.contactId,
      });
    }
  }
  if (!added.length) return { added, skipped };

  const now = new Date().toISOString();
  const fresh = added.filter((a) => a.isNew);
  if (fresh.length) {
    const { error } = await supabase.from("pingpath_contacts").insert(
      // You picked them yourself, so they don't need reviewing.
      fresh.map((a) => ({ id: a.contactId, user_id: user.id, full_name: a.name, notes: `${NOTE}, ${now.slice(0, 10)}`, source: "manual", reviewed_at: now }))
    );
    if (error) throw new Error("Couldn't add them. Nothing was saved from this batch.");
  }
  const { error } = await supabase.from("pingpath_occasions").insert(
    added.map((a) => ({ id: a.id, user_id: user.id, contact_id: a.contactId, kind: "birthday", month: a.month, day: a.day, year: a.year, source: "manual" }))
  );
  if (error) {
    // Don't leave people behind without the birthday they were added for.
    if (fresh.length) await supabase.from("pingpath_contacts").delete().in("id", fresh.map((a) => a.contactId));
    throw new Error("Couldn't save the birthdays. Nothing was added from this batch.");
  }
  refreshViews();
  return { added, skipped };
}

/** Takes back what was just added: those birthdays, and the contacts made for them. */
export async function undoPickedBirthdays(added: Added[]) {
  const { supabase } = await signedIn();
  if (!Array.isArray(added) || added.length > MAX) throw new Error("Too many at once.");
  const { error } = await supabase
    .from("pingpath_occasions")
    .delete()
    .eq("source", "manual")
    .eq("kind", "birthday")
    .in("id", added.map((a) => a.id));
  if (error) throw new Error("Couldn't undo. Try again.");
  const made = added.filter((a) => a.isNew).map((a) => a.contactId);
  if (made.length) {
    const { error: failed } = await supabase
      .from("pingpath_contacts")
      .delete()
      .in("id", made)
      .like("notes", `${NOTE}%`)
      .gte("created_at", new Date(Date.now() - 24 * 3600 * 1000).toISOString());
    if (failed) throw new Error("The birthdays are gone, but the new contacts couldn't be removed. Try again.");
  }
  refreshViews();
}
