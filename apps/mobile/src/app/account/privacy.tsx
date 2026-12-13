import { Stack } from "expo-router";
import { useState } from "react";
import { ScrollView, StyleSheet } from "react-native";
import { useTranslations } from "use-intl";
import { usesGoogleMaps } from "@/features/map/basemap";
import { PillButton } from "@/ui/button";
import type { IconName } from "@/ui/icon";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { Reveal } from "@/ui/states";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";

const SUMMARY_SECTIONS = [
  { section: "account", icon: "phone" },
  { section: "contributions", icon: "user" },
  { section: "location", icon: "pin" },
  { section: "photos", icon: "camera" },
  { section: "notifications", icon: "bell" },
  { section: "backups", icon: "hardDrive" },
] as const satisfies readonly { section: string; icon: IconName }[];

const DETAIL_SECTIONS = [
  ...SUMMARY_SECTIONS,
  { section: "device", icon: "smartphone" },
  { section: "providers", icon: "globe" },
] as const satisfies readonly { section: string; icon: IconName }[];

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
      <Text variant="lead" tone="secondary">
        {t("lede")}
      </Text>
      <RowGroup>
        {SUMMARY_SECTIONS.map(({ section, icon }) => (
          <Row
            key={section}
            icon={icon}
            title={t(`${section}.title`)}
            subtitle={t(`${section}.summary`)}
            subtitleLines={6}
            testID={`privacy-${section}`}
          />
        ))}
      </RowGroup>
      <PillButton
        label={t(detailsVisible ? "hideDetails" : "showDetails")}
        accessibilityHint={t(
          detailsVisible ? "hideDetailsHint" : "showDetailsHint",
        )}
        icon={detailsVisible ? "chevronUp" : "chevronDown"}
        kind="tonal"
        compact
        fill={false}
        testID="privacy-details"
        onPress={() => setDetailsVisible((visible) => !visible)}
      />
      {detailsVisible ? (
        <Reveal>
          <GroupHeader title={t("detailsTitle")} first />
          <RowGroup>
            {DETAIL_SECTIONS.map(({ section, icon }) => (
              <Row
                key={section}
                icon={icon}
                title={t(`${section}.title`)}
                subtitle={
                  section === "providers" && !usesGoogleMaps()
                    ? t("providers.bodyNative")
                    : t(`${section}.body`)
                }
                subtitleLines={30}
                testID={`privacy-detail-${section}`}
              />
            ))}
          </RowGroup>
        </Reveal>
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.lg,
    paddingBottom: space.xxl,
  },
});
