/** Browser side of the iPhone sync: calls the sync endpoint until a run is complete. */
import type { SyncResult } from "@/lib/icloudSync";

export async function syncICloud(onProgress?: (r: SyncResult) => void): Promise<SyncResult> {
  let last: SyncResult | null = null;
  for (let round = 0; round < 15; round++) {
    const res = await fetch("/api/icloud/sync", { method: "POST" });
    const json = (await res.json().catch(() => ({}))) as { result?: SyncResult; error?: string };
    if (json.error || !json.result) throw new Error(json.error || "Sync failed.");
    last = json.result;
    onProgress?.(last);
    if (last.done) return last;
  }
  return last!;
}
