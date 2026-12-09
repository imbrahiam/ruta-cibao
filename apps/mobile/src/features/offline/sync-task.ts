import * as BackgroundTask from "expo-background-task";
import * as TaskManager from "expo-task-manager";
import { reportError } from "@/lib/report-error";
import { flushOutbox } from "./outbox";

/**
 * Sends queued contributions while the app is closed. The system decides when
 * it runs (iOS BGTaskScheduler, Android WorkManager, roughly every 15 minutes
 * at best, and only with a connection). The session cookie is stored readable
 * after the first unlock, so the task runs signed in.
 *
 * `defineTask` must run at startup, so this module is imported by the root
 * listeners rather than by a screen.
 */
export const OFFLINE_SYNC_TASK = "do.rutacibao.offline-sync";

TaskManager.defineTask(OFFLINE_SYNC_TASK, async () => {
  try {
    await flushOutbox();
    return BackgroundTask.BackgroundTaskResult.Success;
  } catch (error) {
    reportError(error, "offline-sync-task");
    return BackgroundTask.BackgroundTaskResult.Failed;
  }
});

/** Asks the system to run the sync task periodically. Safe to call every launch. */
export async function registerOfflineSync(): Promise<void> {
  try {
    if (await TaskManager.isTaskRegisteredAsync(OFFLINE_SYNC_TASK)) return;
    await BackgroundTask.registerTaskAsync(OFFLINE_SYNC_TASK, {
      minimumInterval: 15,
    });
  } catch {
    // expected: background tasks are unavailable in a simulator or when the
    // person turned Background App Refresh off; the foreground loop still runs.
  }
}
