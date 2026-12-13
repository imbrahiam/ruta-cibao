import type { ApiOutputs } from "@ruta/contracts";
import { useQuery } from "@tanstack/react-query";
import type { ReactNode } from "react";
import {
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { TrafficSign, trafficSignKind } from "@/features/map/traffic-signs";
import { useOutbox } from "@/features/offline/outbox";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { canOpenTarget, openTarget } from "@/lib/targets";
import { CategoryBadge } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader, RowGroup } from "@/ui/list";
import {
  ErrorStateView,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { TabScrollMarker } from "@/ui/tab-scroll";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, timing, useTheme } from "@/ui/theme";
import { QueuedContributions } from "./queued-list";
import { CONSULTATION_STATUSES, STATUS } from "./status";

const BADGE = 44;
/** The row's leading slot is as wide as `ActivityRow`'s note indent (48 + 14). */
const LEAD = 48;

/** Still moving through the team: not yet an outcome. */
const OPEN = new Set(["draft", "pending", "in_review", "open"]);

/** Rows make room when one moves between groups or leaves. */
const MOVE = LinearTransition.duration(timing.base);
const LEAVE = FadeOut.duration(timing.fast);

type Contribution = ApiOutputs["places"]["contributions"][number];

/**
 * What you sent in, newest first, in two groups: what is still with the team
 * and the history. Each row is the same sign or category badge the map draws,
 * with where it stands on the right (a consultation in the words Consultas
 * uses) and the team's note under it when it was not approved. What is saved
 * on this phone leads the list; `footer` closes it.
 */
export function MineList({
  header,
  footer,
  onScroll,
}: {
  header: ReactNode;
  footer: ReactNode;
  /** The header's scroll edge listens here. */
  onScroll?: (event: NativeSyntheticEvent<NativeScrollEvent>) => void;
}) {
  const t = useTranslations("contributions");
  const tn = useTranslations("consultations.statusLabel");
  const ts = useTranslations("safety");
  const { colors } = useTheme();
  const ago = useAgo();
  const list = useQuery(orpc.places.contributions.queryOptions());
  const queued = useOutbox().items.length > 0;

  const label = (item: Contribution) =>
    item.kind === "consultation" &&
    (CONSULTATION_STATUSES as readonly string[]).includes(item.status)
      ? tn(item.status as (typeof CONSULTATION_STATUSES)[number])
      : t(`status.${item.status}`);

  const row = (item: Contribution) => {
    const status = STATUS[item.status];
    const word = label(item);
    const withheld =
      item.publication && item.publication !== "published"
        ? item.kind === "consultation"
          ? item.publication === "pending"
            ? ts("publication.pendingCase")
            : ts("publication.hiddenCase")
          : item.kind === "traffic"
            ? item.publication === "pending"
              ? ts("publication.pendingText")
              : ts("publication.hiddenText")
            : null
        : null;
    const openable = canOpenTarget(item.href);
    return (
      <ActivityRow
        title={item.name}
        meta={`${t(`kind.${item.kind}`)}, ${ago(item.createdAt)}`}
        onPress={openable ? () => openTarget(item.href) : undefined}
        accessibilityLabel={`${t(`kind.${item.kind}`)}: ${item.name}. ${word}`}
        leading={
          <View style={styles.lead}>
            {item.kind === "traffic" ? (
              <View
                style={[styles.signTile, { backgroundColor: colors.paper3 }]}
              >
                <TrafficSign
                  kind={trafficSignKind(item.name, item.categoryIcon)}
                  size={BADGE * 0.7}
                />
              </View>
            ) : (
              <CategoryBadge
                icon={item.categoryIcon}
                color={item.categoryColor}
                size={BADGE}
              />
            )}
          </View>
        }
        trailing={
          <StatusTag label={word} tone={status.tone} icon={status.icon} />
        }
        noteWarning={!!withheld}
        note={
          withheld || item.note ? (
            <>
              {withheld ? (
                <View style={styles.withheld}>
                  <Icon name="eye" size={18} color="warningInk" />
                  <Text variant="callout" style={styles.flex}>
                    {withheld}
                  </Text>
                </View>
              ) : null}
              {item.note ? (
                <Text variant="callout" tone="secondary" numberOfLines={4}>
                  {item.note}
                </Text>
              ) : null}
            </>
          ) : undefined
        }
      />
    );
  };

  let body: ReactNode;
  if (list.isPending) {
    body = [0, 1, 2, 3].map((key) => (
      <View key={key} style={styles.skeleton}>
        <Skeleton width={BADGE} height={BADGE} rounded={BADGE * 0.3} />
        <View style={styles.flex}>
          <SkeletonLine width="60%" />
          <SkeletonLine width="35%" lineHeight={20} />
        </View>
      </View>
    ));
  } else if (list.isError) {
    // Inline, where "En curso" would be: the ways to contribute stay below.
    body = (
      <ErrorStateView
        layout="inline"
        error={list.error}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (list.data.length === 0) {
    // The ways to start are right below, so the empty state has no button.
    body = queued ? null : (
      <StateView icon="sparkles" title={t("empty")} body={t("emptyBody")} />
    );
  } else {
    const groups = [
      ["open", t("groupOpen"), list.data.filter((i) => OPEN.has(i.status))],
      ["done", t("groupDone"), list.data.filter((i) => !OPEN.has(i.status))],
    ] as const;
    let first = true;
    const children: ReactNode[] = [];
    for (const [key, title, group] of groups) {
      if (group.length === 0) continue;
      children.push(
        <Animated.View key={`group-${key}`} layout={MOVE} exiting={LEAVE}>
          <GroupHeader title={title} first={first} />
        </Animated.View>,
        <Animated.View key={`card-${key}`} layout={MOVE}>
          <RowGroup>
            {group.map((item) => (
              <Animated.View
                key={`${item.kind}-${item.id}`}
                layout={MOVE}
                exiting={LEAVE}
                style={styles.entry}
              >
                {row(item)}
              </Animated.View>
            ))}
          </RowGroup>
        </Animated.View>,
      );
      first = false;
    }
    body = <Reveal>{children}</Reveal>;
  }

  return (
    <TabScrollMarker>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={styles.list}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={colors.accent}
          />
        }
      >
        {header}
        <QueuedContributions />
        {/* Only the empty state takes the room left: a short history keeps
            the ways to contribute right under it. */}
        <View style={list.data?.length === 0 ? styles.body : undefined}>
          {body}
        </View>
        {footer}
      </ScrollView>
    </TabScrollMarker>
  );
}

const styles = StyleSheet.create({
  list: {
    flexGrow: 1,
    gap: space.lg,
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl + space.xl,
  },
  body: { flexGrow: 1 },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  flex: { flex: 1, gap: 2 },
  entry: { paddingHorizontal: space.md },
  lead: { width: LEAD, height: BADGE, justifyContent: "center" },
  signTile: {
    width: BADGE,
    height: BADGE,
    borderRadius: BADGE * 0.3,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  withheld: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
