import { CircleAlert, type LucideIcon, WifiOff } from "lucide-react-native";
import { type DimensionValue, StyleSheet, View } from "react-native";
import Animated, { useReducedMotion } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { BrandMark } from "./brand";
import { PillButton } from "./button";
import { Icon } from "./icon";
import { Text } from "./text";
import { radius, space, useTheme } from "./theme";

export type StateViewProps = {
  /** The state's thin glyph. Without one the brand mark stands in. */
  icon?: LucideIcon;
  title: string;
  /** One line of why. */
  body?: string;
  /** The one next step, as a real button. */
  action?: { label: string; onPress: () => void };
  /** The page's main way forward (signing in): filled instead of outlined. */
  prominent?: boolean;
  /** A failure reads in danger ink. */
  tone?: "neutral" | "danger";
  testID?: string;
};

/**
 * Empty, offline or failed: one thin glyph, a title, a line of why and one
 * next step. Fills the space it is given and centres itself.
 */
export function StateView({
  icon,
  title,
  body,
  action,
  prominent = false,
  tone = "neutral",
  testID,
}: StateViewProps) {
  return (
    <View
      style={styles.state}
      accessible
      accessibilityRole="summary"
      testID={testID}
    >
      {icon ? (
        <Icon
          as={icon}
          size={32}
          strokeWidth={1.5}
          color={tone === "danger" ? "dangerInk" : "textTertiary"}
        />
      ) : (
        <BrandMark size={44} />
      )}
      <View style={styles.copy}>
        <Text variant="title" align="center">
          {title}
        </Text>
        {body ? (
          <Text tone="tertiary" align="center">
            {body}
          </Text>
        ) : null}
      </View>
      {action ? (
        <View style={prominent ? styles.prominent : styles.outlined}>
          <PillButton
            label={action.label}
            onPress={action.onPress}
            kind={prominent ? "ink" : "outline"}
            compact={!prominent}
            fill={prominent}
          />
        </View>
      ) : null}
    </View>
  );
}

/** The older name for `StateView`. */
export const EmptyState = StateView;

/**
 * A failed load. Offline reads differently from a failure: another glyph, the
 * catalogue's offline wording, and the same single way forward, retry.
 */
export function ErrorStateView({
  offline = false,
  onRetry,
}: {
  offline?: boolean;
  onRetry: () => void;
}) {
  const t = useTranslations("common");
  return (
    <StateView
      icon={offline ? WifiOff : CircleAlert}
      title={offline ? t("offline") : t("errorTitle")}
      body={offline ? t("offlineBody") : undefined}
      action={{ label: t("retry"), onPress: onRetry }}
    />
  );
}

export type SkeletonProps = {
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
        backgroundColor: colors.line,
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
  copy: { gap: 6, alignItems: "center", maxWidth: 320 },
  prominent: {
    alignSelf: "stretch",
    maxWidth: 300,
    width: "100%",
    marginTop: 6,
  },
  outlined: { marginTop: 4 },
  sheen: {
    position: "absolute",
    top: 0,
    bottom: 0,
    left: 0,
    width: "40%",
  },
});
