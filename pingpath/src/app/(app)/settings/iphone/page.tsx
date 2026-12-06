import { createClient } from "@/lib/supabase/server";
import { fetchAllRows } from "@/lib/supabase/fetchAllRows";
import ICloudSettingsClient, { type ICloudLinkView, type WaitingCard } from "@/components/settings/ICloudSettingsClient";

export const dynamic = "force-dynamic";

export default async function IPhoneContactsPage() {
  const supabase = await createClient();
  // The app-specific password is never selected here; the browser only sees the Apple ID.
  const { data: link } = await supabase
    .from("pingpath_icloud_links")
    .select("apple_id, last_synced_at, last_error, last_result, baseline_done, created_at")
    .maybeSingle();

  let waiting: WaitingCard[] = [];
  let ignored: WaitingCard[] = [];
  if (link) {
    const cards = await fetchAllRows<WaitingCard & { state: string }>((from, to) =>
      supabase
        .from("pingpath_icloud_cards")
        .select("href, data, state")
        .in("state", ["unmatched", "ignored"])
        .order("href")
        .range(from, to)
    );
    const byName = (a: WaitingCard, b: WaitingCard) => (a.data.name || "").localeCompare(b.data.name || "");
    waiting = cards.filter((c) => c.state === "unmatched").sort(byName);
    ignored = cards.filter((c) => c.state === "ignored").sort(byName);
  }

  return <ICloudSettingsClient link={(link as ICloudLinkView | null) ?? null} waiting={waiting} ignored={ignored} />;
}
