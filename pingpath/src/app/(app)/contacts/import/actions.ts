"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import {
  planImport,
  type ExistingContact,
  type ImportPlan,
  type ImportRecord,
  type PhoneEntry,
} from "@/lib/contactImport";

type Supabase = Awaited<ReturnType<typeof createClient>>;
type Existing = ExistingContact & { source: string };

export type ImportPreview = {
  rows: number;
  counts: {
    updates: number;
    unchanged: number;
    creates: number;
    merges: number;
    repeats: number;
    missing: number;
    names: number;
    numbers: number;
    labels: number;
  };
  names: { before: string; after: string }[];
  numbers: { name: string; before: PhoneEntry[]; after: PhoneEntry[] }[];
  creates: { name: string; phones: PhoneEntry[]; sharesWith: string[] }[];
  merges: { into: string; names: string[] }[];
  missing: { id: string; name: string; phones: PhoneEntry[]; source: string; used: number }[];
};

export type ImportResult = {
  updated: number;
  created: number;
  merged: number;
  flagged: number;
};

const CAP = 400;
const chunk = <T>(list: T[], size: number) =>
  Array.from({ length: Math.ceil(list.length / size) }, (_, i) => list.slice(i * size, (i + 1) * size));

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

/** How much each contact is used: tags, blasts (weighted), dates and activity. */
async function usage(supabase: Supabase, ids: string[]): Promise<Map<string, number>> {
  const score = new Map<string, number>();
  const add = (id: string, n: number) => score.set(id, (score.get(id) ?? 0) + n);
  for (const part of chunk(ids, 150)) {
    const [tags, blasts, dates, activity] = await Promise.all([
      supabase.from("pingpath_contact_tags").select("contact_id").in("contact_id", part),
      supabase.from("pingpath_event_contacts").select("contact_id").in("contact_id", part),
      supabase.from("pingpath_occasions").select("contact_id").in("contact_id", part),
      supabase.from("pingpath_activity_log").select("contact_id").in("contact_id", part),
    ]);
    for (const [res, weight] of [
      [tags, 1],
      [blasts, 3],
      [dates, 1],
      [activity, 1],
    ] as const) {
      if (res.error) throw new Error(res.error.message);
      for (const r of (res.data ?? []) as { contact_id: string | null }[]) if (r.contact_id) add(r.contact_id, weight);
    }
  }
  return score;
}

/** Plans against what's in PingPath right now. */
async function plan(supabase: Supabase, records: ImportRecord[]) {
  const existing = await fetchAllRows<Existing>((from, to) =>
    supabase
      .from("pingpath_contacts")
      .select(
        "id, full_name, phones, created_at, not_in_latest_list, nickname, email, instagram_handle, tiktok_handle, facebook_handle, notes, source",
      )
      .order("id")
      .range(from, to),
  );
  const first = planImport(records, existing);
  const involved = [...first.merges.flatMap((m) => [m.keepId, ...m.dropIds]), ...first.missing];
  const used = involved.length ? await usage(supabase, involved) : new Map<string, number>();
  return { existing, used, plan: involved.length ? planImport(records, existing, used) : first };
}

function clean(records: ImportRecord[]): ImportRecord[] {
  return records
    .filter((r) => r && typeof r.full_name === "string" && r.full_name.trim())
    .map((r) => ({
      ...r,
      full_name: r.full_name.trim(),
      phones: (Array.isArray(r.phones) ? r.phones : [])
        .filter((p) => p && typeof p.number === "string" && p.number.trim())
        .map((p) => ({ label: String(p.label ?? "").trim(), number: p.number.trim() })),
    }));
}

/** What an import would change, without changing anything. */
export async function previewImport(records: ImportRecord[]): Promise<ImportPreview> {
  const { supabase } = await signedIn();
  const rows = clean(records);
  const { existing, used, plan: p } = await plan(supabase, rows);
  const byId = new Map(existing.map((c) => [c.id, c]));
  return {
    rows: rows.length,
    counts: {
      updates: p.updates.length,
      unchanged: p.unchanged,
      creates: p.creates.length,
      merges: p.merges.length,
      repeats: p.repeats.length,
      missing: p.missing.length,
      names: p.updates.filter((u) => u.nameChanged).length,
      numbers: p.updates.filter((u) => u.numbersChanged).length,
      labels: p.updates.filter((u) => u.labelsChanged).length,
    },
    names: p.updates
      .filter((u) => u.nameChanged)
      .slice(0, CAP)
      .map((u) => ({ before: u.before.full_name, after: u.after.full_name })),
    numbers: p.updates
      .filter((u) => u.numbersChanged)
      .slice(0, CAP)
      .map((u) => ({ name: u.after.full_name, before: u.before.phones, after: u.after.phones })),
    creates: p.creates
      .slice(0, CAP)
      .map((c) => ({ name: c.record.full_name, phones: c.record.phones, sharesWith: c.sharesWith })),
    merges: p.merges.map((m) => ({ into: rows[m.row].full_name, names: m.names })),
    missing: p.missing.slice(0, CAP).map((id) => {
      const c = byId.get(id)!;
      return { id, name: c.full_name, phones: c.phones ?? [], source: c.source, used: used.get(id) ?? 0 };
    }),
  };
}

/** Runs the import. Safe to run again with the same file: a second run changes nothing. */
export async function applyImport(records: ImportRecord[]): Promise<ImportResult> {
  const { supabase, user } = await signedIn();
  const rows = clean(records);
  const { plan: p } = await plan(supabase, rows);
  await apply(supabase, user.id, p);
  revalidatePath("/contacts");
  revalidatePath("/contacts/review");
  revalidatePath("/");
  return {
    updated: p.updates.length,
    created: p.creates.length,
    merged: p.merges.reduce((n, m) => n + m.dropIds.length, 0),
    flagged: p.flagOn.length,
  };
}

async function apply(supabase: Supabase, userId: string, p: ImportPlan) {
  // 1. Merges: tags, blasts, dates and activity move to the kept contact.
  for (const m of p.merges) {
    const { error } = await supabase.rpc("pingpath_merge_contacts", { keep_id: m.keepId, drop_ids: m.dropIds });
    if (error) throw new Error(`Couldn't merge ${m.names.join(" + ")}: ${error.message}`);
  }

  // 2. Updates. Rows in one request must carry the same fields, or the
  //    missing ones would be blanked, so they're grouped by shape.
  const groups = new Map<string, Record<string, unknown>[]>();
  for (const u of p.updates) {
    const row: Record<string, unknown> = { id: u.id, user_id: userId, ...u.after, not_in_latest_list: false };
    const shape = Object.keys(row).sort().join(",");
    groups.set(shape, [...(groups.get(shape) ?? []), row]);
  }
  for (const list of groups.values()) {
    for (const part of chunk(list, 400)) {
      const { error } = await supabase.from("pingpath_contacts").upsert(part, { onConflict: "id" });
      if (error) throw new Error(`Couldn't update contacts: ${error.message}`);
    }
  }

  // 3. The "not in your latest list" flag.
  const updated = new Set(p.updates.map((u) => u.id));
  const off = p.flagOff.filter((id) => !updated.has(id));
  for (const [ids, value] of [
    [off, false],
    [p.flagOn, true],
  ] as const) {
    for (const part of chunk(ids, 150)) {
      const { error } = await supabase.from("pingpath_contacts").update({ not_in_latest_list: value }).in("id", part);
      if (error) throw new Error(error.message);
    }
  }

  // 4. New people, marked New until reviewed.
  const inserts = p.creates.map((c) => ({
    user_id: userId,
    full_name: c.record.full_name,
    phones: c.record.phones,
    nickname: c.record.nickname || null,
    email: c.record.email || null,
    instagram_handle: c.record.instagram_handle?.replace(/^@/, "") || null,
    tiktok_handle: c.record.tiktok_handle?.replace(/^@/, "") || null,
    facebook_handle: c.record.facebook_handle || null,
    notes: c.record.notes || "",
    source: "import",
    reviewed_at: null,
    not_in_latest_list: false,
  }));
  for (const part of chunk(inserts, 400)) {
    const { error } = await supabase.from("pingpath_contacts").insert(part);
    if (error) throw new Error(`Couldn't add new contacts: ${error.message}`);
  }
}
