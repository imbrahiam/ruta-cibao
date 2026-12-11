import { Stack } from "expo-router";
import { ChevronDown, ChevronUp } from "lucide-react-native";
import { useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { GroupHeader, RowGroup } from "@/ui/list";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

const SUMMARY_SECTIONS = [
  "account",
  "contributions",
  "location",
  "photos",
  "notifications",
  "backups",
] as const;

const DETAIL_SECTIONS = [...SUMMARY_SECTIONS, "device", "providers"] as const;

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
        {SUMMARY_SECTIONS.map((section) => (
          <View key={section} style={styles.entry}>
            <Text variant="bodyStrong">{t(`${section}.title`)}</Text>
            <Text variant="callout" tone="secondary">
              {t(`${section}.summary`)}
            </Text>
          </View>
        ))}
      </RowGroup>
      <PillButton
        label={t(detailsVisible ? "hideDetails" : "showDetails")}
        accessibilityHint={t(
          detailsVisible ? "hideDetailsHint" : "showDetailsHint",
        )}
        icon={detailsVisible ? ChevronUp : ChevronDown}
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
                  {t(`${section}.body`)}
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
  content: { padding: space.md, gap: space.lg, paddingBottom: space.xxl },
});
