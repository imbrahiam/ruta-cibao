import { useQueryClient } from "@tanstack/react-query";
import { useCallback, useState } from "react";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { transportProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { useToast } from "@/ui/toast";
import { askPhotoSource } from "./photo-strip";
import { pickPhoto, uploadPlacePhoto } from "./photos";

/**
 * Add a photo to a place that exists: sign in if needed, camera or library,
 * then the same reserve, upload and attach as any place photo. It goes to
 * review unless the person may publish it directly.
 */
export function useAddPlacePhoto(placeId: string | null | undefined) {
  const t = useTranslations("place");
  const tp = useTranslations("contribute.photos");
  const tc = useTranslations("common");
  const asMember = useMemberAction();
  const toast = useToast();
  const client = useQueryClient();
  const [busy, setBusy] = useState(false);

  const send = useCallback(
    async (source: "camera" | "library") => {
      if (!placeId) return;
      const picked = await pickPhoto(source);
      if (picked.status === "denied") {
        toast.show({
          title: tp("denied"),
          body: tp("deniedSettings"),
          tone: "info",
        });
        return;
      }
      if (picked.status !== "picked") return;
      setBusy(true);
      try {
        const status = await uploadPlacePhoto(placeId, picked.photo);
        toast.show(
          status === "published"
            ? { title: t("photoPublished") }
            : { title: t("photoSent"), body: t("photoSentBody") },
        );
        void client.invalidateQueries({
          queryKey: orpc.places.detail.key(),
        });
        void client.invalidateQueries({ queryKey: ["map", "places"] });
      } catch (error) {
        const problem = await transportProblem(error);
        toast.show(
          problem === "offline"
            ? { title: tc("offline"), body: tc("offlineBody"), tone: "error" }
            : problem === "serverDown"
              ? {
                  title: tc("serverDown"),
                  body: tc("serverDownBody"),
                  tone: "error",
                }
              : { title: t("photoFailed"), tone: "error" },
        );
      } finally {
        setBusy(false);
      }
    },
    [placeId, client, t, tc, tp, toast],
  );

  const add = useCallback(
    () =>
      asMember(() =>
        askPhotoSource(
          tp("add"),
          {
            camera: tp("camera"),
            library: tp("library"),
            cancel: tc("cancel"),
          },
          (source) => void send(source),
        ),
      ),
    [asMember, send, tc, tp],
  );

  return { add, busy };
}
