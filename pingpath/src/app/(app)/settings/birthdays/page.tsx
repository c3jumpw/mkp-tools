import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import { calendarIdFromFeedUrl } from "@/lib/googleCalendarLink";
import BirthdayPickerClient from "@/components/settings/BirthdayPickerClient";
import type { HeldBirthday, MatchContact } from "@/lib/birthdayMatch";

export const dynamic = "force-dynamic";

export default async function BirthdayPickerPage() {
  const supabase = await createClient();
  const [contacts, held, { data: feeds }] = await Promise.all([
    fetchAllRows<MatchContact>((from, to) =>
      supabase.from("pingpath_contacts").select("id, full_name, nickname, phone").order("id").range(from, to)
    ),
    fetchAllRows<HeldBirthday>((from, to) =>
      supabase
        .from("pingpath_occasions")
        .select("contact_id, label, month, day, dismissed")
        .eq("kind", "birthday")
        .order("id")
        .range(from, to)
    ),
    supabase.from("pingpath_calendar_feeds").select("url").order("created_at"),
  ]);
  // Only the calendar's ID goes to the browser, never the secret link.
  const calendarId = (feeds || []).map((f) => calendarIdFromFeedUrl(f.url)).find(Boolean) ?? null;
  return <BirthdayPickerClient contacts={contacts} held={held} googleCalendarId={calendarId} />;
}
