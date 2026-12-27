import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";

const INPUT = { limit: 50 } as const;

/** The signed-in person's notices; the header badge and the inbox share it. */
export function useNotices() {
  const { signedIn } = useMe();
  return useQuery({
    ...orpc.notifications.list.queryOptions({ input: INPUT }),
    enabled: signedIn,
  });
}

/** Marks one notice read, or all of them with no id, instantly on screen. */
export function useMarkRead() {
  const queryClient = useQueryClient();
  const key = orpc.notifications.list.queryKey({ input: INPUT });
  return useMutation(
    orpc.notifications.markRead.mutationOptions({
      onMutate: async ({ id }) => {
        await queryClient.cancelQueries({ queryKey: key });
        const previous = queryClient.getQueryData(key);
        if (previous) {
          const now = new Date().toISOString();
          const due = (item: (typeof previous.items)[number]) =>
            !item.readAt && (!id || item.id === id);
          queryClient.setQueryData(key, {
            unread: Math.max(
              0,
              previous.unread - previous.items.filter(due).length,
            ),
            items: previous.items.map((item) =>
              due(item) ? { ...item, readAt: now } : item,
            ),
          });
        }
        return { previous };
      },
      onError: (_error, _input, context) => {
        if (context?.previous) queryClient.setQueryData(key, context.previous);
      },
      onSettled: () => queryClient.invalidateQueries({ queryKey: key }),
    }),
  );
}
