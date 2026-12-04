"use server";

import { createClient } from "@/lib/supabase/server";
import type { PhoneEntry } from "@/lib/types";

// These don't revalidate: the Review screen updates itself as you go (so
// each tap stays quick), and the other contact screens always load fresh.

/**
 * "Looks good": saves any edits, marks them reviewed, and stops the listed
 * flags ("labels", "samename"…) from coming back for this person.
 */
export async function markReviewed(
  id: string,
  input: { full_name?: string; phones?: PhoneEntry[]; ok?: string[]; keep?: boolean } = {},
) {
  const supabase = await createClient();
  const { data: current, error: readError } = await supabase
    .from("pingpath_contacts")
    .select("review_ok")
    .eq("id", id)
    .single();
  if (readError) throw new Error(readError.message);

  const fields: Record<string, unknown> = {
    reviewed_at: new Date().toISOString(),
    review_ok: [...new Set([...((current?.review_ok as string[] | null) ?? []), ...(input.ok ?? [])])],
  };
  if (input.full_name?.trim()) fields.full_name = input.full_name.trim();
  if (input.phones) {
    fields.phones = input.phones
      .map((p) => ({
        label: String(p.label ?? "")
          .trim()
          .slice(0, 30),
        number: String(p.number ?? "").trim(),
      }))
      .filter((p) => p.number);
  }
  if (input.keep) fields.not_in_latest_list = false;

  const { error } = await supabase.from("pingpath_contacts").update(fields).eq("id", id);
  if (error) throw new Error(error.message);
}

/** Marks everyone in a list as looked at in one go (the New list's "Mark all as seen"). */
export async function markAllReviewed(ids: string[]) {
  const supabase = await createClient();
  const now = new Date().toISOString();
  for (let i = 0; i < ids.length; i += 150) {
    const { error } = await supabase
      .from("pingpath_contacts")
      .update({ reviewed_at: now })
      .in("id", ids.slice(i, i + 150));
    if (error) throw new Error(error.message);
  }
}

/** Entries with the same name or a shared number that are different people: none of them is flagged for it again. */
export async function notTheSamePerson(ids: string[]) {
  const supabase = await createClient();
  const { data, error } = await supabase.from("pingpath_contacts").select("id, review_ok").in("id", ids);
  if (error) throw new Error(error.message);
  for (const row of data ?? []) {
    const ok = [...new Set([...((row.review_ok as string[] | null) ?? []), "samename", "shared"])];
    const { error: e } = await supabase.from("pingpath_contacts").update({ review_ok: ok }).eq("id", row.id);
    if (e) throw new Error(e.message);
  }
}

/**
 * Folds `dropIds` into `keepId`: their numbers, tags, blasts, dates and
 * activity move over, blanks are filled in, then the others are deleted.
 */
export async function mergeInto(keepId: string, dropIds: string[]) {
  const supabase = await createClient();
  const { error } = await supabase.rpc("pingpath_merge_contacts", { keep_id: keepId, drop_ids: dropIds });
  if (error) throw new Error(error.message);
}
