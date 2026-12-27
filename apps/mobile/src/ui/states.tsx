import * as Network from "expo-network";
import { NavigationContext } from "expo-router/react-navigation";
import {
  type ComponentRef,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  ActivityIndicator,
  type DimensionValue,
  Platform,
  type StyleProp,
  StyleSheet,
  useWindowDimensions,
  View,
  type ViewProps,
  type ViewStyle,
} from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { isNetworkError } from "@/features/offline/fallback";
import { PillButton } from "./button";
import { Icon, type IconName } from "./icon";
import type { Haptic } from "./pressable";
import { NavButton } from "./surfaces";
import { Text } from "./text";
import {
  curve,
  floating,
  type Palette,
  radius,
  raised,
  space,
  timing,
  useLargeText,
  useTheme,
} from "./theme";
import { SheetTopContext } from "./window-insets";

type StateTone = "neutral" | "offline" | "danger" | "warning";

/** Empty is friendly (pine), offline is quiet (grey), the server down is a warning, a failure is danger. */
const TILE: Record<StateTone, { fill: keyof Palette; ink: keyof Palette }> = {
  neutral: { fill: "brandSoft", ink: "accentInk" },
  offline: { fill: "paper3", ink: "textSecondary" },
  danger: { fill: "dangerSoft", ink: "dangerInk" },
  warning: { fill: "warningSoft", ink: "warningInk" },
};

type StateAction = {
  label: string;
  icon?: IconName;
  onPress: () => void;
  testID?: string;
};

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
  /**
   * `screen` (the default) puts the block at the centre of the screen's
   * height; `area` keeps it at the centre of the area it is given, for a host
   * that has already sized that area to what is visible (the search above
   * the keyboard).
   */
  centre?: "screen" | "area";
  testID?: string;
};

/** How many frames a moving area is followed before it is placed anyway. */
const SETTLE_READS = 45;
/**
 * How many frames in a row must agree before the area counts as still: a
 * scroll view under a native header gets its content inset a few frames
 * after two frames already agree, and moves its content 20 pt then.
 */
const STILL_READS = 8;

/**
 * How far a block centred in its area must move to sit at the centre of the
 * screen instead: the area usually starts under a header, so its own centre
 * reads low. The move never takes the block outside its area, and the block
 * stays hidden until the area has stopped moving.
 */
function useScreenCentre(bottomInset: number, enabled: boolean) {
  const area = useRef<ComponentRef<typeof View>>(null);
  const { height: screen } = useWindowDimensions();
  // Inside a sheet the measure is from the sheet's top, not the window's.
  const sheetTop = useContext(SheetTopContext);
  const navigation = useContext(NavigationContext);
  const [block, setBlock] = useState(0);
  const [shift, setShift] = useState<number | null>(null);

  const frame = useRef<number | null>(null);
  /** Bumped by each measure and on unmount: an older read stops placing. */
  const generation = useRef(0);

  // Reads where the area is until it has stayed put for several frames: a
  // sheet or page still sliding in, or a scroll view still getting its
  // header's inset, reports where it is, not where it lands, and placing the
  // block from that would show it in one spot and then move it.
  const measure = useCallback(() => {
    if (frame.current !== null) cancelAnimationFrame(frame.current);
    generation.current += 1;
    const mine = generation.current;
    let last: number | null = null;
    let still = 0;
    let reads = 0;
    if (!enabled) {
      setShift(0);
      return;
    }
    const read = () => {
      frame.current = null;
      area.current?.measureInWindow((_x, y, _width, height) => {
        if (mine !== generation.current || !height || !block) return;
        reads += 1;
        still = last !== null && Math.abs(last - y) <= 0.5 ? still + 1 : 0;
        last = y;
        if (still < STILL_READS && reads < SETTLE_READS) {
          frame.current = requestAnimationFrame(read);
          return;
        }
        const free = height - bottomInset;
        const room = Math.max(0, (free - block) / 2 - space.md);
        const wanted = screen / 2 - (sheetTop + y + free / 2);
        setShift(Math.round(Math.max(-room, Math.min(room, wanted))));
      });
    };
    read();
  }, [block, bottomInset, enabled, screen, sheetTop]);

  useEffect(() => {
    measure();
    // Never left hidden if the measure gives no answer.
    const shown = setTimeout(() => setShift((current) => current ?? 0), 900);
    const off = navigation?.addListener?.("transitionEnd" as never, measure);
    return () => {
      clearTimeout(shown);
      off?.();
      generation.current += 1;
      if (frame.current !== null) cancelAnimationFrame(frame.current);
    };
  }, [measure, navigation]);

  return {
    area,
    onAreaLayout: measure,
    onBlockLayout: (height: number) => {
      if (Math.abs(height - block) > 0.5) setBlock(height);
    },
    /** Hidden until placed, so it never shows low and then jumps. */
    style: {
      opacity: shift === null ? 0 : 1,
      transform: [{ translateY: shift ?? 0 }],
    },
  };
}

/**
 * Empty, offline or failed: a glyph on a soft tile, a title, a line of why and
 * one next step. It fills the free area it is given (the list or page holding
 * it needs `flexGrow: 1` on its content container) and sits at the centre of
 * the screen's height, as far as that area allows.
 */
export function StateView({
  icon = "info",
  title,
  body,
  action,
  prominent = false,
  tone = "neutral",
  inset = 0,
  centre: within = "screen",
  testID,
}: StateViewProps) {
  const { colors } = useTheme();
  const tile = TILE[tone];
  const centre = useScreenCentre(inset, within === "screen");
  return (
    <View
      ref={centre.area}
      onLayout={centre.onAreaLayout}
      style={[styles.state, inset > 0 && { paddingBottom: space.xl + inset }]}
      testID={testID}
    >
      <View
        onLayout={(event) =>
          centre.onBlockLayout(event.nativeEvent.layout.height)
        }
        style={[styles.stateBlock, centre.style]}
        accessible
        accessibilityRole="summary"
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
              testID={action.testID}
            />
          </View>
        ) : null}
      </View>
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
  /** The caller already knows the device is offline: always the offline copy. */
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
  // The caller's own `offline` wins while the library has not decided yet.
  const kind =
    offline || network.isInternetReachable === false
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

/** A state as one floating row: the notice over live content, with the way forward on the right. */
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
  return (
    <Notice
      floating
      live="assertive"
      icon={icon}
      tone={tone}
      title={title}
      body={body}
      action={action}
    />
  );
}

export type NoticeTone = StateTone;

type NoticeProps = {
  /** The notice's glyph, on a 40 tile in the tone's wash. */
  icon: IconName;
  /** `neutral` for news and guidance and `offline` for a kept copy or no signal (both on the grey tile), `warning`, `danger`. */
  tone?: NoticeTone;
  /** A short semibold line, when the notice needs one. */
  title?: string;
  /** The sentence, in grey `callout`. */
  body?: string;
  /** One next step: a compact tonal pill under the words (on the right when `floating`). */
  action?: StateAction & {
    loading?: boolean;
    haptic?: Haptic;
    testID?: string;
  };
  /** A close button on the right, for a notice that can be put away. */
  onDismiss?: () => void;
  dismissLabel?: string;
  /**
   * Its surface: `card` on the page, `paper3` on a sheet or a card (the white
   * would vanish there; it stays the card colour in dark), `none` inside a
   * block that already has one.
   */
  fill?: "card" | "paper3" | "none";
  /** Over the map or live content: the floating card with its shadow, one row. */
  floating?: boolean;
  /** Read out when it appears or changes: `assertive` for a failure the person must hear. */
  live?: "polite" | "assertive";
  style?: StyleProp<ViewStyle>;
  onLayout?: ViewProps["onLayout"];
  testID?: string;
};

/**
 * The one notice of the app: a glyph on a 40 tile in its tone, an optional
 * semibold line, a grey sentence and at most one action. A kept copy, a note
 * under review, a privacy promise, a failure to retry, the map's offers: all
 * draw this, so a notice reads the same on every screen.
 */
export function Notice({
  icon,
  tone = "neutral",
  title,
  body,
  action,
  onDismiss,
  dismissLabel,
  fill = "card",
  floating: lifted = false,
  live,
  style,
  onLayout,
  testID,
}: NoticeProps) {
  const { colors, scheme } = useTheme();
  const tc = useTranslations("common");
  const large = useLargeText();
  // Floating is one row, unless large text would squeeze the words to a few
  // characters beside the controls: then the action goes under them.
  const row = lifted && !large;
  // A plain notice rests on the neutral grey; only a status tone tints its tile.
  const tile =
    tone === "neutral"
      ? { fill: "paper3" as const, ink: "text" as const }
      : TILE[tone];
  const soft = fill === "paper3" && scheme === "light";
  const surface =
    lifted || fill === "card"
      ? { backgroundColor: colors.card }
      : fill === "paper3"
        ? { backgroundColor: soft ? colors.paper3 : colors.card }
        : null;
  const button = action ? (
    <PillButton
      label={action.label}
      icon={action.icon}
      onPress={action.onPress}
      loading={action.loading}
      haptic={action.haptic}
      kind="tonal"
      compact
      fill={false}
      testID={action.testID}
    />
  ) : null;
  return (
    <View
      onLayout={onLayout}
      testID={testID}
      accessibilityRole={live === "assertive" ? "alert" : undefined}
      accessibilityLiveRegion={live}
      style={[
        styles.notice,
        surface && styles.noticeSurface,
        surface,
        lifted ? floating(scheme) : fill === "card" ? raised(scheme) : null,
        row && styles.noticeRow,
        style,
      ]}
    >
      <View
        style={[
          styles.noticeTile,
          {
            // A grey tile on the grey surface would vanish: it takes the card.
            backgroundColor:
              soft && tile.fill === "paper3" ? colors.card : colors[tile.fill],
          },
        ]}
      >
        <Icon name={icon} size={20} color={tile.ink} weight="semibold" />
      </View>
      <View style={styles.noticeCopy}>
        <View
          accessible
          accessibilityLabel={[title, body].filter(Boolean).join(". ")}
          style={styles.noticeWords}
        >
          {title ? (
            <Text variant="bodyStrong" numberOfLines={row ? 2 : undefined}>
              {title}
            </Text>
          ) : null}
          {body ? (
            <Text
              variant="callout"
              tone="secondary"
              numberOfLines={row ? 2 : undefined}
            >
              {body}
            </Text>
          ) : null}
        </View>
        {row ? null : button}
      </View>
      {row ? button : null}
      {onDismiss ? (
        <NavButton
          icon="close"
          label={dismissLabel ?? tc("close")}
          onPress={onDismiss}
          testID={testID ? `${testID}-dismiss` : undefined}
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
  },
  stateBlock: { alignSelf: "stretch", alignItems: "center", gap: 14 },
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
  notice: { flexDirection: "row", alignItems: "flex-start", gap: 12 },
  noticeSurface: {
    padding: 12,
    borderRadius: radius.card,
    borderCurve: "continuous",
  },
  noticeRow: { alignItems: "center" },
  noticeTile: {
    width: 40,
    height: 40,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  noticeCopy: {
    flex: 1,
    gap: space.sm,
    alignItems: "flex-start",
    minHeight: 40,
    justifyContent: "center",
  },
  noticeWords: { gap: 2, alignSelf: "stretch" },
  sheen: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "40%",
  },
});
