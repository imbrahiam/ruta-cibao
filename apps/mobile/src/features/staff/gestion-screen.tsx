import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import {
  ChevronRight,
  CircleCheck,
  FileChartColumn,
  ShieldAlert,
} from "lucide-react-native";
import { useCallback, useEffect, useRef, useState } from "react";
import { Alert, FlatList, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { api } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { GlyphDisc } from "@/ui/category-badge";
import { EdgeFadeRow } from "@/ui/edge-fade";
import { dateFact, Facts, townFact } from "@/ui/facts";
import { Icon } from "@/ui/icon";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { haptic } from "@/ui/pressable";
import { ErrorStateView, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";
import { DecisionNote } from "./decision-note";
import {
  type Desk,
  loadDesk,
  staffCountsKey,
  totalPending,
} from "./gestion-data";
import {
  afterDecision,
  type Decision,
  type Queue,
  queueOrder,
  queues,
  type ReviewItem,
  reviewKey,
  sendDecision,
  sortNewest,
} from "./review";
import { ReviewCard, ReviewSkeleton } from "./review-card";
import { StepUpDismissed, staffCall } from "./staff-call";

type NoteRequest = { item: ReviewItem; action: Decision };

export function GestionScreen() {
  const t = useTranslations("gestion");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const { me, isPending } = useMe();
  const userId =
    me?.kind === "member" && me.staffRole !== "none" ? me.userId : null;
  const queryClient = useQueryClient();
  const queryKey = ["staff", userId, "desk"] as const;
  const desk = useQuery({
    queryKey,
    enabled: userId !== null,
    queryFn: loadDesk,
    staleTime: 30_000,
    retry: false,
    refetchOnWindowFocus: false,
    refetchOnReconnect: false,
  });
  const { data, refetch } = desk;
  const waitingOffline = desk.fetchStatus === "paused";
  const [filter, setFilter] = useState<Queue | null>(null);
  const [note, setNote] = useState<NoteRequest | null>(null);
  const active = useRef(new Set<string>());
  const [busy, setBusy] = useState<ReadonlySet<string>>(active.current);
  const attempts = useRef(new Map<string, string>());
  const refreshOnReturn = useRef(false);
  const refillNeeded = useRef(false);
  const photoViewer = usePhotoViewer();
  const counts = data?.counts;
  const total = counts ? totalPending(counts) : undefined;
  const lastTotal = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (
      total !== undefined &&
      lastTotal.current !== undefined &&
      total !== lastTotal.current
    ) {
      haptic("success");
    }
    lastTotal.current = total;
  }, [total]);

  useEffect(() => {
    if (filter && counts?.[filter] === 0) setFilter(null);
  }, [counts, filter]);

  useEffect(() => {
    if (counts) queryClient.setQueryData(staffCountsKey(userId), counts);
  }, [counts, queryClient, userId]);

  useFocusEffect(
    useCallback(() => {
      if (refreshOnReturn.current && userId) {
        refreshOnReturn.current = false;
        void refetch();
      }
    }, [refetch, userId]),
  );

  const decide = async (
    item: ReviewItem,
    action: Decision,
    reason?: string,
  ) => {
    const key = reviewKey(item);
    if (!userId || active.current.has(key) || desk.isFetching) return;
    active.current.add(key);
    setBusy(new Set(active.current));
    const next = afterDecision(item, action.verdict);
    const attemptKey = JSON.stringify([userId, key, action.verdict, reason]);
    const id = attempts.current.get(attemptKey) ?? requestId();
    attempts.current.set(attemptKey, id);

    queryClient.setQueryData<Desk>(
      queryKey,
      (previous) =>
        previous && {
          ...previous,
          items: previous.items.flatMap((card) =>
            reviewKey(card) === key ? (next ? [next] : []) : [card],
          ),
          counts: next
            ? previous.counts
            : {
                ...previous.counts,
                [item.queue]: Math.max(0, previous.counts[item.queue] - 1),
              },
        },
    );

    try {
      await staffCall(async () => {
        await sendDecision(api, item, action, id, reason);
      });
      attempts.current.delete(attemptKey);
      const current = queryClient.getQueryData<Desk>(queryKey);
      refillNeeded.current ||=
        !!current &&
        !next &&
        current.counts[item.queue] > 0 &&
        !current.items.some((card) => card.queue === item.queue);
    } catch (error) {
      queryClient.setQueryData<Desk>(
        queryKey,
        (previous) =>
          previous && {
            ...previous,
            items: sortNewest([
              ...previous.items.filter((card) => reviewKey(card) !== key),
              item,
            ]),
            counts: next
              ? previous.counts
              : {
                  ...previous.counts,
                  [item.queue]: previous.counts[item.queue] + 1,
                },
          },
      );
      if (!(error instanceof StepUpDismissed)) {
        const offline = isNetworkError(error);
        Alert.alert(
          offline ? tc("offline") : tc("errorTitle"),
          offline ? tc("offlineBody") : undefined,
        );
      }
    } finally {
      active.current.delete(key);
      setBusy(new Set(active.current));
    }
    if (refillNeeded.current && active.current.size === 0) {
      refillNeeded.current = false;
      void refetch();
    }
  };

  const onDecide = (item: ReviewItem, action: Decision) => {
    if (action.needsNote) setNote({ item, action });
    else void decide(item, action);
  };
  const visible =
    data?.items.filter((item) => !filter || item.queue === filter) ?? [];
  const report = data?.latestReport;
  const period = report
    ? format.dateTimeRange(
        new Date(report.periodStart),
        new Date(report.periodEnd),
        { day: "numeric", month: "short" },
      )
    : "";

  return (
    <View style={[styles.page, { backgroundColor: colors.grouped }]}>
      <Stack.Screen options={{ title: t("title") }} />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        data={visible}
        keyExtractor={reviewKey}
        ItemSeparatorComponent={() => <View style={styles.separator} />}
        refreshing={desk.isRefetching}
        onRefresh={userId && busy.size === 0 ? () => void refetch() : undefined}
        ListHeaderComponent={
          counts ? (
            <View style={styles.header}>
              {report ? (
                <Card
                  style={styles.banner}
                  accessibilityLabel={[
                    t("weekly"),
                    report.municipalityName,
                    period,
                  ].join(", ")}
                  onPress={() =>
                    router.push({
                      pathname: "/staff/report/[id]",
                      params: { id: report.id },
                    })
                  }
                >
                  <GlyphDisc icon={FileChartColumn} tint="brand" size={44} />
                  <View style={styles.reportTitle}>
                    <Text variant="bodyStrong">{t("weekly")}</Text>
                    <Facts
                      facts={[
                        townFact(report.municipalityName),
                        dateFact(period),
                      ]}
                    />
                  </View>
                  <Icon as={ChevronRight} size={18} color="textTertiary" />
                </Card>
              ) : null}
              <View style={styles.chips}>
                <EdgeFadeRow color={colors.grouped}>
                  <Chip
                    label={t("all")}
                    selected={filter === null}
                    count={total}
                    onPress={() => setFilter(null)}
                  />
                  {queueOrder
                    .filter((queue) => counts[queue] > 0)
                    .map((queue) => (
                      <Chip
                        key={queue}
                        label={t(`kind.${queues[queue].label}`)}
                        selected={filter === queue}
                        count={counts[queue]}
                        onPress={() => setFilter(queue)}
                      />
                    ))}
                </EdgeFadeRow>
              </View>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          isPending || (userId && desk.isPending && !waitingOffline) ? (
            <View style={styles.header} accessibilityLabel={tc("loading")}>
              <ReviewSkeleton />
              <ReviewSkeleton />
              <ReviewSkeleton />
            </View>
          ) : !userId ? (
            <StateView icon={ShieldAlert} title={t("staffOnly")} />
          ) : !data ? (
            <ErrorStateView
              offline={waitingOffline || isNetworkError(desk.error)}
              onRetry={() => void refetch()}
            />
          ) : (
            <StateView icon={CircleCheck} title={t("empty")} />
          )
        }
        renderItem={({ item }) => (
          <ReviewCard
            item={item}
            busy={busy.has(reviewKey(item))}
            disabled={desk.isFetching || waitingOffline}
            onDecide={(action) => onDecide(item, action)}
            onOpenThread={(slug) => {
              refreshOnReturn.current = true;
              router.push({
                pathname: "/consultation/[slug]",
                params: { slug },
              });
            }}
            onOpenPhoto={photoViewer.open}
          />
        )}
      />
      {note ? (
        <DecisionNote
          title={note.item.title}
          action={note.action}
          onClose={() => setNote(null)}
          onSubmit={(value) => {
            setNote(null);
            void decide(note.item, note.action, value);
          }}
        />
      ) : null}
      {photoViewer.viewer}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  header: { gap: space.md },
  separator: { height: space.md },
  chips: { marginHorizontal: -space.gutter, marginBottom: space.sm },
  banner: { flexDirection: "row", alignItems: "center", gap: space.md },
  reportTitle: { flex: 1, gap: space.xs },
});
