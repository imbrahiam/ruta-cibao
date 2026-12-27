import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { AppState, RefreshControl, StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { transportProblem } from "@/features/offline/transport";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { requestId } from "@/lib/ids";
import { Figure } from "@/ui/figure";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { usePhotoViewer } from "@/ui/photo-viewer";
import { haptic } from "@/ui/pressable";
import { useScrollEdge } from "@/ui/scroll-edge";
import { SheetBar } from "@/ui/sheet-header";
import { ErrorStateView, Reveal, SkeletonLine, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { metrics, space, timing, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { askDecisionNote } from "./decision-note";
import {
  type Desk,
  loadDesk,
  staffCountsKey,
  totalPending,
} from "./gestion-data";
import {
  afterDecision,
  type Decision,
  doneKeys,
  queueOrder,
  type ReviewItem,
  reviewKey,
  sendDecision,
  sortNewest,
} from "./review";
import { ReviewCard, type ReviewFailure, ReviewSkeleton } from "./review-card";
import { StepUpDismissed, staffCall } from "./staff-call";
import { useRequireStepUp } from "./step-up";
import { openStepUp } from "./step-up-store";

type Failed = ReviewFailure & { action: Decision; reason?: string };

/** A decision waits this long, undoable, before it is sent. */
const UNDO_MS = 5000;
/** The latest report's week, "3 nov – 10 nov". */
const PERIOD_DATE = { day: "numeric", month: "short" } as const;
const DAY_MS = 86_400_000;

type Waiting = {
  key: string;
  item: ReviewItem;
  next: ReviewItem | null;
  action: Decision;
  reason?: string;
  attemptKey: string;
  id: string;
  timer: ReturnType<typeof setTimeout>;
};

export function GestionScreen() {
  const t = useTranslations("gestion");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const { top, left, right } = useSafeAreaInsets();
  const edge = useScrollEdge();
  const toast = useToast();
  const requireStepUp = useRequireStepUp();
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
  const [failures, setFailures] = useState<ReadonlyMap<string, Failed>>(
    new Map(),
  );
  /** Cards being decided: asking for step-up, in the undo window, or sending. */
  const active = useRef(new Set<string>());
  /** Decisions in their undo window, not yet sent. */
  const waiting = useRef(new Map<string, Waiting>());
  const [holding, setHolding] = useState(false);
  /** Decisions sent, or on their way: too late to undo. */
  const sent = useRef(new Set<string>());
  const attempts = useRef(new Map<string, string>());
  const refreshOnReturn = useRef(false);
  const refillNeeded = useRef(false);
  const photoViewer = usePhotoViewer();
  const counts = data?.counts;
  const total = counts ? totalPending(counts) : undefined;

  useEffect(() => {
    if (counts) queryClient.setQueryData(staffCountsKey(userId), counts);
  }, [counts, queryClient, userId]);

  useFocusEffect(
    useCallback(() => {
      if (refreshOnReturn.current && userId && waiting.current.size === 0) {
        refreshOnReturn.current = false;
        void refetch();
      }
    }, [refetch, userId]),
  );

  const changeDesk = (
    item: ReviewItem,
    next: ReviewItem | null,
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

  const restore = (entry: Waiting) =>
    changeDesk(
      entry.item,
      entry.next,
      (items) =>
        sortNewest([
          ...items.filter((card) => reviewKey(card) !== entry.key),
          entry.item,
        ]),
      1,
    );

  const send = async (entry: Waiting) => {
    const { key, item, action, reason, attemptKey, id, next } = entry;
    clearTimeout(entry.timer);
    if (waiting.current.get(key) !== entry) return;
    waiting.current.delete(key);
    sent.current.add(key);
    setHolding(waiting.current.size > 0);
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
      sent.current.delete(key);
      restore(entry);
      if (!(error instanceof StepUpDismissed)) {
        await fail(key, action, reason, error);
      }
    } finally {
      active.current.delete(key);
    }
    if (refillNeeded.current && waiting.current.size === 0) {
      refillNeeded.current = false;
      void refetch();
    }
  };

  const undo = (key: string) => {
    const entry = waiting.current.get(key);
    if (!entry) {
      // The app left and came back, which sends at once: say so.
      if (sent.current.has(key))
        toast.show({ title: t("undoLate"), tone: "info" });
      return;
    }
    clearTimeout(entry.timer);
    waiting.current.delete(key);
    active.current.delete(key);
    setHolding(waiting.current.size > 0);
    restore(entry);
  };

  // Leaving the app or the screen sends what is still waiting, at once. Only
  // a real leave: iOS goes `inactive` for Control Center or a call banner.
  const flushRef = useRef(() => {});
  flushRef.current = () => {
    for (const entry of [...waiting.current.values()]) void send(entry);
  };
  useEffect(() => {
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "background") flushRef.current();
    });
    return () => {
      subscription.remove();
      flushRef.current();
    };
  }, []);

  const fail = async (
    key: string,
    action: Decision,
    reason: string | undefined,
    error: unknown,
  ) => {
    const problem = await transportProblem(error);
    setFailures((current) =>
      new Map(current).set(key, {
        action,
        reason,
        problem: problem ?? "other",
      }),
    );
    haptic("error");
  };

  const decide = async (
    item: ReviewItem,
    action: Decision,
    reason?: string,
  ) => {
    const key = reviewKey(item);
    if (!userId || active.current.has(key) || desk.isFetching) return;
    active.current.add(key);
    sent.current.delete(key);
    setFailures((current) => {
      if (!current.has(key)) return current;
      const next = new Map(current);
      next.delete(key);
      return next;
    });
    // A fresh second factor comes first, so it never pops up mid-window.
    try {
      if (!(await requireStepUp())) {
        active.current.delete(key);
        return;
      }
    } catch (error) {
      active.current.delete(key);
      await fail(key, action, reason, error);
      return;
    }
    // A decision already waiting goes out now, once this one is sure to
    // follow (a dismissed second factor leaves it its Undo); the new one
    // owns the Undo.
    for (const entry of [...waiting.current.values()]) void send(entry);
    const next = afterDecision(item, action.verdict);
    const attemptKey = JSON.stringify([userId, key, action.verdict, reason]);
    const id = attempts.current.get(attemptKey) ?? requestId();
    attempts.current.set(attemptKey, id);
    changeDesk(
      item,
      next,
      (items) =>
        items.flatMap((card) =>
          reviewKey(card) === key ? (next ? [next] : []) : [card],
        ),
      -1,
    );
    const entry: Waiting = {
      key,
      item,
      next,
      action,
      reason,
      attemptKey,
      id,
      timer: setTimeout(() => void send(entry), UNDO_MS),
    };
    waiting.current.set(key, entry);
    setHolding(true);
    // One light tap as the card leaves; the success haptic would be undone by
    // an error one if the send then fails.
    haptic("light");
    toast.show({
      title: t(doneKeys[action.label], { name: item.title }),
      tone: "success",
      silent: true,
      duration: UNDO_MS,
      action: { label: t("undo"), icon: "rotateCcw", onPress: () => undo(key) },
    });
  };

  const onDecide = (item: ReviewItem, action: Decision) => {
    if (action.needsNote) {
      askDecisionNote({
        key: reviewKey(item),
        title: item.title,
        requester: item.requester,
        action,
        onSubmit: (reason) => void decide(item, action, reason),
      });
    } else void decide(item, action);
  };
  const sections = queueOrder.flatMap((queue) => {
    const items = data?.items.filter((item) => item.queue === queue) ?? [];
    return items.length ? [{ queue, items }] : [];
  });
  const report = data?.latestReport;
  // Two dates and a dash: Hermes has no `Intl.DateTimeFormat#formatRange`.
  // The period ends at the next Monday's midnight: show the Sunday before it.
  const period = report
    ? [
        new Date(report.periodStart),
        new Date(new Date(report.periodEnd).getTime() - DAY_MS),
      ]
        .map((date) => format.dateTime(date, PERIOD_DATE))
        .join(" – ")
    : "";

  return (
    <View
      style={[styles.page, { backgroundColor: colors.page, paddingTop: top }]}
    >
      {/* A sheet: the sheet bar names it, centred, with the way out on the
          row every sheet's close shares. The total is the page's figure. */}
      <SheetBar
        title={t("title")}
        scrolled={edge.scrolled}
        edgeColor={colors.page}
        onClose={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
      />
      <Animated.FlatList
        itemLayoutAnimation={LinearTransition}
        onScroll={edge.onScroll}
        scrollEventThrottle={16}
        contentContainerStyle={[
          styles.content,
          {
            paddingTop: space.sm,
            paddingLeft: Math.max(space.gutter, left),
            paddingRight: Math.max(space.gutter, right),
          },
        ]}
        data={sections}
        keyExtractor={({ queue }) => queue}
        initialNumToRender={2}
        refreshControl={
          userId && !holding ? (
            <RefreshControl
              refreshing={desk.isRefetching}
              onRefresh={() => void refetch()}
              tintColor={colors.accentInk}
            />
          ) : undefined
        }
        ListHeaderComponent={
          <View style={styles.header}>
            {counts ? (
              <Figure
                value={total ?? 0}
                id="staff-total"
                unit={t("pendingUnit")}
                style={styles.start}
              />
            ) : userId && desk.isPending && !waitingOffline ? (
              // Holds the figure's height, so the rows below do not jump.
              <SkeletonLine width={160} lineHeight={60} barHeight={32} />
            ) : null}
            {data && (waitingOffline || desk.isError) ? (
              <ErrorStateView
                layout="banner"
                error={desk.error}
                offline={waitingOffline}
                onRetry={() => void refetch()}
              />
            ) : null}
            {report ? (
              <RowGroup>
                <Row
                  icon="fileChart"
                  title={t("weekly")}
                  subtitle={[report.municipalityName, period].join("\n")}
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
        }
        ListFooterComponent={
          __DEV__ && userId ? (
            <View style={styles.dev}>
              <RowGroup>
                <Row
                  icon="shieldCheck"
                  title={t("stepUpTry")}
                  onPress={async () => {
                    const session = await authClient.getCookie();
                    if (session) void openStepUp("ask", session);
                  }}
                />
              </RowGroup>
            </View>
          ) : undefined
        }
        ListEmptyComponent={
          isPending || (userId && desk.isPending && !waitingOffline) ? (
            <View
              style={styles.skeletons}
              accessible
              accessibilityLabel={tc("loading")}
            >
              <View style={styles.skeletonTitle}>
                <SkeletonLine width="35%" lineHeight={32} barHeight={18} />
              </View>
              <RowGroup>
                <ReviewSkeleton />
                <ReviewSkeleton />
                <ReviewSkeleton />
              </RowGroup>
            </View>
          ) : !userId ? (
            <StateView icon="shieldAlert" title={t("staffOnly")} />
          ) : !data ? (
            <ErrorStateView
              layout="inline"
              offline={waitingOffline || isNetworkError(desk.error)}
              onRetry={() => void refetch()}
            />
          ) : (
            <StateView icon="checkCircle" title={t("empty")} />
          )
        }
        renderItem={({ item: { queue, items }, index }) => (
          <Reveal>
            <GroupHeader
              testID={`gestion-${queue}`}
              title={t(`queue.${queue}`)}
              first={index === 0}
              trailing={
                <View
                  accessible
                  accessibilityLabel={`${t(`queue.${queue}`)}: ${format.number(counts?.[queue] ?? items.length)}`}
                >
                  <StatusTag
                    label={format.number(counts?.[queue] ?? items.length)}
                  />
                </View>
              }
            />
            <RowGroup>
              {items.map((item) => (
                <Animated.View
                  key={reviewKey(item)}
                  layout={LinearTransition}
                  exiting={FadeOut.duration(timing.fast)}
                >
                  <ReviewCard
                    item={item}
                    failure={failures.get(reviewKey(item))}
                    onRetry={() => {
                      const failed = failures.get(reviewKey(item));
                      if (failed)
                        void decide(item, failed.action, failed.reason);
                    }}
                    expanded={attending === reviewKey(item)}
                    onToggle={() =>
                      setAttending((current) =>
                        current === reviewKey(item) ? null : reviewKey(item),
                      )
                    }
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
                </Animated.View>
              ))}
            </RowGroup>
          </Reveal>
        )}
      />
      {photoViewer.viewer}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    // At least the visible height, so an empty desk's state can sit at the
    // screen's centre instead of hugging the header.
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    paddingBottom: space.xxl,
  },
  /** One left edge: total, report; 24 before the first section. */
  header: { gap: space.md, paddingBottom: space.lg },
  start: { alignSelf: "flex-start" },
  skeletons: { gap: space.sm },
  /** The same 8 above and 12 below as a first `GroupHeader`. */
  skeletonTitle: { paddingTop: space.sm, paddingBottom: 12 },
  dev: { paddingTop: space.xl },
});
