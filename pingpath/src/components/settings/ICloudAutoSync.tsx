"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { syncICloud } from "@/lib/icloudClient";

/**
 * Quietly syncs iPhone contacts when PingPath opens and the last sync is a
 * few hours old. Refreshes the screen only if something changed.
 */
export default function ICloudAutoSync() {
  const router = useRouter();
  useEffect(() => {
    const key = "pingpath:icloud-auto-sync";
    try {
      const last = Number(sessionStorage.getItem(key) || 0);
      if (Date.now() - last < 30 * 60 * 1000) return;
      sessionStorage.setItem(key, String(Date.now()));
    } catch {
      // No session storage: still sync once for this page load.
    }
    syncICloud()
      .then((r) => {
        if (r.created || r.updated || r.removed) router.refresh();
      })
      .catch(() => {
        // The error is saved on the link and shown in Settings › iPhone contacts.
      });
  }, [router]);
  return null;
}
