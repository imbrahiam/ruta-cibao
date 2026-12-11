import type { ApiOutputs } from "@ruta/contracts";
import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Eye, Inbox, Sparkles, WifiOff } from "lucide-react-native";
import { type ReactElement, useMemo } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { isNetworkError } from "@/features/offline/fallback";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { canOpenTarget, openTarget } from "@/lib/targets";
import { CategoryBadge } from "@/ui/category-badge";
import { Icon } from "@/ui/icon";
import { ActivityRow, GroupHeader } from "@/ui/list";
import { Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { QueuedContributions } from "./queued-list";
import { STATUS } from "./status";

const BADGE = 48;

/** Still moving through the team: not yet an outcome. */
const OPEN = new Set(["draft", "pending", "in_review", "open"]);

type Contribution = ApiOutputs["places"]["contributions"][number];
type Entry =
  | { type: "header"; key: string; title: string; first: boolean }
  | { type: "item"; key: string; item: Contribution };

/**
 * What you sent in, newest first, in two groups: what is still with the team
 * and the history. Each row is the same sign or category badge the map draws,
 * with where it stands on the right and the team's note under it when it was
 * not approved. What is saved on this phone leads the list.
 */
export function MineList({ header }: { header: ReactElement }) {
  const t = useTranslations("contributions");
  const tc = useTranslations("common");
  const tn = useTranslations("consultations.statusLabel");
  const ts = useTranslations("safety");
  const { colors } = useTheme();
  const ago = useAgo();
  const list = useQuery(orpc.places.contributions.queryOptions());

  const entries = useMemo(() => {
    const items = list.data ?? [];
    const open = items.filter((item) => OPEN.has(item.status));
    const done = items.filter((item) => !OPEN.has(item.status));
    const out: Entry[] = [];
    for (const [key, title, group] of [
      ["open", t("groupOpen"), open],
      ["done", t("groupDone"), done],
    ] as const) {
      if (group.length === 0) continue;
      out.push({ type: "header", key, title, first: out.length === 0 });
      for (const item of group) {
        out.push({ type: "item", key: `${item.kind}-${item.id}`, item });
      }
    }
    return out;
  }, [list.data, t]);

  return (
    <FlashList
      data={entries}
      keyExtractor={(entry) => entry.key}
      getItemType={(entry) => entry.type}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.list}
      ListHeaderComponent={
        <>
          {header}
          <QueuedContributions />
        </>
      }
      refreshControl={
        <RefreshControl
          refreshing={list.isRefetching}
          onRefresh={() => void list.refetch()}
          tintColor={colors.accent}
        />
      }
      ListEmptyComponent={
        list.isPending ? (
          <View>
            {[0, 1, 2, 3].map((key) => (
              <View key={key} style={styles.skeleton}>
                <Skeleton width={BADGE} height={BADGE} rounded={BADGE * 0.3} />
                <View style={styles.flex}>
                  <SkeletonLine width="60%" />
                  <SkeletonLine width="35%" lineHeight={20} />
                </View>
              </View>
            ))}
          </View>
        ) : list.isError ? (
          isNetworkError(list.error) ? (
            <StateView
              icon={WifiOff}
              title={tc("offline")}
              body={tc("offlineBody")}
              action={{
                label: tc("retry"),
                onPress: () => void list.refetch(),
              }}
            />
          ) : (
            <StateView
              icon={Inbox}
              tone="danger"
              title={tc("errorTitle")}
              body={tc("errorBody")}
              action={{
                label: tc("retry"),
                onPress: () => void list.refetch(),
              }}
            />
          )
        ) : (
          <StateView
            icon={Sparkles}
            title={t("empty")}
            body={t("emptyBody")}
            action={{
              label: t("contribute"),
              onPress: () => router.push("/contribute"),
            }}
          />
        )
      }
      renderItem={({ item: entry }) => {
        if (entry.type === "header") {
          return <GroupHeader title={entry.title} first={entry.first} />;
        }
        const { item } = entry;
        const status = STATUS[item.status];
        const label =
          item.kind === "consultation" &&
          (item.status === "open" || item.status === "answered")
            ? tn(item.status)
            : t(`status.${item.status}`);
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
          <View>
            <ActivityRow
              title={item.name}
              meta={t(`kind.${item.kind}`)}
              onPress={openable ? () => openTarget(item.href) : undefined}
              accessibilityLabel={`${t(`kind.${item.kind}`)}: ${item.name}. ${label}`}
              leading={
                item.kind === "traffic" ? (
                  <TrafficBadge
                    kind={trafficSignKind(item.name, item.categoryIcon)}
                    size={BADGE}
                  />
                ) : (
                  <CategoryBadge
                    icon={item.categoryIcon}
                    color={item.categoryColor}
                    size={BADGE}
                  />
                )
              }
              trailing={
                <>
                  <StatusTag
                    label={label}
                    tone={status.tone}
                    icon={status.icon}
                  />
                  <Text variant="callout" tone="tertiary">
                    {ago(item.createdAt)}
                  </Text>
                </>
              }
            />
            {withheld || item.note ? (
              <View
                style={[
                  styles.aside,
                  {
                    backgroundColor: withheld
                      ? colors.warningSoft
                      : colors.paper3,
                  },
                ]}
              >
                {withheld ? (
                  <View style={styles.withheld}>
                    <Icon as={Eye} size={18} color="warningInk" />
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
              </View>
            ) : null}
          </View>
        );
      }}
    />
  );
}

const styles = StyleSheet.create({
  list: {
    paddingHorizontal: space.gutter,
    paddingBottom: space.xxl + space.xl,
  },
  skeleton: {
    flexDirection: "row",
    alignItems: "center",
    gap: 14,
    paddingVertical: space.md,
  },
  flex: { flex: 1, gap: 2 },
  /** Under a row's text, in line with it: badge 48 plus the 14 gap. */
  aside: {
    gap: space.sm,
    marginLeft: BADGE + 14,
    marginBottom: space.sm,
    padding: space.md - 4,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
  withheld: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
