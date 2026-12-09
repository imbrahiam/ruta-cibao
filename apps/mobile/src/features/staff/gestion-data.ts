import { useQuery } from "@tanstack/react-query";
import { type ApiOutputs, api } from "@/lib/api";
import {
  QUEUE_LIMIT,
  queueOrder,
  type ReviewItem,
  reviewItems,
  sortNewest,
} from "./review";
import { staffCall } from "./staff-call";
import { stepUpReason } from "./step-up-store";

type Counts = ApiOutputs["moderation"]["counts"];
type WeeklyReport = ApiOutputs["reports"]["list"][number];

export type Desk = {
  counts: Counts;
  items: ReviewItem[];
  latestReport?: WeeklyReport;
};

export const staffCountsKey = (userId: string | null) =>
  ["staff", userId, "counts"] as const;

export function totalPending(counts: Counts): number {
  return queueOrder.reduce((total, queue) => total + counts[queue], 0);
}

export function useStaffPending(userId: string | null) {
  return useQuery({
    queryKey: staffCountsKey(userId),
    queryFn: () => api.moderation.counts(),
    select: totalPending,
    enabled: userId !== null,
    retry: false,
  });
}

export async function loadDesk(): Promise<Desk> {
  return staffCall(async () => {
    const counts = await api.moderation.counts();
    const pages = queueOrder
      .filter((queue) => counts[queue] > 0)
      .map(async (queue) => {
        const data = await api.moderation.queue({ queue, limit: QUEUE_LIMIT });
        return reviewItems(data).filter((item) => item.queue === queue);
      });
    const reports = api.reports.list({ limit: 8 }).catch((error) => {
      if (stepUpReason(error)) throw error;
      return [];
    });
    const [items, weekly] = await Promise.all([Promise.all(pages), reports]);
    const latestReport = weekly
      .filter((report) => report.status === "ready")
      .sort((a, b) => Date.parse(b.periodEnd) - Date.parse(a.periodEnd))[0];
    return { counts, items: sortNewest(items.flat()), latestReport };
  });
}
