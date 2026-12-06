import { Sidebar, BottomNav, MobileHeader } from "@/components/Nav";
import WhatsNew from "@/components/updates/WhatsNew";
import { unseenUpdates } from "@/lib/changelog";
import { getViewer } from "@/lib/viewer";
import { createClient } from "@/lib/supabase/server";
import ICloudAutoSync from "@/components/settings/ICloudAutoSync";

/** iPhone contacts sync on their own at most this often. */
const ICLOUD_EVERY_MS = 4 * 60 * 60 * 1000;

async function iCloudDue(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase.from("pingpath_icloud_links").select("last_synced_at").maybeSingle();
  if (!data) return false;
  return !data.last_synced_at || Date.now() - new Date(data.last_synced_at).getTime() > ICLOUD_EVERY_MS;
}

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const viewer = await getViewer();
  const updates = viewer ? unseenUpdates(viewer) : [];
  const syncDue = viewer ? await iCloudDue().catch(() => false) : false;

  return (
    <div className="flex min-h-screen">
      <Sidebar />
      <div className="flex-1 min-w-0 pb-[calc(6rem+env(safe-area-inset-bottom))] md:pb-0">
        <MobileHeader />
        {children}
      </div>
      <BottomNav />
      {updates.length > 0 && <WhatsNew updates={updates} isAdmin={viewer?.role === "admin"} />}
      {syncDue && <ICloudAutoSync />}
    </div>
  );
}
