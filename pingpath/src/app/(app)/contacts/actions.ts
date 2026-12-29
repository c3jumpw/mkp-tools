"use server";

import { revalidatePath } from "next/cache";
import { createClient } from "@/lib/supabase/server";
import { cleanFacebook } from "@/lib/facebook";
import type { ContactStatus, PhoneEntry } from "@/lib/types";

/** Trimmed numbers with their labels; empty rows dropped. */
function cleanPhones(phones: PhoneEntry[]): PhoneEntry[] {
  return phones
    .map((p) => ({ label: String(p.label ?? "").trim().slice(0, 30), number: String(p.number ?? "").trim() }))
    .filter((p) => p.number);
}

export async function createContact(input: {
  full_name: string;
  nickname?: string;
  phone?: string;
  phone2?: string;
  phone2_label?: string;
  phones?: PhoneEntry[];
  instagram_handle?: string;
  tiktok_handle?: string;
  facebook_handle?: string;
  email?: string;
  notes?: string;
  tagIds?: string[];
}) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const { data, error } = await supabase
    .from("pingpath_contacts")
    .insert({
      user_id: user.id,
      full_name: input.full_name,
      nickname: input.nickname || null,
      phone: input.phone || null,
      phone2: input.phone2 || null,
      phone2_label: input.phone2 && input.phone2_label?.trim() ? input.phone2_label.trim() : null,
      ...(input.phones ? { phones: cleanPhones(input.phones) } : {}),
      instagram_handle: input.instagram_handle || null,
      tiktok_handle: input.tiktok_handle || null,
      facebook_handle: cleanFacebook(input.facebook_handle),
      email: input.email || null,
      notes: input.notes || "",
      // You added them yourself, so they don't need reviewing.
      source: "manual",
      reviewed_at: new Date().toISOString(),
    })
    .select()
    .single();

  if (error) throw new Error(error.message);

  if (input.tagIds?.length) {
    await supabase
      .from("pingpath_contact_tags")
      .insert(input.tagIds.map((tag_id) => ({ contact_id: data.id, tag_id })));
  }

  revalidatePath("/contacts");
  return data;
}

export async function updateContact(
  id: string,
  fields: Partial<{
    full_name: string;
    nickname: string | null;
    phone: string | null;
    phone2: string | null;
    phone2_label: string | null;
    instagram_handle: string | null;
    tiktok_handle: string | null;
    facebook_handle: string | null;
    email: string | null;
    notes: string;
    phones: PhoneEntry[];
  }>
) {
  const supabase = await createClient();
  const clean = { ...fields };
  if ("phone2_label" in clean) clean.phone2_label = clean.phone2_label?.trim() || null;
  if ("facebook_handle" in clean) clean.facebook_handle = cleanFacebook(clean.facebook_handle);
  if (clean.phones) {
    // The database fills phone/phone2 from the list.
    clean.phones = cleanPhones(clean.phones);
    delete clean.phone;
    delete clean.phone2;
    delete clean.phone2_label;
  }
  const { error } = await supabase.from("pingpath_contacts").update(clean).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
  revalidatePath("/tags", "layout");
}

export async function removeContactFromTag(contactId: string, tagId: string) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("pingpath_contact_tags")
    .delete()
    .eq("contact_id", contactId)
    .eq("tag_id", tagId);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${contactId}`);
  revalidatePath("/tags", "layout");
}

export async function setContactStatus(id: string, status: ContactStatus) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("pingpath_contacts")
    .update({ status })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${id}`);
}

export async function setContactVisible(id: string, visible: boolean) {
  const supabase = await createClient();
  const { error } = await supabase
    .from("pingpath_contacts")
    .update({ visible })
    .eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
}

export async function bulkDeleteContacts(ids: string[]) {
  const supabase = await createClient();
  if (!ids.length) return;
  const { error } = await supabase.from("pingpath_contacts").delete().in("id", ids);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
}

export async function deleteContact(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("pingpath_contacts").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
}

export async function createTag(name: string, color: string) {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) throw new Error("Not signed in");

  const { data, error } = await supabase
    .from("pingpath_tags")
    .insert({ user_id: user.id, name, color })
    .select()
    .single();
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/tags");
  return data;
}

export async function updateTag(id: string, fields: Partial<{ name: string; color: string }>) {
  const supabase = await createClient();
  const { error } = await supabase.from("pingpath_tags").update(fields).eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/tags");
}

export async function deleteTag(id: string) {
  const supabase = await createClient();
  const { error } = await supabase.from("pingpath_tags").delete().eq("id", id);
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/tags");
}

export async function bulkAddTagToContacts(contactIds: string[], tagId: string) {
  const supabase = await createClient();
  if (!contactIds.length) return;
  const { error } = await supabase
    .from("pingpath_contact_tags")
    .upsert(
      contactIds.map((contact_id) => ({ contact_id, tag_id: tagId })),
      { onConflict: "contact_id,tag_id", ignoreDuplicates: true }
    );
  if (error) throw new Error(error.message);
  revalidatePath("/contacts");
  revalidatePath("/tags", "layout");
}

export async function setContactTags(contactId: string, tagIds: string[]) {
  const supabase = await createClient();
  await supabase.from("pingpath_contact_tags").delete().eq("contact_id", contactId);
  if (tagIds.length) {
    const { error } = await supabase
      .from("pingpath_contact_tags")
      .insert(tagIds.map((tag_id) => ({ contact_id: contactId, tag_id })));
    if (error) throw new Error(error.message);
  }
  revalidatePath("/contacts");
  revalidatePath(`/contacts/${contactId}`);
}
