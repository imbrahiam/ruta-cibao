import { ScrollView, StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  useAnimatedStyle,
  useReducedMotion,
  withTiming,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { useAgo, useShortAgo } from "@/i18n/ago";
import { PillButton } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { CoverPhoto, PhotoFallback } from "@/ui/cover-photo";
import { Icon, type IconName } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow, ROW_GAP } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { PressableScale } from "@/ui/pressable";
import { Notice, Skeleton, SkeletonLine } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, timing } from "@/ui/theme";
import {
  type Decision,
  type Queue,
  type ReviewItem,
  requestLine,
  reviewActions,
  reviewKey,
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

const AVATAR = ACTIVITY_LEAD;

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

  const failureText = failure
    ? failure.problem === "offline"
      ? tc("offlineBody")
      : failure.problem === "serverDown"
        ? tc("serverDownBody")
        : tc("errorTitle")
    : null;

  return (
    <View>
      <ActivityRow
        testID={`review-${reviewKey(item)}`}
        title={item.title}
        meta={meta}
        accessibilityLabel={[
          item.title,
          meta,
          status ? t(`state.${status}`) : null,
          when,
        ]
          .filter(Boolean)
          .join(", ")}
        expanded={expanded}
        onPress={onToggle}
        leading={
          item.queue === "traffic" ? (
            <TrafficBadge
              kind={trafficSignKind(item.title, null)}
              size={AVATAR}
            />
          ) : item.queue === "claims" && item.requester ? (
            // A face only where the row is a person (the business owner); a
            // case, a report or a place gets its kind tile.
            <PersonAvatar
              name={item.requester}
              image={item.requesterImage}
              size={AVATAR}
            />
          ) : (
            <CategoryBadge
              icon={null}
              glyph={queueIcons[item.queue]}
              color={item.tone}
              size={AVATAR}
            />
          )
        }
        trailing={
          <>
            <Text
              variant="callout"
              tone="tertiary"
              numberOfLines={1}
              tabular
              accessibilityElementsHidden
            >
              {whenShort}
            </Text>
            <Animated.View style={chevron}>
              <Icon name="chevronDown" size={18} color="textTertiary" />
            </Animated.View>
          </>
        }
      />
      {failureText ? (
        <View style={styles.failure}>
          <Notice
            icon="alertCircle"
            tone="danger"
            fill="none"
            live="assertive"
            title={failureText}
            // No retry while the desk refetches or is offline: decide()
            // must not run twice.
            action={
              disabled
                ? undefined
                : {
                    label: tc("retry"),
                    icon: "rotate",
                    haptic: "light",
                    onPress: onRetry,
                    testID: `review-retry-${reviewKey(item)}`,
                  }
            }
          />
        </View>
      ) : null}
      {expanded ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(timing.fast)}
          style={[styles.indented, styles.expanded]}
        >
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
              style={styles.photoScroll}
              contentContainerStyle={styles.photos}
            >
              {photos.map((photo, index) => (
                <PressableScale
                  key={photo}
                  accessibilityRole="button"
                  accessibilityLabel={`${tp("photoOpen")} ${index + 1}/${photos.length}`}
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
                    haptic={"slug" in action ? "none" : "light"}
                    testID={`review-action-${action.label}`}
                    onPress={() => {
                      if ("slug" in action) onOpenThread(action.slug);
                      else onDecide(action);
                    }}
                  />
                </View>
              );
            })}
          </View>
        </Animated.View>
      ) : null}
    </View>
  );
}

/** One row of the desk while it loads: the same shape and metrics as `ActivityRow`. */
export function ReviewSkeleton() {
  return (
    <View style={styles.skeletonInset}>
      <View style={styles.skeleton}>
        <Skeleton width={AVATAR} height={AVATAR} rounded={AVATAR * 0.3} />
        <View style={styles.skeletonText}>
          <SkeletonLine width="70%" lineHeight={24} barHeight={16} />
          <SkeletonLine width="50%" lineHeight={22} barHeight={14} />
        </View>
        <Skeleton width={32} height={14} rounded={7} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  skeletonInset: { paddingHorizontal: space.md },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingVertical: space.md,
  },
  skeletonText: { flex: 1, gap: 2 },
  /** In line with the title: the card's inset, the leading tile and its gap. */
  indented: {
    paddingLeft: space.md + ACTIVITY_LEAD + ROW_GAP,
    paddingRight: space.md,
  },
  expanded: { gap: space.md, paddingBottom: space.md },
  tags: { flexDirection: "row", flexWrap: "wrap", gap: space.xs },
  failure: { paddingHorizontal: space.md, paddingBottom: space.md },
  /** Photos scroll to the card's edge, not into the right padding. */
  photoScroll: { marginRight: -space.md },
  photos: { gap: space.xs, paddingRight: space.md },
  photo: { width: 168, height: 132, borderRadius: radius.option },
  actions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  /** Two actions share the column; a third wraps to a full line. */
  action: { flexGrow: 1, flexBasis: "45%" },
});
