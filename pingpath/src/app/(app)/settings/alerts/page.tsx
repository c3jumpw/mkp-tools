import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import AlertsClient from "@/components/settings/AlertsClient";
import type { AlertOccasion } from "@/lib/birthdayAlert";

export const dynamic = "force-dynamic";

export default async function AlertsPage() {
  const supabase = await createClient();
  const birthdays = await fetchAllRows<AlertOccasion>(
    (from, to) =>
      supabase
        .from("pingpath_occasions")
        .select("kind, source, contact_id, label, month, day, year, dismissed, last_wished_year, contact:pingpath_contacts(full_name, status)")
        .eq("kind", "birthday")
        .order("id")
        .range(from, to) as unknown as PromiseLike<{ data: AlertOccasion[] | null; error: { message: string } | null }>
  );
  return <AlertsClient birthdays={birthdays} />;
}
