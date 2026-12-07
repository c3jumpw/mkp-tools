/**
 * iPhone (iCloud) → PingPath contact sync. Server-only.
 *
 * Each run lists the address book, fetches only cards whose version changed,
 * and works out what each one means for PingPath:
 *
 * - First connection: cards are linked to the PingPath contacts they match
 *   (by number, then email) without changing anything. Cards that match no
 *   one wait under "On your iPhone, not in PingPath" for Add or Ignore, so the
 *   people you cleaned out don't come back.
 * - After that: a new card becomes a New contact (or is linked to the
 *   matching one, filling blanks); a changed card updates its contact only
 *   where PingPath hasn't been edited; a deleted card flags its contact.
 *
 * Runs are resumable: a large first sync fetches as much as fits in the time
 * budget and the next call carries on.
 */
import type { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import { discoverAddressBook, fetchCards, listCards, type DavAuth } from "@/lib/carddav";
import { parseVCard, type CardData } from "@/lib/vcard";
import { fillFromCard, mergeCardChange, type ContactFields } from "@/lib/icloudMerge";
import { phoneKey } from "@/lib/contactImport";
import { openSecret, SecretKeyError } from "@/lib/secretBox";

/** Shown when the saved password is missing or can't be unlocked. */
export const RECONNECT_MESSAGE =
  "Make a new app-specific password on account.apple.com and paste it here (Change password). PingPath keeps it encrypted.";

type Supabase = Awaited<ReturnType<typeof createClient>>;

export type CardState = "new" | "linked" | "unmatched" | "ignored" | "group";

type CardRow = {
  href: string;
  etag: string | null;
  uid: string | null;
  data: CardData;
  snapshot: CardData | null;
  contact_id: string | null;
  state: CardState;
};

type ContactRow = ContactFields & { id: string; external_id: string | null };

export type SyncResult = {
  done: boolean;
  cards: number;
  fetched: number;
  remaining: number;
  linked: number;
  created: number;
  updated: number;
  waiting: number;
  removed: number;
};

export function hrefKey(h: string): string {
  try {
    return decodeURIComponent(new URL(h, "https://x.invalid").pathname);
  } catch {
    return h;
  }
}

const nameKey = (n: string) => n.toLowerCase().replace(/\s+/g, " ").trim();

export async function loadAuth(supabase: Supabase) {
  const { data: link, error } = await supabase
    .from("pingpath_icloud_links")
    .select("user_id, apple_id, book_url, baseline_done, app_password_enc")
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!link) return null;
  // Only ciphertext is stored; the key lives on PingPath's server, not in the database.
  if (!link.app_password_enc) throw new Error(RECONNECT_MESSAGE);
  let password: string;
  try {
    password = openSecret(link.app_password_enc as string, link.user_id as string);
  } catch (e) {
    throw new Error(e instanceof SecretKeyError ? `${e.message} ${RECONNECT_MESSAGE}` : RECONNECT_MESSAGE);
  }
  return { link, auth: { appleId: link.apple_id as string, password } satisfies DavAuth };
}

/** Finds which PingPath contact a card belongs to: same card id, else the one contact with its number, else email. */
function matcher(contacts: ContactRow[]) {
  const byExternal = new Map<string, string>();
  const byNumber = new Map<string, Set<string>>();
  const byEmail = new Map<string, string[]>();
  const byId = new Map(contacts.map((c) => [c.id, c]));
  for (const c of contacts) {
    if (c.external_id) byExternal.set(c.external_id, c.id);
    for (const p of c.phones ?? []) {
      const k = phoneKey(p.number);
      if (!k) continue;
      if (!byNumber.has(k)) byNumber.set(k, new Set());
      byNumber.get(k)!.add(c.id);
    }
    const e = c.email?.trim().toLowerCase();
    if (e) byEmail.set(e, [...(byEmail.get(e) ?? []), c.id]);
  }
  return {
    byId,
    add(c: ContactRow) {
      byId.set(c.id, c);
      for (const p of c.phones) {
        const k = phoneKey(p.number);
        if (k) (byNumber.get(k) ?? byNumber.set(k, new Set()).get(k)!).add(c.id);
      }
    },
    match(card: CardData, uid: string | null): string | null {
      if (uid && byExternal.has(uid) && byId.has(byExternal.get(uid)!)) return byExternal.get(uid)!;
      const ids = new Set<string>();
      for (const p of card.phones) {
        const k = phoneKey(p.number);
        if (k) for (const id of byNumber.get(k) ?? []) ids.add(id);
      }
      if (ids.size === 1) return [...ids][0];
      if (ids.size > 1) {
        const named = [...ids].filter((id) => nameKey(byId.get(id)!.full_name) === nameKey(card.name));
        return named.length === 1 ? named[0] : null;
      }
      const e = card.email?.trim().toLowerCase();
      const byMail = e ? byEmail.get(e) ?? [] : [];
      return byMail.length === 1 ? byMail[0] : null;
    },
  };
}

export async function runSync(supabase: Supabase, userId: string, budgetMs = 40000): Promise<SyncResult> {
  const started = Date.now();
  const loaded = await loadAuth(supabase);
  if (!loaded) throw new Error("iPhone contacts aren't connected.");
  const { link, auth } = loaded;

  let bookUrl = link.book_url as string | null;
  if (!bookUrl) {
    bookUrl = await discoverAddressBook(auth);
    await supabase.from("pingpath_icloud_links").update({ book_url: bookUrl }).eq("user_id", userId);
  }

  const listing = await listCards(auth, bookUrl);
  const [rows, contacts] = await Promise.all([
    fetchAllRows<CardRow>((from, to) =>
      supabase
        .from("pingpath_icloud_cards")
        .select("href, etag, uid, data, snapshot, contact_id, state")
        .order("href")
        .range(from, to)
    ),
    fetchAllRows<ContactRow>((from, to) =>
      supabase
        .from("pingpath_contacts")
        .select("id, full_name, phones, email, nickname, external_id")
        .order("id")
        .range(from, to)
    ),
  ]);

  const rowByKey = new Map(rows.map((r) => [hrefKey(r.href), r]));
  const listed = new Map(listing.map((l) => [hrefKey(l.href), l]));
  const changed = listing.filter((l) => rowByKey.get(hrefKey(l.href))?.etag !== l.etag);
  const gone = rows.filter((r) => !listed.has(hrefKey(r.href)));

  // Fetch changed cards in small batches (cards can carry photos) until the time budget runs out.
  const fresh = new Map<string, { href: string; etag: string; card: ReturnType<typeof parseVCard> }>();
  for (let i = 0; i < changed.length; i += 50) {
    // Always at least one batch per run, so a slow start still makes progress.
    if (i > 0 && Date.now() - started > budgetMs) break;
    const got = await fetchCards(
      auth,
      bookUrl,
      changed.slice(i, i + 50).map((c) => c.href)
    );
    for (const g of got) {
      if (!g.vcard) continue;
      const listedEntry = listed.get(hrefKey(g.href));
      fresh.set(hrefKey(g.href), {
        href: listedEntry?.href ?? g.href,
        etag: g.etag || listedEntry?.etag || "",
        card: parseVCard(g.vcard),
      });
    }
    // A card the server didn't return (deleted mid-sync) is picked up next time.
  }
  const remaining = changed.filter((c) => !fresh.has(hrefKey(c.href))).length;
  const baseline = !link.baseline_done;

  const m = matcher(contacts);
  const contactPatches = new Map<string, Record<string, unknown>>();
  const patchContact = (id: string, patch: Record<string, unknown>) => {
    const merged = { ...contactPatches.get(id), ...patch };
    contactPatches.set(id, merged);
    const c = m.byId.get(id);
    if (c) Object.assign(c, patch);
  };
  const creates: { href: string; card: CardData; uid: string | null }[] = [];
  const out: CardRow[] = [];

  const link_ = (row: CardRow, contactId: string, card: CardData, fill: boolean) => {
    row.contact_id = contactId;
    row.state = "linked";
    row.snapshot = card;
    const c = m.byId.get(contactId)!;
    if (fill) {
      const patch = fillFromCard(c, card);
      if (patch) patchContact(contactId, patch);
    }
  };

  // 1. Cards fetched this run.
  for (const [key, f] of fresh) {
    const prev = rowByKey.get(key);
    const data: CardData = { name: f.card.name, phones: f.card.phones, email: f.card.email, nickname: f.card.nickname };
    const row: CardRow = {
      href: f.href,
      etag: f.etag,
      uid: f.card.uid ?? null,
      data,
      snapshot: prev?.snapshot ?? null,
      contact_id: prev?.contact_id ?? null,
      state: prev?.state ?? "new",
    };
    if (f.card.isGroup) {
      row.state = "group";
    } else if (row.state === "ignored") {
      // Stays ignored.
    } else if (row.state === "linked" && row.contact_id && m.byId.has(row.contact_id)) {
      const c = m.byId.get(row.contact_id)!;
      const patch = row.snapshot ? mergeCardChange(c, row.snapshot, data) : null;
      if (patch) patchContact(c.id, patch);
      row.snapshot = data;
    } else {
      // New card, waiting card, or a link whose contact was merged or deleted.
      const wasLinked = row.state === "linked";
      const match = m.match(data, row.uid);
      if (match) link_(row, match, data, !baseline && !wasLinked && row.state === "new");
      else if (wasLinked) {
        row.state = "ignored";
        row.contact_id = null;
      } else if (baseline || row.state === "unmatched") row.state = "unmatched";
      else creates.push({ href: row.href, card: data, uid: row.uid });
    }
    out.push(row);
  }

  // 2. Unchanged cards that may now match (waiting ones, or links to a contact that was merged away).
  for (const r of rows) {
    const key = hrefKey(r.href);
    if (fresh.has(key) || !listed.has(key)) continue;
    const lostLink = r.state === "linked" && (!r.contact_id || !m.byId.has(r.contact_id));
    if (r.state !== "unmatched" && !lostLink) continue;
    const row = { ...r };
    const match = m.match(row.data, row.uid);
    if (match) link_(row, match, row.data, false);
    else if (lostLink) {
      row.state = "ignored";
      row.contact_id = null;
    } else continue;
    out.push(row);
  }

  // 3. New people from the phone.
  if (creates.length) {
    const inserts = creates.map((c) => ({
      user_id: userId,
      full_name: c.card.name || c.card.phones[0]?.number || c.card.email || "No name",
      phones: c.card.phones,
      email: c.card.email ?? null,
      nickname: c.card.nickname ?? null,
      external_id: c.uid,
      source: "icloud",
      reviewed_at: null,
      notes: "",
    }));
    const { data: made, error } = await supabase
      .from("pingpath_contacts")
      .insert(inserts)
      .select("id, full_name, phones, email, nickname, external_id");
    if (error) throw new Error(`Couldn't add new contacts from your iPhone: ${error.message}`);
    (made ?? []).forEach((c, i) => {
      m.add(c as ContactRow);
      const row = out.find((r) => r.href === creates[i].href)!;
      row.contact_id = c.id;
      row.state = "linked";
      row.snapshot = creates[i].card;
    });
  }

  // 4. Save contact changes, then the card mirror.
  for (const [id, patch] of contactPatches) {
    const { error } = await supabase.from("pingpath_contacts").update(patch).eq("id", id);
    if (error) throw new Error(`Couldn't update a contact from your iPhone: ${error.message}`);
  }
  const now = new Date().toISOString();
  for (let i = 0; i < out.length; i += 400) {
    const { error } = await supabase.from("pingpath_icloud_cards").upsert(
      out.slice(i, i + 400).map((r) => ({ user_id: userId, ...r, updated_at: now })),
      { onConflict: "user_id,href" }
    );
    if (error) throw new Error(`Couldn't save your iPhone cards: ${error.message}`);
  }

  // 5. Cards deleted on the phone. A contact with no card left is flagged for Review.
  let removed = 0;
  if (gone.length) {
    const goneHrefs = gone.map((g) => g.href);
    for (let i = 0; i < goneHrefs.length; i += 150) {
      const { error } = await supabase
        .from("pingpath_icloud_cards")
        .delete()
        .in("href", goneHrefs.slice(i, i + 150));
      if (error) throw new Error(error.message);
    }
    const current = new Map(rows.filter((r) => listed.has(hrefKey(r.href))).map((r) => [hrefKey(r.href), r]));
    for (const r of out) current.set(hrefKey(r.href), r);
    const stillLinked = new Set([...current.values()].filter((r) => r.state === "linked").map((r) => r.contact_id));
    const orphaned = [
      ...new Set(gone.filter((g) => g.state === "linked" && g.contact_id && !stillLinked.has(g.contact_id)).map((g) => g.contact_id!)),
    ];
    for (let i = 0; i < orphaned.length; i += 150) {
      await supabase.from("pingpath_contacts").update({ not_in_latest_list: true }).in("id", orphaned.slice(i, i + 150));
    }
    removed = gone.length;
  }

  // 6. Totals.
  const tally = async (state: CardState) =>
    (await supabase.from("pingpath_icloud_cards").select("href", { count: "exact", head: true }).eq("state", state))
      .count ?? 0;
  const [linkedCount, waiting] = await Promise.all([tally("linked"), tally("unmatched")]);
  const result: SyncResult = {
    done: remaining === 0,
    cards: listing.length,
    fetched: fresh.size,
    remaining,
    linked: linkedCount,
    created: creates.length,
    updated: contactPatches.size,
    waiting,
    removed,
  };
  await supabase
    .from("pingpath_icloud_links")
    .update({
      last_synced_at: now,
      last_error: null,
      last_result: result,
      updated_at: now,
      ...(baseline && remaining === 0 ? { baseline_done: true } : {}),
    })
    .eq("user_id", userId);
  return result;
}
