import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { useAgo } from "@/i18n/ago";
import { PillButton } from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { CoverPhoto, PhotoFallback } from "@/ui/cover-photo";
import { Icon, type IconName } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { SkeletonLine } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import {
  type Decision,
  type Queue,
  type ReviewItem,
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
  reject: "close",
  resolve: "checkCircle",
  dismiss: "close",
  approve: "checkCircle",
  hide: "close",
  remove: "trash",
  removeTraffic: "trash",
  publishText: "fileCheck",
  hideText: "close",
  hideCase: "close",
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

export type ReviewFailure = { offline: boolean };

export function ReviewCard({
  item,
  expanded,
  onAttend,
  busy,
  disabled,
  onDecide,
  onOpenThread,
  onOpenPhoto,
  failure,
  onRetry,
}: {
  item: ReviewItem;
  expanded: boolean;
  onAttend: () => void;
  busy: boolean;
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
  const tc = useTranslations("common");
  const status = reviewStatus(item);
  const photos = [...new Set(item.photos)];

  return (
    <View>
      <View style={styles.details}>
        <ActivityRow
          title={item.title}
          meta={item.municipalityName}
          leading={
            item.queue === "traffic" ? (
              <TrafficBadge
                kind={trafficSignKind(item.title, null)}
                size={48}
              />
            ) : (
              <GlyphDisc
                icon={queueIcons[item.queue]}
                tint="neutral"
                size={48}
              />
            )
          }
          trailing={
            <PillButton
              label={expanded ? tc("close") : t("attend")}
              icon={expanded ? "chevronUp" : "chevronDown"}
              kind="quiet"
              compact
              fill={false}
              onPress={onAttend}
            />
          }
        />
        <View style={styles.metadata}>
          <StatusTag icon="clock" label={ago(item.createdAt)} />
          {status ? (
            <StatusTag label={t(`state.${status}`)} tone="warning" />
          ) : null}
        </View>
        {failure ? (
          <View style={styles.failure} accessibilityLiveRegion="polite">
            <Icon name="alertCircle" size={18} color="dangerInk" />
            <Text variant="callout" tone="danger" style={styles.failureText}>
              {failure.offline ? tc("offlineBody") : tc("errorTitle")}
            </Text>
            <PillButton
              label={tc("retry")}
              icon="rotate"
              kind="quiet"
              compact
              fill={false}
              haptic="light"
              disabled={disabled || busy}
              onPress={onRetry}
            />
          </View>
        ) : null}
      </View>
      {expanded ? (
        <View style={styles.expanded}>
          {item.snippet ? (
            <Text tone="secondary" style={styles.details}>
              {item.snippet}
            </Text>
          ) : null}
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
          <View style={styles.details}>
            <View style={styles.actions}>
              {reviewActions(item).map((action) => {
                const destructive = isDestructive(action.label);
                return (
                  <PillButton
                    key={action.label}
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
                    fill={false}
                    loading={action.primary && busy}
                    disabled={disabled || busy}
                    haptic="light"
                    onPress={() => {
                      if ("slug" in action) onOpenThread(action.slug);
                      else onDecide(action);
                    }}
                  />
                );
              })}
            </View>
          </View>
        </View>
      ) : null}
    </View>
  );
}

export function ReviewSkeleton() {
  return (
    <Card style={styles.skeleton}>
      <View style={styles.metadata}>
        <SkeletonLine width={108} lineHeight={20} barHeight={12} />
        <SkeletonLine width={66} lineHeight={20} barHeight={12} />
      </View>
      <SkeletonLine width="78%" lineHeight={28} barHeight={17} />
      <SkeletonLine width="65%" lineHeight={24} />
      <View style={styles.metadata}>
        <SkeletonLine width={98} lineHeight={24} />
        <SkeletonLine width={80} lineHeight={44} barHeight={35} />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  expanded: { gap: space.md, paddingTop: space.sm, paddingBottom: space.md },
  skeleton: { gap: space.sm },
  details: { paddingHorizontal: space.md, gap: space.xs },
  metadata: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "center",
    paddingBottom: space.sm,
    gap: space.xs,
  },
  failure: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failureText: { flexShrink: 1 },
  photos: { gap: space.xs },
  photo: { width: 168, height: 132 },
  actions: {
    flexDirection: "row",
    flexWrap: "wrap",
    justifyContent: "flex-end",
    gap: space.xs,
  },
});
