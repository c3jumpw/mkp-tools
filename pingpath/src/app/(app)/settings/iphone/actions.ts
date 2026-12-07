"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { DavError, discoverAddressBook } from "@/lib/carddav";
import { sealSecret, secretKeyReady } from "@/lib/secretBox";
import type { CardData } from "@/lib/vcard";

async function signedIn() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");
  return { supabase, user };
}

function refresh() {
  revalidatePath("/settings/iphone");
  revalidatePath("/contacts");
}

/**
 * Checks the Apple ID and app-specific password with iCloud, then saves them.
 * The password is encrypted with PingPath's server key before it's stored;
 * the database never holds it in readable form, and it's never sent back to a browser.
 */
export async function connectICloud(appleId: string, appPassword: string) {
  const { supabase, user } = await signedIn();
  if (!secretKeyReady()) {
    return {
      ok: false as const,
      error:
        "PingPath's server can't store this password securely yet: the ICLOUD_SECRET_KEY setting in Vercel is missing or shorter than 24 characters. A new or changed setting takes effect after the next deploy.",
    };
  }
  const email = appleId.trim();
  const password = appPassword.replace(/\s+/g, "");
  if (!/^\S+@\S+\.\S+$/.test(email)) return { ok: false as const, error: "Enter the email address you sign in to Apple with." };
  if (password.length < 12) {
    return { ok: false as const, error: "That doesn't look like an app-specific password (it's 16 letters, like abcd-efgh-ijkl-mnop)." };
  }

  let bookUrl: string;
  try {
    bookUrl = await discoverAddressBook({ appleId: email, password });
  } catch (e) {
    console.error("icloud connect failed:", e instanceof DavError ? `${e.status ?? ""} ${e.message}` : String(e));
    return { ok: false as const, error: e instanceof DavError ? e.message : "Couldn't reach iCloud. Try again." };
  }

  const { data: existing } = await supabase.from("pingpath_icloud_links").select("apple_id").maybeSingle();
  if (existing && existing.apple_id.toLowerCase() !== email.toLowerCase()) {
    // A different Apple account: start its card list from scratch.
    await supabase.from("pingpath_icloud_cards").delete().eq("user_id", user.id);
    await supabase.from("pingpath_icloud_links").delete().eq("user_id", user.id);
  }
  const { error } = existing && existing.apple_id.toLowerCase() === email.toLowerCase()
    ? await supabase
        .from("pingpath_icloud_links")
        .update({
          apple_id: email,
          app_password_enc: sealSecret(password, user.id),
          book_url: bookUrl,
          last_error: null,
          updated_at: new Date().toISOString(),
        })
        .eq("user_id", user.id)
    : await supabase
        .from("pingpath_icloud_links")
        .insert({ user_id: user.id, apple_id: email, app_password_enc: sealSecret(password, user.id), book_url: bookUrl });
  if (error) return { ok: false as const, error: error.message };
  refresh();
  return { ok: true as const };
}

/** Forgets the Apple ID and password and the card list. Contacts already in PingPath stay. */
export async function disconnectICloud() {
  const { supabase, user } = await signedIn();
  await supabase.from("pingpath_icloud_cards").delete().eq("user_id", user.id);
  const { error } = await supabase.from("pingpath_icloud_links").delete().eq("user_id", user.id);
  if (error) throw new Error(error.message);
  refresh();
}

/** Adds waiting iPhone cards to PingPath as New contacts. */
export async function addICloudCards(hrefs: string[]) {
  const { supabase, user } = await signedIn();
  for (let i = 0; i < hrefs.length; i += 150) {
    const { data: cards, error } = await supabase
      .from("pingpath_icloud_cards")
      .select("href, uid, data")
      .in("href", hrefs.slice(i, i + 150))
      .in("state", ["unmatched", "ignored"]);
    if (error) throw new Error(error.message);
    if (!cards?.length) continue;
    const { data: made, error: insertError } = await supabase
      .from("pingpath_contacts")
      .insert(
        cards.map((c) => {
          const d = c.data as CardData;
          return {
            user_id: user.id,
            full_name: d.name || d.phones[0]?.number || d.email || "No name",
            phones: d.phones,
            email: d.email ?? null,
            nickname: d.nickname ?? null,
            external_id: c.uid,
            source: "icloud",
            reviewed_at: null,
            notes: "",
          };
        })
      )
      .select("id");
    if (insertError) throw new Error(insertError.message);
    for (let j = 0; j < cards.length; j++) {
      await supabase
        .from("pingpath_icloud_cards")
        .update({ state: "linked", contact_id: made![j].id, snapshot: cards[j].data, updated_at: new Date().toISOString() })
        .eq("href", cards[j].href);
    }
  }
  refresh();
}

/** Leaves waiting iPhone cards out of PingPath (or puts ignored ones back in the waiting list). */
export async function setICloudCardsIgnored(hrefs: string[], ignored: boolean) {
  const { supabase } = await signedIn();
  for (let i = 0; i < hrefs.length; i += 150) {
    const { error } = await supabase
      .from("pingpath_icloud_cards")
      .update({ state: ignored ? "ignored" : "unmatched", updated_at: new Date().toISOString() })
      .in("href", hrefs.slice(i, i + 150))
      .in("state", ignored ? ["unmatched"] : ["ignored"]);
    if (error) throw new Error(error.message);
  }
  refresh();
}
