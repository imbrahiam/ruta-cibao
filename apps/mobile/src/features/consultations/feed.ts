import { useInfiniteQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { useHiddenTargets } from "@/features/safety/hidden-targets";
import { orpc } from "@/lib/api";
import type { ConsultationStatus } from "./status";

const PAGE_SIZE = 20;

/**
 * The feed, paged by the server's offset. The next offset counts the rows the
 * server read, including ones this person's blocks hide below, so a hidden
 * row never makes the next page repeat or skip.
 */
export function useConsultationFeed(status: ConsultationStatus | null) {
  const query = useInfiniteQuery(
    orpc.consultations.browse.infiniteOptions({
      input: (offset: number) => ({
        status: status ?? undefined,
        offset,
        limit: PAGE_SIZE,
      }),
      initialPageParam: 0,
      getNextPageParam: (last, _pages, lastOffset) => {
        const next = lastOffset + last.items.length;
        return last.items.length > 0 && next < last.total ? next : undefined;
      },
    }),
  );
  const hidden = useHiddenTargets();

  const items = useMemo(() => {
    const seen = new Set<string>();
    const rows = [];
    for (const page of query.data?.pages ?? []) {
      for (const item of page.items) {
        if (seen.has(item.id) || hidden.consultations.has(item.slug)) continue;
        seen.add(item.id);
        rows.push(item);
      }
    }
    return rows;
  }, [query.data, hidden.consultations]);

  return { ...query, items };
}

export type FeedItem = ReturnType<typeof useConsultationFeed>["items"][number];
