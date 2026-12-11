import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import {
  ChevronLeft,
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
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { haptic } from "@/ui/pressable";
import { ErrorStateView, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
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
  queueOrder,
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
  const [attending, setAttending] = useState<string | null>(null);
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

    const updateDesk = (
      updateItems: (items: ReviewItem[]) => ReviewItem[],
      countChange: -1 | 1,
    ) => {
      queryClient.setQueryData<Desk>(queryKey, (previous) => {
        if (!previous) return;
        const { counts } = previous;
        const pending = counts[item.queue];
        return {
          ...previous,
          items: updateItems(previous.items),
          counts: next
            ? counts
            : { ...counts, [item.queue]: Math.max(0, pending + countChange) },
        };
      });
    };
    updateDesk(
      (items) =>
        items.flatMap((card) =>
          reviewKey(card) === key ? (next ? [next] : []) : [card],
        ),
      -1,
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
      updateDesk(
        (items) =>
          sortNewest([
            ...items.filter((card) => reviewKey(card) !== key),
            item,
          ]),
        1,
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
  const sections = queueOrder.flatMap((queue) => {
    const items = data?.items.filter((item) => item.queue === queue) ?? [];
    return items.length ? [{ queue, items }] : [];
  });
  const report = data?.latestReport;
  const period = report
    ? format.dateTimeRange(
        new Date(report.periodStart),
        new Date(report.periodEnd),
        { day: "numeric", month: "short" },
      )
    : "";

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <Stack.Screen
        options={{
          title: t("title"),
          headerBackVisible: false,
          headerLeft: router.canGoBack()
            ? () => (
                <IconButton
                  icon={ChevronLeft}
                  label={tc("back")}
                  variant="glass"
                  onPress={() => router.back()}
                />
              )
            : undefined,
        }}
      />
      <FlatList
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={styles.content}
        data={sections}
        keyExtractor={({ queue }) => queue}
        initialNumToRender={2}
        refreshing={desk.isRefetching}
        onRefresh={userId && busy.size === 0 ? () => void refetch() : undefined}
        ListHeaderComponent={
          counts ? (
            <View style={styles.header}>
              <View>
                <Text variant="figure">{format.number(total ?? 0)}</Text>
                <Text variant="callout" tone="secondary">
                  {t("pendingLabel")}
                </Text>
              </View>
              {report ? (
                <RowGroup>
                  <Row
                    icon={FileChartColumn}
                    title={t("weekly")}
                    subtitle={[report.municipalityName, period].join("\n")}
                    accessibilityHint={[report.municipalityName, period].join(
                      ", ",
                    )}
                    onPress={() =>
                      router.push({
                        pathname: "/staff/report/[id]",
                        params: { id: report.id },
                      })
                    }
                  />
                </RowGroup>
              ) : null}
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
        renderItem={({ item: { queue, items }, index }) => (
          <>
            <GroupHeader
              first={index === 0}
              title={t(`queue.${queue}`, {
                count: counts?.[queue] ?? items.length,
              })}
            />
            <RowGroup>
              {items.map((item) => (
                <ReviewCard
                  key={reviewKey(item)}
                  item={item}
                  expanded={attending === reviewKey(item)}
                  onAttend={() =>
                    setAttending((current) =>
                      current === reviewKey(item) ? null : reviewKey(item),
                    )
                  }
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
              ))}
            </RowGroup>
          </>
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
});
