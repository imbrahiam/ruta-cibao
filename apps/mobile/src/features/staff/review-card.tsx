import { Pressable, ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { useAgo, useShortAgo } from "@/i18n/ago";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { CoverPhoto, PhotoFallback } from "@/ui/cover-photo";
import { Icon, type IconName } from "@/ui/icon";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Skeleton, SkeletonLine } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, timing, useTheme } from "@/ui/theme";
import {
  type Decision,
  type Queue,
  type ReviewItem,
  requestLine,
  reviewActions,
  reviewStatus,
} from "./review";

const queueIcons: Record<Queue, IconName> = {
  places: "pin",
  reports: "clipboardCheck",
  photos: "image",
  claims: "store",
  traffic: "warning",
  contentReports: "shieldAlert",
  consultations: "message",
};

const actionIcons: Record<Decision["label"] | "respond", IconName> = {
  publish: "fileCheck",
  reject: "xCircle",
  resolve: "checkCircle",
  dismiss: "minusCircle",
  approve: "checkCircle",
  hide: "eyeOff",
  remove: "trash",
  removeTraffic: "trash",
  publishText: "fileCheck",
  hideText: "eyeOff",
  hideCase: "eyeOff",
  respond: "send",
};

const DESTRUCTIVE = new Set<Decision["label"]>([
  "reject",
  "hide",
  "remove",
  "removeTraffic",
  "hideText",
  "hideCase",
]);

/** Retirar, Rechazar and Ocultar are never the filled action of a card. */
export function isDestructive(label: string) {
  return (DESTRUCTIVE as ReadonlySet<string>).has(label);
}

/** Why the last decision on a card did not go through: the copy blames the right side. */
export type ReviewFailure = { problem: "offline" | "serverDown" | "other" };

const AVATAR = 48;

export function ReviewCard({
  item,
  expanded,
  onToggle,
  disabled,
  onDecide,
  onOpenThread,
  onOpenPhoto,
  failure,
  onRetry,
}: {
  item: ReviewItem;
  expanded: boolean;
  onToggle: () => void;
  disabled: boolean;
  onDecide: (decision: Decision) => void;
  onOpenThread: (slug: string) => void;
  onOpenPhoto: (photos: string[], index: number) => void;
  /** The last decision on this card did not go through. */
  failure?: ReviewFailure;
  onRetry: () => void;
}) {
  const t = useTranslations("gestion");
  const tp = useTranslations("place");
  const ago = useAgo();
  const shortAgo = useShortAgo();
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const reduced = useReducedMotion();
  const status = reviewStatus(item);
  const photos = [...new Set(item.photos)];
  const line = requestLine(item);
  const meta = typeof line === "string" ? line : t("requestedBy", line);
  const when = ago(item.createdAt);
  const whenShort = shortAgo(item.createdAt);
  const chevron = useAnimatedStyle(() => ({
    transform: [
      {
        rotate: withTiming(expanded ? "180deg" : "0deg", {
          duration: reduced ? 0 : timing.fast,
        }),
      },
    ],
  }));

  return (
    <View>
      <Pressable
        onPress={onToggle}
        accessibilityRole="button"
        accessibilityLabel={[item.title, meta, when].join(", ")}
        accessibilityState={{ expanded }}
        style={({ pressed }) => [
          styles.row,
          { backgroundColor: pressed ? colors.paper3 : "transparent" },
        ]}
      >
        {item.queue === "traffic" ? (
          <TrafficBadge
            kind={trafficSignKind(item.title, null)}
            size={AVATAR}
          />
        ) : item.queue === "claims" && item.requester ? (
          // One treatment: a face only where the row is a person (the business
          // owner); a case, a report or a place gets its glyph tile.
          <PersonAvatar
            name={item.requester}
            image={item.requesterImage}
            size={AVATAR}
          />
        ) : (
          <GlyphDisc
            icon={queueIcons[item.queue]}
            tone={item.tone}
            size={AVATAR}
          />
        )}
        <View style={styles.text}>
          <View style={styles.titleLine}>
            <Text variant="bodyStrong" numberOfLines={2} style={styles.title}>
              {item.title}
            </Text>
            <Text
              variant="callout"
              tone="tertiary"
              numberOfLines={1}
              tabular
              accessibilityElementsHidden
            >
              {whenShort}
            </Text>
          </View>
          <Text variant="callout" tone="secondary" numberOfLines={1}>
            {meta}
          </Text>
        </View>
        <Animated.View style={chevron}>
          <Icon name="chevronDown" size={18} color="textTertiary" />
        </Animated.View>
      </Pressable>
      {failure ? (
        <View style={styles.indented} accessibilityLiveRegion="polite">
          <View style={styles.failure}>
            <Icon name="alertCircle" size={18} color="dangerInk" />
            <Text variant="callout" tone="danger" style={styles.failureText}>
              {failure.problem === "offline"
                ? tc("offlineBody")
                : failure.problem === "serverDown"
                  ? tc("serverDownBody")
                  : tc("errorTitle")}
            </Text>
            <PillButton
              label={tc("retry")}
              icon="rotate"
              kind="quiet"
              compact
              fill={false}
              haptic="light"
              disabled={disabled}
              onPress={onRetry}
            />
          </View>
        </View>
      ) : null}
      {expanded ? (
        <View style={[styles.indented, styles.expanded]}>
          <View style={styles.tags}>
            <StatusTag icon="building" label={item.municipalityName} />
            {status ? (
              <StatusTag label={t(`state.${status}`)} tone="warning" />
            ) : null}
          </View>
          {item.snippet ? <Text tone="secondary">{item.snippet}</Text> : null}
          {photos.length ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.photos}
            >
              {photos.map((photo, index) => (
                <PressableScale
                  key={photo}
                  accessibilityRole="button"
                  accessibilityLabel={tp("photoOpen")}
                  onPress={() => onOpenPhoto(photos, index)}
                >
                  <CoverPhoto
                    source={photo}
                    style={styles.photo}
                    fallback={<PhotoFallback glyph={28} />}
                  />
                </PressableScale>
              ))}
            </ScrollView>
          ) : null}
          <View style={styles.actions}>
            {reviewActions(item).map((action) => {
              const destructive = isDestructive(action.label);
              return (
                <View key={action.label} style={styles.action}>
                  <PillButton
                    label={t(`action.${action.label}`)}
                    icon={actionIcons[action.label]}
                    // A destructive main action (Retirar) is never filled,
                    // but its danger tint keeps it the card's one clear action.
                    kind={
                      destructive
                        ? action.primary
                          ? "dangerTonal"
                          : "danger"
                        : action.primary
                          ? "ink"
                          : "quiet"
                    }
                    compact
                    disabled={disabled}
                    haptic="light"
                    onPress={() => {
                      if ("slug" in action) onOpenThread(action.slug);
                      else onDecide(action);
                    }}
                  />
                </View>
              );
            })}
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function ReviewSkeleton() {
  return (
    <View style={styles.row}>
      <Skeleton width={AVATAR} height={AVATAR} rounded={AVATAR / 2} />
      <View style={styles.text}>
        <SkeletonLine width="70%" lineHeight={24} barHeight={16} />
        <SkeletonLine width="50%" lineHeight={22} barHeight={14} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
    borderRadius: radius.option,
  },
  text: { flex: 1, gap: 2 },
  titleLine: { flexDirection: "row", alignItems: "flex-start", gap: space.sm },
  title: { flex: 1 },
  /** In line with the title: the leading avatar and its gap. */
  indented: { paddingLeft: space.md + AVATAR + 14, paddingRight: space.md },
  expanded: { gap: space.md, paddingBottom: space.md },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  failure: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failureText: { flexShrink: 1 },
  photos: { gap: space.xs },
  photo: { width: 168, height: 132 },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  /** Two actions share the column; a third wraps to a full line. */
  action: { flexGrow: 1, flexBasis: "45%" },
});
