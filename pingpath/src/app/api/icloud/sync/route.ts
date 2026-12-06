import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { runSync } from "@/lib/icloudSync";

// A first sync of a couple of thousand cards can take a few calls; each one
// works for up to ~40 seconds and the page calls again until it's done.
export const maxDuration = 60;
export const dynamic = "force-dynamic";

export async function POST() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();
  if (!user) return NextResponse.json({ error: "Not signed in" }, { status: 401 });

  try {
    const result = await runSync(supabase, user.id);
    return NextResponse.json({ result });
  } catch (e) {
    const message = e instanceof Error ? e.message : "Sync failed.";
    // Logged for diagnosis; never includes the Apple ID password.
    console.error("icloud sync failed:", message);
    await supabase
      .from("pingpath_icloud_links")
      .update({ last_error: message, last_synced_at: new Date().toISOString() })
      .eq("user_id", user.id);
    return NextResponse.json({ error: message }, { status: 200 });
  }
}
