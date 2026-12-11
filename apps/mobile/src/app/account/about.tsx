import * as Application from "expo-application";
import { Stack } from "expo-router";
import { useEffect } from "react";
import { Linking, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { usesGoogleMaps } from "@/features/map/basemap";
import { BrandMark } from "@/ui/brand";
import { Icon } from "@/ui/icon";
import { ListRow, ListSection } from "@/ui/list";
import { Rise } from "@/ui/rise";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, spring, useTheme } from "@/ui/theme";

const SOURCE_URL = process.env.EXPO_PUBLIC_SOURCE_URL;
const SITE = "https://rutacibao.app";
const PLACE_DATA_SOURCE = "https://www.openstreetmap.org/copyright";
const TOWNS = ["sabaneta", "moncion", "almacigos"] as const;
/** The welcome's photo on Wikimedia Commons (see `assets/images/CREDITS.md`). */
const WELCOME_PHOTO_SOURCE =
  "https://commons.wikimedia.org/wiki/File:Presa_de_Monci%C3%B3n.jpg";

/** The mark settles with a spring; under Reduce Motion it only fades in. */
function SettlingMark() {
  const reduced = useReducedMotion();
  const settle = useSharedValue(0);
  useEffect(() => {
    settle.value = reduced
      ? withTiming(1, { duration: 200 })
      : withSpring(1, spring.pop);
  }, [reduced, settle]);
  const style = useAnimatedStyle(() => ({
    opacity: Math.min(1, settle.value * 1.4),
    transform: [{ scale: reduced ? 1 : 0.82 + 0.18 * settle.value }],
  }));
  return (
    <Animated.View style={style}>
      <BrandMark size={92} />
    </Animated.View>
  );
}

export default function AboutScreen() {
  const t = useTranslations("about");
  const ta = useTranslations("account");
  const { colors } = useTheme();
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
    >
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      <View style={styles.hero}>
        <SettlingMark />
        <Rise order={1}>
          <Text variant="largeTitle">{ta("about")}</Text>
        </Rise>
        <Rise order={2}>
          <Text tone="secondary" align="center">
            {t("tagline")}
          </Text>
        </Rise>
        <Rise order={3}>
          <StatusTag
            label={t("version", {
              version: Application.nativeApplicationVersion ?? "",
              build: Application.nativeBuildVersion ?? "",
            })}
          />
        </Rise>
      </View>

      <Rise order={4}>
        <View style={styles.towns}>
          {TOWNS.map((town) => (
            <View
              key={town}
              style={[styles.town, { backgroundColor: colors.brandSoft }]}
              accessible
              accessibilityLabel={t(`town.${town}`)}
            >
              <Icon name="building" size={22} color="accent" />
              <Text
                variant="callout"
                weight="600"
                align="center"
                numberOfLines={2}
              >
                {t(`town.${town}`)}
              </Text>
            </View>
          ))}
        </View>
      </Rise>

      <Rise order={5}>
        <ListSection>
          <ListRow
            title={t("website")}
            icon="globe"
            onPress={() => void Linking.openURL(SITE)}
          />
          <ListRow
            title={ta("privacy")}
            icon="shieldCheck"
            onPress={() => void Linking.openURL(`${SITE}/privacy`)}
          />
          <ListRow
            title={t("maps")}
            subtitle={
              usesGoogleMaps() ? t("mapsCredit") : t("mapsCreditNative")
            }
            icon="map"
          />
          <ListRow
            title={t("placeData")}
            subtitle={t("placeDataCredit")}
            icon="fileText"
            onPress={() => void Linking.openURL(PLACE_DATA_SOURCE)}
          />
          <ListRow
            title={t("welcomePhoto")}
            subtitle={t("welcomePhotoCredit")}
            icon="image"
            onPress={() => void Linking.openURL(WELCOME_PHOTO_SOURCE)}
          />
          <ListRow
            title={t("license")}
            chip={{ label: t("licenseName") }}
            icon="scale"
          />
          {SOURCE_URL ? (
            <ListRow
              title={t("source")}
              icon="code"
              onPress={() => void Linking.openURL(SOURCE_URL)}
            />
          ) : null}
        </ListSection>
      </Rise>

      <View style={styles.contest}>
        <Icon name="trophy" size={18} color="textTertiary" />
        <Text variant="callout" tone="tertiary" style={styles.contestText}>
          {t("contest")}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.gutter, gap: space.md, paddingBottom: space.xxl },
  hero: { alignItems: "center", gap: space.sm + 2, paddingVertical: space.lg },
  towns: { flexDirection: "row", gap: space.sm },
  town: {
    flex: 1,
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.card,
    borderCurve: "continuous",
    minHeight: 96,
  },
  contest: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "center",
    gap: space.sm,
    paddingTop: space.sm,
  },
  contestText: { flexShrink: 1 },
});
