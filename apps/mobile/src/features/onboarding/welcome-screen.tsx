import { Image } from "expo-image";
import { router, useFocusEffect, useLocalSearchParams } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  ScrollView,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewStyle,
} from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  useAnimatedRef,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { scheduleOnRN } from "react-native-worklets";
import { useTranslations } from "use-intl";
import { refreshLocationPermission } from "@/features/map/use-location-permission";
import { BrandMark } from "@/ui/brand";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  PillButton,
} from "@/ui/button";
import { Icon, type IconName } from "@/ui/icon";
import { releaseLaunchVeil } from "@/ui/launch-veil";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import {
  curve,
  metrics,
  motion,
  palettes,
  radius,
  space,
  timing,
  useLargeText,
  useTheme,
  withAlpha,
} from "@/ui/theme";
import { BeaconStage, beaconScale } from "./stages";
import {
  askForLocation,
  LOCATION_STEP,
  locationUndecided,
  saveProgress,
} from "./store";

const PAGES = ["province", "location"] as const;

/** Presa de Monción from the air. Licence and source in `assets/images/CREDITS.md`. */
const PHOTO = require("../../../assets/images/welcome-province.jpg");
const PHOTO_CREDIT = { author: "Albertduraan", license: "CC BY-SA 4.0" };
/** The photo takes at least the top 48 % of the window, and any height the rows leave. */
const PHOTO_SHARE = 0.48;
const MARK = 64;
/** Where the photo starts to fade into the page, as a share of its height. */
const FADE_START = 0.4;
/** The photo moves at half the pager's speed as the first page leaves. */
const PARALLAX = 0.5;

/** What the app is for, one row each. */
const ROWS = [
  { icon: "map", title: "exploreTitle", body: "exploreLine" },
  { icon: "landmark", title: "askTitle", body: "askBody" },
  { icon: "plus", title: "contributeTitle", body: "contributeBody" },
] as const satisfies readonly { icon: IconName; title: string; body: string }[];

const ENTRANCE = {
  from: {
    opacity: 0,
    transform: [{ translateY: motion.riseOffset }, { scale: 0.9 }],
  },
  to: { opacity: 1, transform: [{ translateY: 0 }, { scale: 1 }] },
};

/** Two segments, one per page, filled up to the current one. */
function Progress({ step }: { step: number }) {
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  return (
    <View
      style={styles.segments}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {PAGES.map((page, index) => (
        <View
          key={page}
          style={[styles.track, { backgroundColor: colors.paper3 }]}
        >
          <Animated.View
            style={{
              height: "100%",
              width: index <= step ? "100%" : "0%",
              backgroundColor: colors.accentInk,
              transitionProperty: "width",
              transitionDuration: reduced ? 0 : timing.slow,
              transitionTimingFunction: curve.out,
            }}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * A piece of a page that rises into place the first time its page comes into
 * view: scale 0.9 to 1 and 8 pt of travel, 40 ms after the piece before it.
 * Reduced motion: it is simply there.
 */
function Enter({
  order,
  play,
  style,
  children,
}: {
  order: number;
  play: boolean;
  style?: StyleProp<ViewStyle>;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={[
        style,
        reduced
          ? null
          : play
            ? {
                animationName: ENTRANCE,
                animationDuration: `${motion.rise.duration}ms`,
                animationDelay: `${order * motion.riseStagger}ms`,
                animationFillMode: "backwards",
                animationTimingFunction: curve.out,
              }
            : styles.waiting,
      ]}
    >
      {children}
    </Animated.View>
  );
}

/** Two controls in one place, cross-fading as the page changes. */
function Swap({
  shown,
  overlay = false,
  children,
}: {
  shown: boolean;
  overlay?: boolean;
  children: ReactNode;
}) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      pointerEvents={shown ? "auto" : "none"}
      accessibilityElementsHidden={!shown}
      importantForAccessibility={shown ? "auto" : "no-hide-descendants"}
      style={[
        overlay && StyleSheet.absoluteFill,
        {
          opacity: shown ? 1 : 0,
          transitionProperty: "opacity",
          transitionDuration: reduced ? 0 : timing.fast,
          transitionTimingFunction: curve.out,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

/**
 * First run, two pages: the province (a photo of it and what the app is for,
 * in three rows) and the location pre-prompt. Only the second asks the system
 * for anything, and only while the app is in use. Android back goes from the
 * second page to the first and never leaves the welcome unsaved.
 */
export function WelcomeScreen() {
  const t = useTranslations("onboarding");
  const common = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { width, height } = useWindowDimensions();
  const reduced = useReducedMotion();
  const largeText = useLargeText();
  const params = useLocalSearchParams<{ step?: string }>();
  const first = Math.min(
    Math.max(Number.parseInt(params.step ?? "0", 10) || 0, 0),
    PAGES.length - 1,
  );
  const pager = useAnimatedRef<Animated.ScrollView>();
  const [step, setStep] = useState(first);
  // Pages whose entrance has played, one bit per page.
  const [played, setPlayed] = useState(1 << first);
  const [working, setWorking] = useState(false);
  const [topRow, setTopRow] = useState(0);
  // The bar's real height: the location page's bar has two pills, and its
  // privacy line must end above the bar's fade, not under it.
  const [bar, setBar] = useState(0);
  const [photoBoxMeasured, setPhotoBox] = useState(0);
  // The room the location page leaves its art once the words are placed.
  const [stageRoom, setStageRoom] = useState(0);
  const shown = useRef(first);
  const latest = useRef(step);
  latest.current = step;

  const offset = useSharedValue(first * width);
  const nearest = useSharedValue(first);
  const seen = useSharedValue(1 << first);

  // The step changes at the halfway point of a swipe, and a page plays its
  // entrance as soon as any of it shows.
  const onScroll = useAnimatedScrollHandler(
    (event) => {
      const x = event.contentOffset.x;
      offset.value = x;
      if (width <= 0) return;
      const last = PAGES.length - 1;
      const page = Math.min(Math.max(x / width, 0), last);
      const index = Math.round(page);
      if (index !== nearest.value) {
        nearest.value = index;
        scheduleOnRN(setStep, index);
      }
      const visible = (1 << Math.floor(page)) | (1 << Math.ceil(page));
      if ((visible & ~seen.value) !== 0) {
        seen.value = seen.value | visible;
        scheduleOnRN(setPlayed, seen.value);
      }
    },
    [width],
  );

  const parallax = useAnimatedStyle(() => ({
    transform: [{ translateX: reduced ? 0 : offset.value * PARALLAX }],
  }));

  // Opens on the requested page, and keeps it in place if the width changes.
  useEffect(() => {
    pager.current?.scrollTo({ x: latest.current * width, animated: false });
  }, [pager, width]);

  useEffect(() => {
    if (shown.current !== step) void haptic("selection");
    shown.current = step;
  }, [step]);

  const goTo = useCallback(
    (next: number) => {
      setStep(next);
      pager.current?.scrollTo({ x: next * width, animated: !reduced });
    },
    [pager, width, reduced],
  );

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        () => {
          // The location page steps back to the first. The first page hands
          // back to the system (leaving the app), never skipping the welcome.
          if (latest.current === LOCATION_STEP) goTo(0);
          else BackHandler.exitApp();
          return true;
        },
      );
      return () => subscription.remove();
    }, [goTo]),
  );

  const release = () => releaseLaunchVeil("welcome");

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
      refreshLocationPermission();
    } finally {
      setWorking(false);
    }
    next();
  };

  const onLocation = step === LOCATION_STEP;
  const photoHeight = Math.round(height * PHOTO_SHARE);
  const photoBox = Math.max(photoBoxMeasured, photoHeight);
  const bottomSpace = Math.max(ACTION_BAR_SPACE + insets.bottom, bar);
  const hidden = (index: number) => ({
    accessibilityElementsHidden: index !== step,
    importantForAccessibility:
      index === step ? ("auto" as const) : ("no-hide-descendants" as const),
  });
  const plays = (index: number) => (played & (1 << index)) !== 0;

  return (
    <View
      style={[styles.screen, { backgroundColor: colors.page }]}
      // Starting on the location page there is no photo to wait for.
      onLayout={first === LOCATION_STEP ? release : undefined}
    >
      <Animated.ScrollView
        ref={pager}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        bounces={false}
        onScroll={onScroll}
        scrollEventThrottle={16}
        style={styles.pager}
      >
        <View style={[styles.page, { width }]} {...hidden(0)}>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{ flexGrow: 1, paddingBottom: bottomSpace }}
          >
            <View
              // At least its share of the window; on a tall phone it also
              // takes what the rows leave, so they sit over Continuar with
              // no empty band between.
              style={{ minHeight: photoHeight, flexGrow: 1 }}
              onLayout={(event) =>
                setPhotoBox(Math.round(event.nativeEvent.layout.height))
              }
            >
              <Animated.View
                style={[StyleSheet.absoluteFill, parallax]}
                accessibilityElementsHidden
                importantForAccessibility="no-hide-descendants"
              >
                <Image
                  source={PHOTO}
                  style={StyleSheet.absoluteFill}
                  contentFit="cover"
                  onDisplay={release}
                  onError={release}
                />
              </Animated.View>
              <View
                pointerEvents="none"
                style={[
                  StyleSheet.absoluteFill,
                  {
                    experimental_backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.page, 0)} ${FADE_START * 100}%, ${withAlpha(colors.page, 0.85)} 82%, ${colors.page} 100%)`,
                  },
                ]}
              />
              <View
                pointerEvents="none"
                style={[
                  styles.topScrim,
                  {
                    height: topRow,
                    experimental_backgroundImage: `linear-gradient(180deg, ${withAlpha(colors.page, 0.8)}, ${withAlpha(colors.page, 0)})`,
                  },
                ]}
              />
              <Enter
                order={1}
                play={plays(0)}
                style={[
                  styles.creditSlot,
                  {
                    bottom: Math.round(photoBox * (1 - FADE_START)) + space.sm,
                  },
                ]}
              >
                <Text variant="callout" numberOfLines={1} style={styles.credit}>
                  {t("photoCredit", PHOTO_CREDIT)}
                </Text>
              </Enter>
              <View style={[styles.column, styles.photoFoot]}>
                <Enter order={0} play={plays(0)} style={styles.markRow}>
                  <BrandMark size={MARK} />
                </Enter>
                <Enter order={1} play={plays(0)}>
                  <Text variant="headline" accessibilityRole="header">
                    {t("welcomeTitle")}
                  </Text>
                </Enter>
              </View>
            </View>
            <View style={[styles.column, styles.rows]}>
              {ROWS.map((row, index) => (
                <Enter
                  key={row.title}
                  order={index + 2}
                  play={plays(0)}
                  style={styles.row}
                >
                  <View
                    style={[
                      styles.tile,
                      { backgroundColor: colors.accentSoft },
                    ]}
                  >
                    <Icon name={row.icon} size={24} color="accent" />
                  </View>
                  <View style={styles.rowText} accessible>
                    <Text variant="heading">{t(row.title)}</Text>
                    <Text
                      variant="body"
                      tone="secondary"
                      numberOfLines={largeText ? undefined : 2}
                    >
                      {t(row.body)}
                    </Text>
                  </View>
                </Enter>
              ))}
            </View>
          </ScrollView>
        </View>

        <View style={[styles.page, { width }]} {...hidden(1)}>
          <ScrollView
            bounces={false}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={{
              flexGrow: 1,
              paddingTop: topRow,
              paddingBottom: bottomSpace,
            }}
          >
            {/* The words sit over the buttons, as on the first page; the art
                grows into the room above them instead of floating between
                empty bands. */}
            <View style={[styles.column, styles.location]}>
              <View
                style={styles.stageRoom}
                onLayout={(event) =>
                  setStageRoom(Math.round(event.nativeEvent.layout.height))
                }
              >
                <Enter order={0} play={plays(1)}>
                  <BeaconStage scale={beaconScale(stageRoom)} />
                </Enter>
              </View>
              <Enter order={1} play={plays(1)}>
                <Text
                  variant="headline"
                  align="center"
                  accessibilityRole="header"
                >
                  {t("locationTitle")}
                </Text>
              </Enter>
              <Enter order={2} play={plays(1)}>
                <Text variant="lead" style={styles.body}>
                  {t("locationBody")}
                </Text>
              </Enter>
              <Enter order={3} play={plays(1)} style={styles.footnote}>
                <Icon name="shieldCheck" size={20} color="accent" />
                <Text
                  variant="body"
                  tone="secondary"
                  style={styles.note}
                  textBreakStrategy="balanced"
                  lineBreakStrategyIOS="push-out"
                >
                  {t("locationPrivacy")}
                </Text>
              </Enter>
            </View>
          </ScrollView>
        </View>
      </Animated.ScrollView>

      <View
        style={[styles.top, { paddingTop: insets.top + space.sm }]}
        onLayout={(event) => setTopRow(event.nativeEvent.layout.height)}
      >
        <Progress step={step} />
        <View style={onLocation ? styles.skipGone : null}>
          <Swap shown={!onLocation}>
            <PillButton
              label={t("skip")}
              kind="quiet"
              compact
              fill={false}
              haptic="none"
              onPress={() => void skipToLocation()}
            />
          </Swap>
        </View>
      </View>

      <ActionBarHeightProvider value={setBar}>
        <ActionBar
          secondary={
            onLocation ? (
              <Animated.View
                entering={FadeIn.duration(timing.fast)}
                exiting={FadeOut.duration(timing.fast)}
              >
                <PillButton
                  label={t("notNow")}
                  kind="quiet"
                  haptic="none"
                  disabled={working}
                  onPress={next}
                />
              </Animated.View>
            ) : null
          }
        >
          <View>
            <Swap shown={!onLocation}>
              <PillButton
                label={common("continue")}
                icon="arrowRight"
                haptic="none"
                onPress={next}
              />
            </Swap>
            <Swap shown={onLocation} overlay>
              <PillButton
                label={t("allowLocation")}
                loading={working}
                haptic="none"
                onPress={() => void allowLocation()}
              />
            </Swap>
          </View>
        </ActionBar>
      </ActionBarHeightProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  pager: { flex: 1 },
  page: { overflow: "hidden" },
  top: {
    position: "absolute",
    top: 0,
    left: 0,
    right: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.gutter,
  },
  skipGone: { width: 0, overflow: "hidden", marginLeft: -space.md },
  segments: { flex: 1, flexDirection: "row", gap: space.sm },
  track: { flex: 1, height: 4, borderRadius: 2, overflow: "hidden" },
  topScrim: { position: "absolute", top: 0, left: 0, right: 0 },
  column: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    paddingHorizontal: space.gutter,
  },
  photoFoot: {
    flex: 1,
    justifyContent: "flex-end",
    gap: space.md,
    paddingBottom: space.sm,
  },
  markRow: { flexDirection: "row", alignItems: "flex-end" },
  creditSlot: {
    position: "absolute",
    right: space.gutter,
    left: space.gutter,
    alignItems: "flex-end",
  },
  credit: {
    flexShrink: 1,
    color: palettes.dark.text,
    backgroundColor: withAlpha(palettes.dark.background, 0.72),
    paddingHorizontal: space.sm + space.xs,
    paddingVertical: space.xs,
    borderRadius: radius.pill,
    overflow: "hidden",
  },
  rows: { gap: space.md, paddingTop: space.lg },
  row: { flexDirection: "row", alignItems: "center", gap: space.md },
  tile: {
    width: 48,
    height: 48,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  rowText: { flex: 1, gap: space.xxs },
  location: { flexGrow: 1, paddingVertical: space.lg, alignItems: "center" },
  stageRoom: {
    flexGrow: 1,
    alignSelf: "stretch",
    justifyContent: "center",
    marginBottom: space.lg,
  },
  body: { marginTop: space.md, textAlign: "center" },
  footnote: {
    justifyContent: "center",
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    marginTop: space.md,
  },
  note: { flexShrink: 1 },
  waiting: { opacity: 0 },
});
