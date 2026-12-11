import { Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { usesGoogleMaps } from "@/features/map/basemap";
import { PillButton } from "@/ui/button";
import type { IconName } from "@/ui/icon";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

const SUMMARY_SECTIONS = [
  { section: "account", icon: "phone" },
  { section: "contributions", icon: "user" },
  { section: "location", icon: "pin" },
  { section: "photos", icon: "camera" },
  { section: "notifications", icon: "bell" },
  { section: "backups", icon: "hardDrive" },
] as const satisfies readonly { section: string; icon: IconName }[];

const DETAIL_SECTIONS = [
  ...SUMMARY_SECTIONS.map(({ section }) => section),
  "device",
  "providers",
] as const;

/** What the app keeps, why, and for how long — in plain words. */
export default function PrivacyScreen() {
  const t = useTranslations("privacy");
  const { colors } = useTheme();
  const [detailsVisible, setDetailsVisible] = useState(false);
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      <Text tone="secondary">{t("lede")}</Text>
      <RowGroup>
        {SUMMARY_SECTIONS.map(({ section, icon }) => (
          <Row
            key={section}
            icon={icon}
            title={t(`${section}.title`)}
            subtitle={t(`${section}.summary`)}
          />
        ))}
      </RowGroup>
      <PillButton
        label={t(detailsVisible ? "hideDetails" : "showDetails")}
        accessibilityHint={t(
          detailsVisible ? "hideDetailsHint" : "showDetailsHint",
        )}
        icon={detailsVisible ? "chevronUp" : "chevronDown"}
        kind="quiet"
        onPress={() => setDetailsVisible((visible) => !visible)}
      />
      {detailsVisible ? (
        <View>
          <GroupHeader title={t("detailsTitle")} first />
          <RowGroup>
            {DETAIL_SECTIONS.map((section) => (
              <View key={section} style={styles.entry}>
                <Text variant="bodyStrong">{t(`${section}.title`)}</Text>
                <Text variant="callout" tone="secondary">
                  {section === "providers" && !usesGoogleMaps()
                    ? t("providers.bodyNative")
                    : t(`${section}.body`)}
                </Text>
              </View>
            ))}
          </RowGroup>
        </View>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  entry: { padding: space.md, gap: space.xs },
  content: {
    padding: space.gutter,
    gap: space.lg,
    paddingBottom: space.xxl,
  },
});
