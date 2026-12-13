import { useMutation, useQueryClient } from "@tanstack/react-query";
import { useCallback } from "react";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { describeProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { haptic } from "@/ui/pressable";
import { useToast } from "@/ui/toast";

type Supportable = { id: string; supported: boolean; supportCount: number };

/** Whether cached data (a feed's pages, a list, a detail) shows this case. */
function showsCase(data: unknown, id: string): boolean {
  const value = data as {
    pages?: { items: Supportable[] }[];
    items?: Supportable[];
    id?: string;
  } | null;
  if (!value || typeof value !== "object") return false;
  if (Array.isArray(value.pages))
    return value.pages.some((page) => page.items.some((row) => row.id === id));
  if (Array.isArray(value.items))
    return value.items.some((row) => row.id === id);
  return value.id === id;
}

/** Applies a support state to every cached feed page, list and detail. */
function applySupport(
  data: unknown,
  id: string,
  supported: boolean,
  delta: number | { count: number },
): unknown {
  const next = (row: Supportable) =>
    typeof delta === "number"
      ? Math.max(0, row.supportCount + delta)
      : delta.count;
  const rows = (items: Supportable[]) =>
    items.map((row) =>
      row.id === id ? { ...row, supported, supportCount: next(row) } : row,
    );
  const value = data as {
    pages?: { items: Supportable[] }[];
    items?: Supportable[];
  } & Partial<Supportable>;
  if (!value || typeof value !== "object") return data;
  if (Array.isArray(value.pages))
    return {
      ...value,
      pages: value.pages.map((page) => ({ ...page, items: rows(page.items) })),
    };
  if (Array.isArray(value.items)) return { ...value, items: rows(value.items) };
  if (value.id === id && typeof value.supportCount === "number") {
    const row = value as Supportable;
    return { ...value, supported, supportCount: next(row) };
  }
  return data;
}

/**
 * Adds or withdraws your voice on a case from anywhere it is shown. The new
 * state lands at once in the feed and the detail and that tap alone is put
 * back if the request fails; the server's count replaces ours when it
 * answers. Signed out, it asks to sign in first. The tap that turns support on is the one haptic:
 * none for withdrawing, none when the server answers.
 */
export function useSupport() {
  const tc = useTranslations("common");
  const toast = useToast();
  const queryClient = useQueryClient();
  const asMember = useMemberAction();
  const key = orpc.consultations.key();

  const mutation = useMutation(
    orpc.consultations.support.mutationOptions({
      onMutate: async ({ consultationId, supported }) => {
        await queryClient.cancelQueries({ queryKey: key });
        queryClient.setQueriesData({ queryKey: key }, (data) =>
          applySupport(data, consultationId, supported, supported ? 1 : -1),
        );
      },
      onError: async (error, { consultationId, supported }) => {
        // Only this tap is undone: a snapshot from before it would also wipe
        // a later tap still in flight. With another tap on the same case
        // pending, that one decides; the refetch settles the count either way.
        const sameCase = queryClient.isMutating({
          mutationKey: orpc.consultations.support.mutationKey(),
          predicate: (other) =>
            (other.state.variables as { consultationId?: string } | undefined)
              ?.consultationId === consultationId,
        });
        if (sameCase <= 1) {
          queryClient.setQueriesData({ queryKey: key }, (data) =>
            applySupport(data, consultationId, !supported, supported ? -1 : 1),
          );
        }
        // Only what shows this case refetches: a blanket refetch landed
        // over taps on other cases still in flight.
        void queryClient.invalidateQueries({
          queryKey: key,
          predicate: (query) => showsCase(query.state.data, consultationId),
        });
        const copy = await describeProblem(error);
        toast.show({
          title: tc(copy.title),
          body: tc(copy.body),
          tone: "error",
        });
      },
      onSuccess: (result, input) => {
        queryClient.setQueriesData({ queryKey: key }, (data) =>
          applySupport(data, input.consultationId, result.supported, {
            count: result.supportCount,
          }),
        );
      },
    }),
  );

  const toggle = useCallback(
    (item: Supportable) =>
      asMember(() => {
        if (!item.supported) void haptic("light");
        mutation.mutate({
          consultationId: item.id,
          supported: !item.supported,
        });
      }),
    [asMember, mutation],
  );

  return { toggle, pending: mutation.isPending };
}
