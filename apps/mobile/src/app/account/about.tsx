import * as Application from "expo-application";
import { Stack } from "expo-router";
import { useEffect } from "react";
import {
  Linking,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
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
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { Rise } from "@/ui/rise";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import {
  metrics,
  radius,
  space,
  spring,
  TYPE_CAP,
  type,
  useTheme,
} from "@/ui/theme";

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
  const { fontScale } = useWindowDimensions();
  const townName =
    2 * type.callout.lineHeight * Math.min(fontScale, TYPE_CAP.callout);
  const external = <Icon name="arrowUpRight" size={18} color="textTertiary" />;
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
              style={[styles.town, { backgroundColor: colors.paper3 }]}
              accessible
              accessibilityLabel={t(`town.${town}`)}
            >
              <Icon
                name="building"
                size={22}
                color="accentInk"
                weight="semibold"
              />
              <Text
                variant="callout"
                weight="600"
                align="center"
                numberOfLines={2}
                // One two-line box in every tile: a name that wraps ("Villa
                // Los Almácigos") no longer pushes its tile's first line
                // off the others'.
                style={{ height: townName }}
              >
                {t(`town.${town}`)}
              </Text>
            </View>
          ))}
        </View>
      </Rise>

      <Rise order={5}>
        <RowGroup>
          <Row
            title={t("website")}
            icon="globe"
            chevron={false}
            accessory={external}
            onPress={() => void Linking.openURL(SITE)}
            testID="about-website"
          />
          <Row
            title={ta("privacy")}
            icon="shieldCheck"
            chevron={false}
            accessory={external}
            onPress={() => void Linking.openURL(`${SITE}/privacy`)}
            testID="about-privacy"
          />
          {SOURCE_URL ? (
            <Row
              title={t("source")}
              icon="code"
              chevron={false}
              accessory={external}
              onPress={() => void Linking.openURL(SOURCE_URL)}
              testID="about-source"
            />
          ) : null}
        </RowGroup>
      </Rise>

      <Rise order={6}>
        <GroupHeader title={t("credits")} first />
        <RowGroup>
          <Row
            title={t("maps")}
            subtitle={
              usesGoogleMaps() ? t("mapsCredit") : t("mapsCreditNative")
            }
            icon="map"
          />
          <Row
            title={t("placeData")}
            subtitle={t("placeDataCredit")}
            icon="fileText"
            chevron={false}
            accessory={external}
            onPress={() => void Linking.openURL(PLACE_DATA_SOURCE)}
            testID="about-place-data"
          />
          <Row
            title={t("welcomePhoto")}
            subtitle={t("welcomePhotoCredit")}
            icon="image"
            chevron={false}
            accessory={external}
            onPress={() => void Linking.openURL(WELCOME_PHOTO_SOURCE)}
            testID="about-photo"
          />
          <Row
            title={t("license")}
            chip={{ label: t("licenseName") }}
            icon="scale"
          />
        </RowGroup>
      </Rise>

      <View style={styles.contest}>
        <Icon name="trophy" size={18} color="textSecondary" />
        <Text variant="callout" tone="secondary" style={styles.contestText}>
          {t("contest")}
        </Text>
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.md,
    paddingBottom: space.xxl,
  },
  hero: { alignItems: "center", gap: space.sm, paddingVertical: space.lg },
  towns: { flexDirection: "row", gap: space.sm },
  town: {
    flex: 1,
    flexBasis: 0,
    minWidth: 0,
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.md,
    paddingHorizontal: space.sm,
    borderRadius: radius.card,
    borderCurve: "continuous",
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
