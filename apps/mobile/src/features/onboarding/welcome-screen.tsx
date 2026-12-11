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
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { curve, metrics, space, useTheme } from "@/ui/theme";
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

/** How far along the steps are: a slim bar that fills as you go. */
function Progress({ step }: { step: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View
      style={[styles.track, { backgroundColor: colors.paper3 }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      <Animated.View
        style={{
          height: "100%",
          borderRadius: 2,
          width: `${((step + 1) / SLIDES.length) * 100}%`,
          backgroundColor: colors.brand,
          transitionProperty: "width",
          transitionDuration: reduced ? 0 : 320,
          transitionTimingFunction: curve.out,
        }}
      />
    </View>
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
          backgroundColor: colors.page,
          paddingTop: insets.top,
        },
      ]}
    >
      <View style={styles.top}>
        <Progress step={step} />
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
              contentContainerStyle={[
                styles.slide,
                { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
              ]}
            >
              <View style={styles.column}>
                <View style={styles.stage}>
                  <Stage />
                </View>
                <Text variant="headline" accessibilityRole="header">
                  {t(`${id}Title`)}
                </Text>
                <Text variant="lead" style={styles.body}>
                  {t(id === "welcome" ? "exploreBody" : `${id}Body`)}
                </Text>
                {id === "location" ? (
                  <View style={styles.footnote}>
                    <Icon as={ShieldCheck} size={18} color="accent" />
                    <Text
                      variant="callout"
                      tone="secondary"
                      style={styles.note}
                    >
                      {t("locationPrivacy")}
                    </Text>
                  </View>
                ) : null}
              </View>
            </ScrollView>
          </View>
        ))}
      </ScrollView>

      <ActionBar
        secondary={
          onLocation ? (
            <PillButton
              label={t("notNow")}
              kind="quiet"
              haptic="none"
              disabled={working}
              onPress={next}
            />
          ) : null
        }
      >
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
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.gutter,
    paddingTop: 8,
  },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" },
  pager: { flex: 1 },
  slide: { flexGrow: 1, justifyContent: "center", alignItems: "center" },
  column: {
    width: "100%",
    maxWidth: metrics.form,
    paddingHorizontal: space.gutter,
    paddingVertical: space.lg,
  },
  stage: {
    alignItems: "flex-start",
    minHeight: 210,
    justifyContent: "center",
    marginBottom: space.lg,
  },
  body: { marginTop: space.md },
  footnote: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: 8,
    marginTop: space.md,
  },
  note: { flex: 1 },
});
