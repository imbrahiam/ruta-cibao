/**
 * What each queue actually does.
 *
 * One table, used by two callers: the worker binds every entry to pg-boss, and
 * `dispatch` runs one directly when there is no worker. That is the point of
 * keeping them here rather than inside the worker script — "the queue is off"
 * has to mean "this happens on the request instead", not "this never happens",
 * and two copies of the same logic would drift the first time one was edited.
 *
 * Handlers take ids and return a summary. Nothing here reads a request, a
 * session or a viewer: a job runs minutes later, on another machine, with no
 * one waiting, and anything that needs to know who asked has already been
 * decided by the service that queued it.
 */

import { db } from "@/db";
import { clearExpiredIdempotencyKeys } from "@/lib/idempotency";
import { checkNativePushReceipts } from "@/lib/push";
import { clearExpiredRateLimits } from "@/lib/rate-limit";
import { clearExpiredRealtimeEvents } from "@/lib/realtime";
import { clearExpiredStaffSessionVerifications } from "@/modules/access/staff-session";
import { runAccountDeletion } from "@/modules/account/deletion";
import { cleanupConsultationPhotoUploads } from "@/modules/consultations/photos";
import { deliverNotification } from "@/modules/notifications/notify";
import { buildOfflineSnapshot } from "@/modules/offline/snapshot";
import { cleanupPhotoUploads } from "@/modules/places/photos";
import { renderWeeklyReportPdf } from "@/modules/reports/render-pdf";
import { buildWeeklyReports } from "@/modules/reports/weekly";
import { expireTrafficReports } from "@/modules/traffic/expire";
import { notifyNearbyOfTraffic } from "@/modules/traffic/notify-nearby";
import { type JobPayloads, jobPayload, QUEUES, type QueueName } from "./queues";

type Handlers = {
  [Q in QueueName]: (data: JobPayloads[Q]) => Promise<unknown>;
};

const handlers: Handlers = {
  [QUEUES.trafficNotifyNearby]: ({ reportId }) =>
    notifyNearbyOfTraffic(reportId),

  [QUEUES.trafficExpire]: () => expireTrafficReports(),

  [QUEUES.reportsWeekly]: ({ periodStart, municipalityId }) =>
    buildWeeklyReports(
      undefined,
      periodStart ? new Date(periodStart) : undefined,
      municipalityId,
    ),

  [QUEUES.reportsRender]: ({ reportId }) => renderWeeklyReportPdf(reportId),

  /**
   * Three sweeps, one job. They are all "drop rows past their expiry", they
   * all run on the same cadence, and separating them would mean three
   * schedules to explain in the runbook for no operational difference.
   */
  [QUEUES.platformCleanup]: async () => {
    const [
      realtime,
      idempotency,
      rateLimits,
      photoUploads,
      staffSessions,
      consultationPhotoUploads,
    ] = await Promise.all([
      clearExpiredRealtimeEvents(),
      clearExpiredIdempotencyKeys(),
      clearExpiredRateLimits(),
      cleanupPhotoUploads(db),
      clearExpiredStaffSessionVerifications(db),
      cleanupConsultationPhotoUploads(db),
    ]);
    return {
      realtime,
      idempotency,
      rateLimits,
      photoUploads,
      staffSessions,
      consultationPhotoUploads,
    };
  },

  [QUEUES.notificationDeliver]: (input) => deliverNotification(input),
  [QUEUES.nativePushReceipts]: () => checkNativePushReceipts(),
  [QUEUES.accountDeletion]: ({ deletionId }) => runAccountDeletion(deletionId),
  [QUEUES.offlineSnapshot]: () => buildOfflineSnapshot(),
};

export function runJob<Q extends QueueName>(
  queue: Q,
  data: JobPayloads[Q] | null | undefined,
): Promise<unknown> {
  return handlers[queue](jobPayload<Q>(data));
}
