import { type Href, router, Stack, useRoute } from "expo-router";
import { useNavigationState } from "expo-router/react-navigation";
import { useEffect, useMemo, useRef } from "react";
import { Platform, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ScrollEdge } from "./scroll-edge";
import { OVER_PHOTO } from "./surfaces";
import { Text } from "./text";
import { curve, space, TOUCH, timing, useTheme } from "./theme";

/** The row the system header (or Android's floating buttons) takes under the status bar. */
export const DETAIL_HEADER_ROW = 44;
/**
 * Android's floating buttons sit `space.xs` below the status bar and are a
 * 48 pt target: the band reaches past them, so nothing scrolls under a button.
 */
const ANDROID_BAND_ROW = TOUCH + space.xs * 2;

const BAND_FADE = 16;

/**
 * What a detail page that runs its picture, map or text under the status bar
 * adds once that has scrolled away: a solid page-coloured band under the
 * clock and the header buttons with a short fade below it, and the page's
 * title: in the iOS header, and on Android in the band between the floating
 * buttons. A page that cannot go back (the root of a modal
 * stack, a cold link) gets the system close where the back chevron would be,
 * which leaves for `fallback`.
 *
 * Only for screens whose native header is shown (`detailHeader()` in
 * `app/_layout.tsx`). The options it sets are memoised and never touch header
 * visibility, so a page opened over a modal never loops on them.
 */
export function DetailChrome({
  title,
  scrolled,
  covered = scrolled,
  height,
  fallback,
  overPhoto = false,
}: {
  title: string;
  scrolled: boolean;
  /**
   * Content has begun to pass under the bar: the band shows. A page that
   * opens on its own large title passes this as soon as it moves, so the
   * title never runs under the clock and the buttons, while `scrolled` (the
   * title has gone) still decides when the bar names the page.
   */
  covered?: boolean;
  /** The band's height; the status bar plus the header row by default. */
  height?: number;
  /** Where the close leaves to when nothing is beneath the page. */
  fallback: Href;
  /**
   * The header buttons sit on a photo until the page scrolls: iOS draws them
   * as dark glass with white glyphs in both colour schemes.
   */
  overPhoto?: boolean;
}) {
  const { colors, scheme } = useTheme();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const shownTitle = scrolled ? title : "";
  const light = overPhoto && !scrolled;
  // iOS 26 draws bar buttons in glass that picks its own light or dark look
  // from what is under it, and a tint alone does not change that: over a
  // bright sky the glass went pale and the glyphs dark. Forcing the bar's
  // interface style to dark (react-native-screens sets the navigation bar's
  // `overrideUserInterfaceStyle` on every header update) keeps every button
  // on the photo dark glass with a white glyph. The tint is set both ways:
  // a missing one falls back to the theme's pine, not the root's ink.
  const options = useMemo(
    () => ({
      title: shownTitle,
      headerTintColor: light ? OVER_PHOTO.glyph : colors.text,
      headerUserInterfaceStyle: light ? ("dark" as const) : scheme,
    }),
    [shownTitle, light, colors.text, scheme],
  );
  return (
    <>
      {Platform.OS === "ios" ? (
        <>
          <Stack.Screen options={options} />
          <DetailClose fallback={fallback} light={light} />
        </>
      ) : null}
      <Animated.View
        pointerEvents="none"
        style={[
          styles.band,
          {
            height:
              height ??
              insets.top +
                (Platform.OS === "android"
                  ? ANDROID_BAND_ROW
                  : DETAIL_HEADER_ROW),
            backgroundColor: colors.page,
            opacity: covered ? 1 : 0,
            transitionProperty: "opacity",
            transitionDuration: reduced ? 0 : timing.fast,
            transitionTimingFunction: curve.out,
          },
        ]}
      >
        {Platform.OS === "android" ? (
          <View style={[styles.title, { top: insets.top }]}>
            <Text variant="heading" numberOfLines={1} align="center">
              {title}
            </Text>
          </View>
        ) : null}
        <ScrollEdge visible height={BAND_FADE} />
      </Animated.View>
    </>
  );
}

/**
 * Leaves a detail page: back when anything is beneath it, otherwise (a cold
 * link with no anchor applied) to `fallback`, replacing the page.
 */
export function leaveDetail(fallback: Href) {
  if (router.canGoBack()) router.back();
  else router.replace(fallback);
}

/**
 * The iOS header's close for a detail page that cannot go back, in every
 * state of the page (loading and failed included). Nothing when it can: the
 * system back chevron is there.
 *
 * Read from this page's place in its own stack, and again whenever that
 * changes: `router.canGoBack()` read during the first render of a page pushed
 * from the map still answered for the screen beneath, so the page opened with
 * a close and swapped it for the chevron on its first scroll.
 */
export function DetailClose({
  fallback,
  light = false,
}: {
  fallback: Href;
  light?: boolean;
}) {
  const key = useRoute().key;
  const beneath = useNavigationState(
    (state) => state.routes.findIndex((route) => route.key === key) > 0,
  );
  if (Platform.OS !== "ios" || beneath) return null;
  return <HeaderClose onPress={() => leaveDetail(fallback)} light={light} />;
}

/**
 * The system close button in the iOS header's left slot: the same glass
 * object as the back chevron and the "…" menu, so it adapts over photos and
 * maps. Android pages keep their own floating buttons, so it draws nothing
 * there. Only in screens whose native header is already shown: a toolbar on
 * the left turns the header on.
 */
export function HeaderClose({
  onPress,
  light = false,
}: {
  onPress: () => void;
  /** A white glyph, for a button over a photo. */
  light?: boolean;
}) {
  const t = useTranslations("common");
  const label = t("close");
  const press = useRef(onPress);
  useEffect(() => {
    press.current = onPress;
  }, [onPress]);
  // One element for the screen's life: the toolbar re-applies its options
  // whenever its children change.
  const button = useMemo(
    () => (
      <Stack.Toolbar.Button
        icon="xmark"
        accessibilityLabel={label}
        onPress={() => press.current()}
      />
    ),
    [label],
  );
  if (Platform.OS !== "ios") return null;
  return (
    <Stack.Toolbar
      placement="left"
      tintColor={light ? OVER_PHOTO.glyph : undefined}
    >
      {button}
    </Stack.Toolbar>
  );
}

const styles = StyleSheet.create({
  band: { position: "absolute", top: 0, left: 0, right: 0 },
  title: {
    position: "absolute",
    left: 0,
    right: 0,
    height: ANDROID_BAND_ROW,
    justifyContent: "center",
    // Clear of the floating back and menu buttons on either side.
    paddingHorizontal: space.md + TOUCH + space.sm,
  },
});
