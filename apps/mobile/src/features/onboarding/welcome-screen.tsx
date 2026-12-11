import { router, useLocalSearchParams } from "expo-router";
import { ArrowRight, ShieldCheck } from "lucide-react-native";
import { useEffect, useRef, useState } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  ScrollView,
  type ScrollViewInstance,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { curve, metrics, space, useTheme, withAlpha } from "@/ui/theme";
import {
  BeaconStage,
  CommunityStage,
  DiscoverStage,
  HelloStage,
} from "./stages";
import {
  askForLocation,
  LOCATION_STEP,
  locationUndecided,
  saveProgress,
} from "./store";

const SLIDES = [
  { id: "welcome", Stage: HelloStage },
  { id: "discover", Stage: DiscoverStage },
  { id: "community", Stage: CommunityStage },
  { id: "location", Stage: BeaconStage },
] as const;

function Pill({ current, past }: { current: boolean; past: boolean }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={{
        width: current ? 26 : 7,
        height: 7,
        borderRadius: 4,
        backgroundColor: current
          ? colors.brand
          : past
            ? withAlpha(colors.brand, 0.45)
            : colors.line,
        transitionProperty: ["width", "backgroundColor"],
        transitionDuration: reduced ? 0 : 320,
        transitionTimingFunction: curve.out,
      }}
    />
  );
}

/**
 * First run: four swipeable steps (the province, discovering it, the
 * ayuntamiento, location). Only the last one asks the system for anything,
 * and only while the app is in use. Notifications are asked after sign-in.
 */
export function WelcomeScreen() {
  const t = useTranslations("onboarding");
  const common = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const reduced = useReducedMotion();
  const params = useLocalSearchParams<{ step?: string }>();
  const first = Math.min(
    Math.max(Number.parseInt(params.step ?? "0", 10) || 0, 0),
    SLIDES.length - 1,
  );
  const pager = useRef<ScrollViewInstance>(null);
  const [step, setStep] = useState(first);
  const [working, setWorking] = useState(false);
  const shown = useRef(first);

  const latest = useRef(step);
  latest.current = step;

  // Opens on the requested step, and keeps the page in place if the width changes.
  useEffect(() => {
    pager.current?.scrollTo({ x: latest.current * width, animated: false });
  }, [width]);

  useEffect(() => {
    if (shown.current !== step) void haptic("selection");
    shown.current = step;
  }, [step]);

  const goTo = (next: number) => {
    setStep(next);
    pager.current?.scrollTo({ x: next * width, animated: !reduced });
  };

  const finish = () => {
    saveProgress({ welcomed: true });
    if (router.canGoBack()) router.back();
    else router.replace("/");
  };

  const next = () => {
    if (step === LOCATION_STEP) {
      saveProgress({ locationChoice: true });
      finish();
      return;
    }
    goTo(step + 1);
  };

  const skipToLocation = async () => {
    if (await locationUndecided()) {
      goTo(LOCATION_STEP);
    } else {
      saveProgress({ locationChoice: true });
      finish();
    }
  };

  const allowLocation = async () => {
    setWorking(true);
    try {
      await askForLocation();
    } finally {
      setWorking(false);
    }
    next();
  };

  const onSettle = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    const index = Math.round(event.nativeEvent.contentOffset.x / width);
    setStep(Math.min(Math.max(index, 0), SLIDES.length - 1));
  };

  const onLocation = step === LOCATION_STEP;
  return (
    <View
      style={[
        styles.screen,
        {
          backgroundColor: colors.background,
          paddingTop: insets.top,
          paddingBottom: Math.max(insets.bottom, 10),
        },
      ]}
    >
      <View style={styles.top}>
        <View
          style={styles.pills}
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
        >
          {SLIDES.map(({ id }, index) => (
            <Pill key={id} current={index === step} past={index < step} />
          ))}
        </View>
        {onLocation ? null : (
          <PillButton
            label={t("skip")}
            kind="quiet"
            compact
            fill={false}
            haptic="none"
            onPress={() => void skipToLocation()}
          />
        )}
      </View>

      <ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onMomentumScrollEnd={onSettle}
        style={styles.pager}
      >
        {SLIDES.map(({ id, Stage }, index) => (
          <View
            key={id}
            style={{ width }}
            accessibilityElementsHidden={index !== step}
            importantForAccessibility={
              index === step ? "auto" : "no-hide-descendants"
            }
          >
            <ScrollView
              alwaysBounceVertical={false}
              showsVerticalScrollIndicator={false}
              contentContainerStyle={styles.slide}
            >
              <View style={styles.column}>
                <View style={styles.stage}>
                  <Stage />
                </View>
                <Text variant="label" tone="accent" weight="600">
                  {t(`${id}Eyebrow`)}
                </Text>
                <Text
                  variant="display"
                  accessibilityRole="header"
                  style={styles.title}
                >
                  {t(`${id}Title`)}
                </Text>
                <Text tone="secondary" style={styles.body}>
                  {t(id === "welcome" ? "exploreBody" : `${id}Body`)}
                </Text>
                {id === "location" ? (
                  <View style={styles.footnote}>
                    <Icon as={ShieldCheck} size={16} color="brandDeep" />
                    <Text variant="callout" tone="tertiary" style={styles.note}>
                      {t("locationPrivacy")}
                    </Text>
                  </View>
                ) : null}
              </View>
            </ScrollView>
          </View>
        ))}
      </ScrollView>

      <View style={styles.controls}>
        <PillButton
          label={
            step === 0
              ? t("start")
              : onLocation
                ? t("allowLocation")
                : common("continue")
          }
          icon={onLocation ? undefined : ArrowRight}
          loading={working}
          haptic="none"
          onPress={() => (onLocation ? void allowLocation() : next())}
        />
        <View
          style={onLocation ? null : styles.hidden}
          pointerEvents={onLocation ? "auto" : "none"}
          accessibilityElementsHidden={!onLocation}
          importantForAccessibility={
            onLocation ? "auto" : "no-hide-descendants"
          }
        >
          <PillButton
            label={t("notNow")}
            kind="quiet"
            haptic="none"
            disabled={working}
            onPress={next}
          />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    minHeight: 48,
    paddingHorizontal: space.gutter,
    paddingTop: 8,
  },
  pills: { flexDirection: "row", alignItems: "center", gap: 6 },
  pager: { flex: 1 },
  slide: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  column: {
    width: "100%",
    maxWidth: metrics.form,
    paddingHorizontal: space.gutter,
    paddingVertical: space.lg,
  },
  stage: {
    alignItems: "center",
    minHeight: 210,
    justifyContent: "center",
    marginBottom: 20,
  },
  title: { marginTop: 8 },
  body: { marginTop: 10 },
  footnote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: 14,
  },
  note: { flex: 1 },
  controls: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    paddingHorizontal: space.gutter,
    paddingTop: 6,
    gap: 8,
  },
  hidden: { opacity: 0 },
});
