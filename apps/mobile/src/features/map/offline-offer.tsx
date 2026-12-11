import { router } from "expo-router";
import Storage from "expo-sqlite/kv-store";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useOfflineStatus } from "@/features/offline/store";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { floating, radius, space, useTheme } from "@/ui/theme";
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
 * A one-time offer on the map, after it first loads from the network: keep a
 * copy of the province for places without signal. On Wi-Fi "Guardar" saves it
 * here; on mobile data it opens the offline screen, which asks about the data
 * first. Either answer, or the X, puts it away for good.
 */
export function OfflineOffer({ visible }: { visible: boolean }) {
  const t = useTranslations();
  const { colors, scheme } = useTheme();
  const toast = useToast();
  const offline = useOfflineStatus();
  const [dismissed, setDismissed] = useState(wasDismissed);

  if (
    !visible ||
    dismissed ||
    offline.loading ||
    offline.ready ||
    offline.downloading ||
    offline.isOffline
  )
    return null;

  const putAway = () => {
    setDismissed(true);
    try {
      Storage.setItemSync(KEY, "1");
    } catch {
      // expected: storage unavailable; it stays away for this session.
    }
  };

  const save = () => {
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
      style={[
        styles.banner,
        floating(scheme),
        { backgroundColor: colors.card },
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
      <Text variant="bodyStrong" numberOfLines={2} style={styles.copy}>
        {t("map.offlineOffer")}
      </Text>
      <PillButton
        label={t("common.save")}
        onPress={save}
        kind="tonal"
        compact
        fill={false}
        haptic="light"
      />
      <IconButton
        icon="close"
        label={t("common.close")}
        onPress={putAway}
        size={40}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
    marginHorizontal: space.gutter,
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
