/**
 * What a place import does once its rows are written, so the apps see them.
 *
 * A moderator's approval drops the map caches and rebuilds the offline copy.
 * An import writes rows directly, so it has to ask for both itself; otherwise
 * the map keeps serving the old list until the caches expire, and phones keep
 * the old offline copy.
 */
import { db } from "@/db";
import { enqueueJob } from "@/lib/jobs/outbox";
import { QUEUES } from "@/lib/jobs/queues";
import { refreshPublicCaches } from "@/lib/web-cache";

export async function announcePlaceImport(): Promise<void> {
  // Queued directly rather than through the offline module: that one builds the copy too, and
  // would bring the image library into scripts that run in an image without it.
  await db.transaction((tx) => enqueueJob(tx, QUEUES.offlineSnapshot, {}));
  // Best effort: on a server that is not running yet there is no cache to drop.
  const refreshed = await refreshPublicCaches();
  console.log(
    refreshed
      ? "map caches refreshed; offline copy queued for rebuild"
      : "offline copy queued for rebuild; the map caches refresh on their own within the hour",
  );
}
