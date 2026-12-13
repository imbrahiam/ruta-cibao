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
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { useOutbox } from "@/features/offline/outbox";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { queryState } from "@/lib/query";
import { canOpenTarget, openTarget } from "@/lib/targets";
import { CategoryBadge } from "@/ui/category-badge";
import { timeFact } from "@/ui/facts";
import { Icon } from "@/ui/icon";
import {
  ACTIVITY_LEAD,
  ActivityRow,
  GroupHeader,
  ROW_GAP,
  RowGroup,
} from "@/ui/list";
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
import { radius, space, timing, useLargeText, useTheme } from "@/ui/theme";
import { QueuedContributions } from "./queued-list";
import { CONSULTATION_STATUSES, CONTRIBUTE_OPTIONS, STATUS } from "./status";

/** Rows loading while the list does: as many as fill a short first screen. */
const SKELETON_ROWS = [0, 1, 2];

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
  const large = useLargeText();
  const { left, right } = useSafeAreaInsets();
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
    const tag = (
      <StatusTag label={word} tone={status.tone} icon={status.icon} />
    );
    return (
      <ActivityRow
        testID={`contribution-${item.kind}-${item.id}`}
        title={item.name}
        facts={[
          {
            text: t(`kind.${item.kind}`),
            icon: CONTRIBUTE_OPTIONS.find((option) => option.key === item.kind)
              ?.icon,
          },
          timeFact(ago(item.createdAt)),
        ]}
        onPress={openable ? () => openTarget(item.href) : undefined}
        accessibilityLabel={`${t(`kind.${item.kind}`)}: ${item.name}. ${word}`}
        accessibilityHint={openable ? t("openHint") : undefined}
        leading={
          item.kind === "traffic" ? (
            <TrafficBadge
              kind={trafficSignKind(item.name, item.categoryIcon)}
              size={ACTIVITY_LEAD}
              shape="tile"
            />
          ) : (
            <CategoryBadge
              icon={item.categoryIcon}
              color={item.categoryColor}
              size={ACTIVITY_LEAD}
            />
          )
        }
        // At large text the tag would leave the title a sliver: it goes under it.
        trailing={large ? undefined : tag}
        noteWarning={!!withheld}
        note={
          large || withheld || item.note ? (
            <>
              {large ? <View style={styles.tag}>{tag}</View> : null}
              {withheld ? (
                <View style={styles.withheld}>
                  <Icon name="eye" size={18} color="warningInk" />
                  <Text variant="callout" style={styles.flex}>
                    {withheld}
                  </Text>
                </View>
              ) : null}
              {item.note ? (
                <Text variant="callout" tone="secondary">
                  {item.note}
                </Text>
              ) : null}
            </>
          ) : undefined
        }
      />
    );
  };

  const state = queryState(list, (data) => data.length === 0);
  let body: ReactNode;
  if (state === "loading") {
    // The same shape as the loaded list: a section title, then one card of rows.
    body = (
      <View>
        <View style={styles.skeletonTitle}>
          <Skeleton width={120} height={24} />
        </View>
        <RowGroup>
          {SKELETON_ROWS.map((key) => (
            <View key={key} style={styles.skeleton}>
              <Skeleton
                width={ACTIVITY_LEAD}
                height={ACTIVITY_LEAD}
                rounded={ACTIVITY_LEAD * 0.3}
              />
              <View style={styles.flex}>
                <SkeletonLine width="60%" />
                <SkeletonLine width="35%" lineHeight={20} />
              </View>
              <Skeleton width={96} height={30} rounded={radius.pill} />
            </View>
          ))}
        </RowGroup>
      </View>
    );
  } else if (state === "error" || state === "offline" || !list.data) {
    // Inline, where "En curso" would be: the ways to contribute stay below.
    body = (
      <ErrorStateView
        layout="inline"
        error={list.error}
        offline={state === "offline"}
        onRetry={() => void list.refetch()}
      />
    );
  } else if (state === "empty") {
    // The ways to start are right below, so the empty state has no button.
    body = queued ? null : (
      <StateView icon="sparkles" title={t("empty")} body={t("emptyBody")} />
    );
  } else {
    const groups = [
      ["open", t("groupOpen"), list.data.filter((i) => OPEN.has(i.status))],
      ["done", t("groupDone"), list.data.filter((i) => !OPEN.has(i.status))],
    ] as const;
    const children: ReactNode[] = [];
    for (const [key, title, group] of groups) {
      if (group.length === 0) continue;
      children.push(
        <Animated.View key={`group-${key}`} layout={MOVE} exiting={LEAVE}>
          <GroupHeader title={title} />
        </Animated.View>,
        <Animated.View key={`card-${key}`} layout={MOVE}>
          <RowGroup>
            {group.map((item) => (
              <Animated.View
                key={`${item.kind}-${item.id}`}
                layout={MOVE}
                exiting={LEAVE}
              >
                {row(item)}
              </Animated.View>
            ))}
          </RowGroup>
        </Animated.View>,
      );
    }
    body = <Reveal>{children}</Reveal>;
  }

  return (
    <TabScrollMarker>
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.list,
          {
            paddingLeft: space.gutter + left,
            paddingRight: space.gutter + right,
          },
        ]}
        onScroll={onScroll}
        scrollEventThrottle={16}
        refreshControl={
          <RefreshControl
            refreshing={list.isRefetching}
            onRefresh={() => void list.refetch()}
            tintColor={colors.accentInk}
          />
        }
      >
        {header}
        <QueuedContributions />
        {/* Only the empty state takes the room left: a short history keeps
            the ways to contribute right under it. */}
        <View
          style={[
            state === "error" || state === "offline" || state === "empty"
              ? styles.statePad
              : null,
            list.data?.length === 0 ? styles.body : null,
          ]}
        >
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
    paddingBottom: space.xxl + space.xl,
  },
  body: { flexGrow: 1 },
  /** What stands in for the groups keeps the room a `GroupHeader` would leave above. */
  statePad: { paddingTop: space.lg },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  /** Where a `GroupHeader` would sit: 32 above, 12 below. */
  skeletonTitle: { paddingTop: space.xl, paddingBottom: 12 },
  flex: { flex: 1, gap: 2 },
  tag: { alignSelf: "flex-start" },
  withheld: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
