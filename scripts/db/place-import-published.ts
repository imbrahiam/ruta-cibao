/**
 * What a place import does once its rows are written, so the apps see them.
 *
 * A moderator's approval drops the map caches and rebuilds the offline copy.
 * An import writes rows directly, so it has to ask for both itself; otherwise
 * the map keeps serving the old list until the caches expire, and phones keep
 * the old offline copy.
 */
import { db } from "@/db";
import { refreshPublicCaches } from "@/lib/web-cache";
import { scheduleOfflineSnapshotRebuild } from "@/modules/offline/snapshot";

export async function announcePlaceImport(): Promise<void> {
  await db.transaction((tx) => scheduleOfflineSnapshotRebuild(tx));
  // Best effort: on a server that is not running yet there is no cache to drop.
  const refreshed = await refreshPublicCaches();
  console.log(
    refreshed
      ? "map caches refreshed; offline copy queued for rebuild"
      : "offline copy queued for rebuild; the map caches refresh on their own within the hour",
  );
}
