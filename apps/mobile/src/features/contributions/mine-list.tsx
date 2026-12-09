import { FlashList } from "@shopify/flash-list";
import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { Eye, Inbox, Sparkles, WifiOff } from "lucide-react-native";
import type { ReactElement } from "react";
import { RefreshControl, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { TrafficBadge, trafficSignKind } from "@/features/map/traffic-signs";
import { isNetworkError } from "@/features/offline/fallback";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { canOpenTarget, openTarget } from "@/lib/targets";
import { CategoryBadge } from "@/ui/category-badge";
import { Facts, timeFact } from "@/ui/facts";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Skeleton, SkeletonLine, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import { QueuedContributions } from "./queued-list";
import { STATUS } from "./status";

const BADGE = 40;

/**
 * What you sent in, newest first: the same sign or category badge the map
 * draws, where it stands, and the team's note when it was not approved.
 */
export function MineList({ header }: { header: ReactElement }) {
  const t = useTranslations("contributions");
  const tc = useTranslations("common");
  const tn = useTranslations("consultations.statusLabel");
  const ts = useTranslations("safety");
  const { colors } = useTheme();
  const ago = useAgo();
  const list = useQuery(orpc.places.contributions.queryOptions());

  return (
    <FlashList
      data={list.data ?? []}
      keyExtractor={(item) => `${item.kind}-${item.id}`}
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.background }}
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
          <View style={styles.skeletons}>
            {[0, 1, 2, 3].map((key) => (
              <View key={key} style={styles.row}>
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
      renderItem={({ item }) => {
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
        return (
          <PressableScale
            onPress={
              canOpenTarget(item.href) ? () => openTarget(item.href) : undefined
            }
            disabled={!canOpenTarget(item.href)}
            scaleTo={0.985}
            accessibilityRole="button"
            accessibilityLabel={`${t(`kind.${item.kind}`)}: ${item.name}. ${label}`}
            style={styles.row}
          >
            {item.kind === "traffic" ? (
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
            )}
            <View style={styles.flex}>
              <Text variant="bodyStrong" numberOfLines={1}>
                {item.name}
              </Text>
              <View style={styles.facts}>
                <Text variant="callout" tone="tertiary">
                  {t(`kind.${item.kind}`)}
                </Text>
                <Facts facts={[timeFact(ago(item.createdAt))]} />
              </View>
              {withheld ? (
                <View style={styles.withheld}>
                  <Icon as={Eye} size={14} color="warningInk" />
                  <Text variant="callout" tone="secondary" style={styles.flex}>
                    {withheld}
                  </Text>
                </View>
              ) : null}
              {item.note ? (
                <Text variant="callout" tone="secondary" numberOfLines={3}>
                  {item.note}
                </Text>
              ) : null}
            </View>
            <StatusTag label={label} tone={status.tone} icon={status.icon} />
          </PressableScale>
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
  row: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.md - 4,
    paddingVertical: space.md - 4,
  },
  flex: { flex: 1, gap: 2 },
  facts: { flexDirection: "row", alignItems: "center", gap: 14 },
  withheld: { flexDirection: "row", alignItems: "center", gap: 6 },
  skeletons: { gap: space.sm },
});
