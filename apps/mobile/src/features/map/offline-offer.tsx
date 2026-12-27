import { router } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { StyleSheet } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useReducedMotion,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useOfflineStatus } from "@/features/offline/store";
import { Notice } from "@/ui/states";
import { space, timing } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const KEY = "map.offlineOffer.dismissed";

function wasDismissed() {
  try {
    return Storage.getItemSync(KEY) === "1";
  } catch {
    return false; // expected: storage unavailable; the offer shows again.
  }
}

/**
 * A one-time offer floating over the bottom of the map: keep a copy of the
 * province for places without signal. Only while no copy is kept, and only
 * when it makes sense: at once when the signal is gone (the moment it is
 * missed), otherwise at a `calm` moment, never over a first look or a pan.
 * On Wi-Fi "Guardar" saves it here; on mobile data it opens the offline
 * screen, which asks about the data first. A kept copy, that screen, or the
 * X puts it away for good; a failed save keeps it up to try again, and
 * without signal "Guardar" only opens that screen and the offer stays. Until then it comes back on every visit. It reports
 * its height (0 when hidden): the map counts it as chrome, so its controls
 * ride above it and no reveal lands a pin under it.
 */
export function OfflineOffer({
  visible,
  calm,
  bottom,
  onHeight,
}: {
  visible: boolean;
  /** The map has been still a while: the offer may interrupt. */
  calm: boolean;
  /** Its bottom edge, from the bottom of the map. */
  bottom: number;
  onHeight: (height: number) => void;
}) {
  const t = useTranslations();
  const toast = useToast();
  const offline = useOfflineStatus();
  const reduced = useReducedMotion();
  const [dismissed, setDismissed] = useState(wasDismissed);
  const [saving, setSaving] = useState(false);
  const shown =
    visible &&
    !dismissed &&
    !offline.loading &&
    !offline.ready &&
    !offline.downloading &&
    (offline.isOffline || calm);
  // A sheet opened mid-download hides the card (`visible`); the download
  // carries on, and the card comes back busy once the sheet is gone.
  const drawn = visible && (shown || saving);
  useEffect(() => {
    if (!drawn) onHeight(0);
  }, [drawn, onHeight]);

  const putAway = () => {
    setDismissed(true);
    try {
      Storage.setItemSync(KEY, "1");
    } catch {
      // expected: storage unavailable; it stays away for this session.
    }
  };

  const save = () => {
    // Without signal nothing can be saved yet: the offline screen says so,
    // and the offer stays until a copy is kept or put away.
    if (offline.isOffline) {
      router.push("/account/offline");
      return;
    }
    if (offline.isMetered) {
      putAway();
      router.push("/account/offline");
      return;
    }
    // The card stays, busy, until the copy is kept; a failure leaves it up
    // to try again instead of losing the offer for good.
    setSaving(true);
    void offline
      .download()
      .then(() => {
        putAway();
        toast.show({ title: t("offline.downloadedToast") });
      })
      .catch(() => toast.show({ title: t("common.errorTitle"), tone: "error" }))
      .finally(() => setSaving(false));
  };

  if (!drawn) return null;

  return (
    <Animated.View
      entering={reduced ? undefined : FadeIn.duration(180)}
      exiting={reduced ? undefined : FadeOut.duration(timing.fast)}
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      style={[styles.banner, { bottom }]}
    >
      <Notice
        floating
        icon="cloudDownload"
        title={t("map.offlineOfferTitle")}
        body={t("map.offlineOffer")}
        action={{
          label: t("common.save"),
          onPress: save,
          haptic: "light",
          loading: saving,
          testID: "map-offline-save",
        }}
        onDismiss={saving ? undefined : putAway}
        testID="map-offline-offer"
      />
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: space.gutter,
    right: space.gutter,
  },
});
