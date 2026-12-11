import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslations } from "use-intl";
import { useMe, useMemberAction } from "@/features/auth/session";
import { withOfflineFallback } from "@/features/offline/fallback";
import { offlinePlaceBySlug } from "@/features/offline/store";
import { api, orpc } from "@/lib/api";
import { useToast } from "@/ui/toast";

export function placeDetailOptions(slug: string) {
  return {
    queryKey: [...orpc.places.detail.queryKey({ input: { slug } })],
    networkMode: "always" as const,
    queryFn: withOfflineFallback(
      async () => ({
        ...(await api.places.detail({ slug })),
        offlineBusiness: null,
      }),
      async () => {
        const saved = await offlinePlaceBySlug(slug);
        return saved
          ? {
              ...saved,
              photos: [],
              trust: null,
              myVerdict: null,
              isMine: null,
              offlineBusiness: saved.business,
            }
          : null;
      },
    ),
  };
}

export function usePlaceDetail(slug: string) {
  return useQuery(placeDetailOptions(slug));
}

export type PlaceInfo = ReturnType<typeof usePlaceDetail>["data"];

export function usePlaceBusiness(placeId: string, place: PlaceInfo) {
  return useQuery({
    ...orpc.businesses.claimState.queryOptions({ input: { placeId } }),
    enabled: Boolean(place) && !place?.savedCopyAt,
  }).data;
}

export function usePlaceSave({ id, slug }: { id: string; slug: string }) {
  const t = useTranslations();
  const { signedIn } = useMe();
  const asMember = useMemberAction();
  const toast = useToast();
  const client = useQueryClient();
  const saved = useQuery({
    ...orpc.places.saved.queryOptions(),
    enabled: signedIn,
    retry: false,
  });
  const toggle = useMutation(
    orpc.places.toggleSaved.mutationOptions({
      onSuccess: async (result) => {
        toast.show({
          title: t(result.saved ? "place.saved" : "place.unsaved"),
        });
        await client.invalidateQueries({ queryKey: orpc.places.saved.key() });
      },
      onError: () =>
        toast.show({ title: t("common.errorTitle"), tone: "error" }),
    }),
  );
  const committed =
    signedIn && (saved.data?.some((item) => item.slug === slug) ?? false);
  const selected =
    toggle.isPending && toggle.variables?.placeId === id
      ? toggle.variables.saved
      : committed;
  return {
    selected,
    toggle: () => {
      if (!id || toggle.isPending) return;
      asMember(() => toggle.mutate({ placeId: id, saved: !committed }));
    },
  };
}
