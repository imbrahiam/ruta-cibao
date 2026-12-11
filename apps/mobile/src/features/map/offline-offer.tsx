import { router } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useOfflineStatus } from "@/features/offline/store";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { NavButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { floating, radius, space, useLargeText, useTheme } from "@/ui/theme";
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
 * screen, which asks about the data first. Either answer, or the X, puts it
 * away for good; without signal "Guardar" only opens that screen and the
 * offer stays. Until then it comes back on every visit. It reports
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
  const { colors, scheme } = useTheme();
  const large = useLargeText();
  const toast = useToast();
  const offline = useOfflineStatus();
  const [dismissed, setDismissed] = useState(wasDismissed);
  const shown =
    visible &&
    !dismissed &&
    !offline.loading &&
    !offline.ready &&
    !offline.downloading &&
    (offline.isOffline || calm);
  useEffect(() => {
    if (!shown) onHeight(0);
  }, [shown, onHeight]);

  if (!shown) return null;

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
    putAway();
    if (offline.isMetered) {
      router.push("/account/offline");
      return;
    }
    void offline
      .download()
      .then(() => toast.show({ title: t("offline.downloadedToast") }))
      .catch(() =>
        toast.show({ title: t("common.errorTitle"), tone: "error" }),
      );
  };

  return (
    <View
      onLayout={(event) => onHeight(event.nativeEvent.layout.height)}
      style={[
        styles.banner,
        floating(scheme),
        { backgroundColor: colors.card, bottom },
      ]}
    >
      <View style={[styles.tile, { backgroundColor: colors.brandSoft }]}>
        <Icon
          name="cloudDownload"
          size={20}
          color="accentInk"
          weight="semibold"
        />
      </View>
      <Text
        variant="bodyStrong"
        numberOfLines={large ? 2 : 1}
        accessibilityLabel={t("map.offlineOffer")}
        style={styles.copy}
      >
        {t("map.offlineOfferTitle")}
      </Text>
      <PillButton
        label={t("common.save")}
        onPress={save}
        kind="tonal"
        compact
        fill={false}
        haptic="light"
      />
      <NavButton icon="close" label={t("common.close")} onPress={putAway} />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    position: "absolute",
    left: space.gutter,
    right: space.gutter,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    padding: space.sm,
    paddingLeft: 12,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  tile: {
    width: 40,
    height: 40,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { flex: 1 },
});
