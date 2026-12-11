import * as Network from "expo-network";
import type { ReactNode } from "react";
import {
  ActivityIndicator,
  type DimensionValue,
  Platform,
  type StyleProp,
  StyleSheet,
  View,
  type ViewStyle,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { PillButton } from "./button";
import { Icon, type IconName } from "./icon";
import { IconButton } from "./surfaces";
import { Text } from "./text";
import {
  curve,
  floating,
  type Palette,
  radius,
  space,
  timing,
  useTheme,
} from "./theme";

type StateTone = "neutral" | "offline" | "danger" | "warning";

/** Empty is friendly (pine), offline is quiet (grey), the server down is a warning, a failure is danger. */
const TILE: Record<StateTone, { fill: keyof Palette; ink: keyof Palette }> = {
  neutral: { fill: "brandSoft", ink: "accentInk" },
  offline: { fill: "paper3", ink: "textSecondary" },
  danger: { fill: "dangerSoft", ink: "dangerInk" },
  warning: { fill: "warningSoft", ink: "warningInk" },
};

type StateAction = { label: string; icon?: IconName; onPress: () => void };

type StateViewProps = {
  /** The state's glyph, on a soft tile. Without one, `info`. */
  icon?: IconName;
  title: string;
  /** One line of why. */
  body?: string;
  /** The one next step, as a real button. */
  action?: StateAction;
  /** The page's main way forward (signing in): a full pill instead of a tonal one. */
  prominent?: boolean;
  /** `neutral` for empty, `offline` for no internet, `warning` for the server down, `danger` for a failure. */
  tone?: StateTone;
  /** Space kept clear at the bottom (a tab bar, an action bar), so the centre is the visible area's. */
  inset?: number;
  testID?: string;
};

/**
 * Empty, offline or failed: a glyph on a soft tile, a title, a line of why and
 * one next step. It fills the free area it is given and centres itself, so
 * the list or page holding it needs `flexGrow: 1` on its content container.
 */
export function StateView({
  icon = "info",
  title,
  body,
  action,
  prominent = false,
  tone = "neutral",
  inset = 0,
  testID,
}: StateViewProps) {
  const { colors } = useTheme();
  const tile = TILE[tone];
  return (
    <View
      style={[styles.state, inset > 0 && { paddingBottom: space.xl + inset }]}
      accessible
      accessibilityRole="summary"
      testID={testID}
    >
      <View style={[styles.tile, { backgroundColor: colors[tile.fill] }]}>
        <Icon name={icon} size={28} color={tile.ink} weight="semibold" />
      </View>
      <View style={styles.copy}>
        <Text variant="title3" align="center">
          {title}
        </Text>
        {body ? (
          <Text tone="secondary" align="center">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <View style={prominent ? styles.prominent : styles.outlined}>
          <PillButton
            label={action.label}
            icon={action.icon}
            onPress={action.onPress}
            kind={prominent ? "ink" : "tonal"}
            compact={!prominent}
            fill={prominent}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The loading beat when a step is submitting: a 36 pt segmented ring in grey. */
export function Spinner() {
  const { colors } = useTheme();
  return (
    <ActivityIndicator
      size={Platform.OS === "android" ? 36 : "large"}
      color={colors.textSecondary}
      accessibilityRole="progressbar"
    />
  );
}

/** The older name for `StateView`. */
export const EmptyState = StateView;

type ErrorStateProps = {
  /** The failure; a transport failure reads as offline or as the server down. */
  error?: unknown;
  /** The caller already knows the request never got an answer. */
  offline?: boolean;
  onRetry?: () => void;
  /**
   * `fill` centres in the free area; `banner` is one compact floating row (the
   * map); `inline` is a left-aligned block directly under a screen's header.
   */
  layout?: "fill" | "banner" | "inline";
  /** A way forward other than retrying. */
  action?: StateAction;
  /** Names what failed, replacing the generic title. */
  title?: string;
};

/**
 * A failed load, worded for what really happened. "Sin conexión" only when the
 * phone itself has no internet; a request that got no answer while the phone
 * is online means Ruta Cibao is down ("No es tu teléfono"); anything else is a
 * plain failure. One way forward: retry, or the given action.
 */
export function ErrorStateView({
  error,
  offline = false,
  onRetry,
  layout = "fill",
  action,
  title: titleOverride,
}: ErrorStateProps) {
  const t = useTranslations("common");
  const network = Network.useNetworkState();
  const unanswered = offline || (error !== undefined && isNetworkError(error));
  const kind =
    network.isInternetReachable === false
      ? "offline"
      : unanswered
        ? "serverDown"
        : "failed";
  const look: Record<
    typeof kind,
    { icon: IconName; tone: StateTone; title: string; body?: string }
  > = {
    offline: {
      icon: "wifiOff",
      tone: "offline",
      title: t("offline"),
      body: t("offlineBody"),
    },
    serverDown: {
      icon: "cloudAlert",
      tone: "warning",
      title: t("serverDown"),
      body: t("serverDownBody"),
    },
    failed: { icon: "alertCircle", tone: "danger", title: t("errorTitle") },
  };
  const state = { ...look[kind], title: titleOverride ?? look[kind].title };
  const next =
    action ??
    (onRetry
      ? { label: t("retry"), icon: "rotate" as const, onPress: onRetry }
      : undefined);
  if (layout === "banner") {
    // One line of what failed and, under a screen's own title, one short line
    // of why; the long explanation is for the full-page states.
    return (
      <StateBanner
        {...state}
        body={titleOverride ? look[kind].title : undefined}
        action={next}
      />
    );
  }
  if (layout === "inline") {
    return <StateInline {...state} action={next} />;
  }
  return (
    <StateView
      icon={state.icon}
      tone={state.tone}
      title={state.title}
      body={state.body}
      action={next}
    />
  );
}

/** A failure to read and act on: left-aligned under the header, banner anatomy without the card. */
function StateInline({
  icon,
  tone,
  title,
  body,
  action,
}: {
  icon: IconName;
  tone: StateTone;
  title: string;
  body?: string;
  action?: StateAction;
}) {
  const { colors } = useTheme();
  const tile = TILE[tone];
  return (
    <View accessibilityRole="alert" style={styles.inline}>
      <View style={[styles.inlineTile, { backgroundColor: colors[tile.fill] }]}>
        <Icon name={icon} size={22} color={tile.ink} weight="semibold" />
      </View>
      <View style={styles.inlineCopy}>
        <Text variant="heading">{title}</Text>
        {body ? (
          <Text variant="callout" tone="secondary">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <PillButton
          label={action.label}
          icon={action.icon}
          onPress={action.onPress}
          kind="tonal"
          compact
          fill={false}
        />
      ) : null}
    </View>
  );
}

/** A state as one floating row: tile, words, and the way forward on the right. */
function StateBanner({
  icon,
  tone,
  title,
  body,
  action,
}: {
  icon: IconName;
  tone: StateTone;
  title: string;
  body?: string;
  action?: StateAction;
}) {
  const { colors, scheme } = useTheme();
  const tile = TILE[tone];
  return (
    <View
      accessibilityRole="alert"
      style={[
        styles.banner,
        floating(scheme),
        { backgroundColor: colors.card },
      ]}
    >
      <View style={[styles.bannerTile, { backgroundColor: colors[tile.fill] }]}>
        <Icon name={icon} size={20} color={tile.ink} weight="semibold" />
      </View>
      <View style={styles.bannerCopy}>
        <Text
          variant="bodyStrong"
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.85}
        >
          {title}
        </Text>
        {body ? (
          <Text variant="callout" tone="secondary" numberOfLines={1}>
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <IconButton
          icon={action.icon ?? "rotate"}
          label={action.label}
          onPress={action.onPress}
          variant="tinted"
        />
      ) : null}
    </View>
  );
}

/**
 * The first real content after a skeleton fades in (180 ms) instead of
 * replacing it in one frame. It plays once, on mount: a refetch that keeps the
 * content mounted never fades it again. Wrap only the loaded branch; pass
 * `style={{ flexGrow: 1 }}` when the content must fill (a `StateView`).
 */
export function Reveal({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<ViewStyle>;
}) {
  const reduced = useReducedMotion();
  return (
    <Animated.View
      style={[
        style,
        {
          animationName: { from: { opacity: 0 }, to: { opacity: 1 } },
          animationDuration: reduced ? timing.fast : 180,
          animationTimingFunction: curve.out,
        },
      ]}
    >
      {children}
    </Animated.View>
  );
}

type SkeletonProps = {
  width?: DimensionValue;
  height?: number;
  rounded?: number;
};

/**
 * Placeholder while content loads, shaped like what is coming: a quiet slab
 * with a soft highlight sweeping across. Static when the system asks for
 * reduced motion. Hidden from screen readers; the screen announces loading.
 */
export function Skeleton({
  width = "100%",
  height = 16,
  rounded = radius.sm,
}: SkeletonProps) {
  const { colors, scheme } = useTheme();
  const reduced = useReducedMotion();
  const sheen =
    scheme === "dark"
      ? "rgba(255, 255, 255, 0.07)"
      : "rgba(255, 255, 255, 0.6)";
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={{
        width,
        height,
        borderRadius: rounded,
        backgroundColor: colors.paper3,
        overflow: "hidden",
      }}
    >
      {reduced ? null : (
        <Animated.View
          style={[
            styles.sheen,
            {
              experimental_backgroundImage: `linear-gradient(90deg, rgba(255,255,255,0), ${sheen}, rgba(255,255,255,0))`,
              animationName: {
                from: { transform: [{ translateX: "-100%" }] },
                to: { transform: [{ translateX: "270%" }] },
              },
              animationDuration: "1300ms",
              animationIterationCount: "infinite",
              animationTimingFunction: "ease-in-out",
            },
          ]}
        />
      )}
    </View>
  );
}

/**
 * A run of text in a loading layout, with the real line height around the
 * bar so the content that replaces it does not shift the page.
 */
export function SkeletonLine({
  width = "60%",
  lineHeight = 22,
  barHeight = 13,
}: {
  width?: DimensionValue;
  lineHeight?: number;
  barHeight?: number;
}) {
  return (
    <View style={{ height: lineHeight, justifyContent: "center" }}>
      <Skeleton width={width} height={barHeight} rounded={barHeight / 2} />
    </View>
  );
}

const styles = StyleSheet.create({
  state: {
    flexGrow: 1,
    alignItems: "center",
    justifyContent: "center",
    padding: space.xl,
    gap: 14,
  },
  tile: {
    width: 64,
    height: 64,
    borderRadius: 20,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  copy: { gap: 6, alignItems: "center", maxWidth: 320 },
  prominent: {
    alignSelf: "stretch",
    maxWidth: 300,
    width: "100%",
    marginTop: 6,
  },
  outlined: { marginTop: 4 },
  banner: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    padding: 12,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  inline: {
    alignItems: "flex-start",
    gap: space.sm + 2,
    paddingTop: space.lg,
  },
  inlineTile: {
    width: 44,
    height: 44,
    borderRadius: 14,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  inlineCopy: { gap: 2, alignSelf: "stretch" },
  bannerTile: {
    width: 40,
    height: 40,
    borderRadius: 12,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  bannerCopy: { flex: 1, gap: 2 },
  sheen: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "40%",
  },
});
