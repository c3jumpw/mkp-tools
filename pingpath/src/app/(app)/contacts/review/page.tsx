import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import ReviewClient, { type Usage } from "@/components/contacts/ReviewClient";
import type { Contact } from "@/lib/types";

export default async function ReviewPage() {
  const supabase = await createClient();
  // Pages through a whole table (PostgREST returns at most 1000 rows at a time).
  const page =
    <T,>(table: string, columns: string, order: string[] = ["id"]) =>
    (from: number, to: number) => {
      let q = supabase.from(table).select(columns);
      for (const col of order) q = q.order(col);
      return q.range(from, to) as unknown as PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
    };

  const [contacts, tags, blasts, dates] = await Promise.all([
    fetchAllRows<Contact>(page<Contact>("pingpath_contacts", "*")),
    fetchAllRows<{ contact_id: string }>(page("pingpath_contact_tags", "contact_id", ["contact_id", "tag_id"])),
    fetchAllRows<{ contact_id: string }>(page("pingpath_event_contacts", "id, contact_id")),
    fetchAllRows<{ contact_id: string | null }>(page("pingpath_occasions", "id, contact_id")),
  ]);

  const usage: Usage = {};
  const bump = (id: string | null, key: "tags" | "blasts" | "dates") => {
    if (!id) return;
    usage[id] ??= { tags: 0, blasts: 0, dates: 0 };
    usage[id][key]++;
  };
  tags.forEach((r) => bump(r.contact_id, "tags"));
  blasts.forEach((r) => bump(r.contact_id, "blasts"));
  dates.forEach((r) => bump(r.contact_id, "dates"));

  contacts.sort((a, b) => a.full_name.localeCompare(b.full_name) || a.id.localeCompare(b.id));
  return <ReviewClient contacts={contacts} usage={usage} />;
}
