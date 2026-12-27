import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeInDown,
  FadeOut,
  LinearTransition,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { ContentMenu } from "@/features/safety/content-menu";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { GroupHeader, RowGroup } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, space, timing } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const PAGE_SIZE = 20;

/** How long the red "Eliminar" waits for its second tap. */
const CONFIRM_WINDOW = 4000;

/**
 * The public thread under a case, oldest first. More arrive on request; your
 * own comments can be taken down (the bin turns into a red "Eliminar" that
 * asks for a second tap), anyone else's reported or their author hidden.
 * `official` is true when official replies already stand above, so an empty
 * thread says nothing. Rows make room as comments come and go: a removed one
 * fades out and the rest slide up; your new one fades in from above.
 * `compose` is the way to write one: the empty thread offers it as its own
 * next step, otherwise it is a tonal pill under the comments.
 */
export function CommentThread({
  slug,
  official,
  compose,
}: {
  slug: string;
  official: boolean;
  compose?: { label: string; onPress: () => void; testID?: string };
}) {
  const t = useTranslations("comments");
  const tc = useTranslations("common");
  const tn = useTranslations("consultations");
  const ago = useAgo();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { signedIn } = useMe();
  const [removed, setRemoved] = useState<ReadonlySet<string>>(new Set());
  const [confirming, setConfirming] = useState<string | null>(null);

  const comments = useInfiniteQuery(
    orpc.comments.list.infiniteOptions({
      input: (offset: number) => ({
        kind: "consultation" as const,
        ref: slug,
        offset,
        limit: PAGE_SIZE,
      }),
      initialPageParam: 0,
      getNextPageParam: (last, _pages, lastOffset) => {
        const next = lastOffset + last.items.length;
        return last.items.length > 0 && next < last.total ? next : undefined;
      },
    }),
  );

  // Signing in or out changes which comments are yours.
  const first = useRef(true);
  const { refetch } = comments;
  // biome-ignore lint/correctness/useExhaustiveDependencies: only a sign-in change refetches.
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    void refetch();
  }, [signedIn]);

  // Rows on screen when the thread first loads never animate in.
  const loaded = useRef(false);
  useEffect(() => {
    if (comments.isSuccess) loaded.current = true;
  }, [comments.isSuccess]);

  useEffect(() => {
    if (!confirming) return;
    const timer = setTimeout(() => setConfirming(null), CONFIRM_WINDOW);
    return () => clearTimeout(timer);
  }, [confirming]);

  const remove = useMutation(
    orpc.comments.delete.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.comments.key() });
        void queryClient.invalidateQueries({
          queryKey: orpc.consultations.key(),
        });
      },
      onError: (_error, input) => {
        setRemoved((current) => {
          const next = new Set(current);
          next.delete(input.commentId);
          return next;
        });
        toast.show({ title: t("actionFailed"), tone: "error" });
      },
    }),
  );

  const deleteComment = (id: string) => {
    setConfirming(null);
    setRemoved((current) => new Set(current).add(id));
    remove.mutate({ commentId: id });
  };

  // Pages are offsets: a comment posted meanwhile shifts the next page, so
  // the same one can come twice. Each shows once.
  const seen = new Set<string>();
  const items = (
    comments.data?.pages.flatMap((page) => page.items) ?? []
  ).filter((comment) => {
    if (removed.has(comment.id) || seen.has(comment.id)) return false;
    seen.add(comment.id);
    return true;
  });
  const total = comments.data?.pages[0]?.total ?? 0;
  // Offline with nothing cached the query waits (paused) instead of failing.
  const stalled = comments.isPending && comments.fetchStatus === "paused";

  const empty = !comments.isPending && !comments.isError && items.length === 0;
  const composer = compose ? (
    <PillButton
      icon="penLine"
      kind="tonal"
      label={compose.label}
      onPress={compose.onPress}
      testID={compose.testID}
    />
  ) : null;

  if (official && empty) return composer;

  return (
    <View style={styles.thread}>
      <GroupHeader title={t("title")} first />
      {comments.isPending && !stalled ? (
        <RowGroup>
          {[0, 1, 2].map((key) => (
            <View key={key} style={styles.row}>
              <Skeleton width={44} height={44} rounded={radius.pill} />
              <View style={styles.body}>
                <Skeleton width="40%" height={14} />
                <Skeleton width="90%" height={16} />
              </View>
            </View>
          ))}
        </RowGroup>
      ) : (comments.isError || stalled) && items.length === 0 ? (
        <ErrorStateView
          error={comments.error}
          offline={stalled || isNetworkError(comments.error)}
          layout="inline"
          onRetry={() => void refetch()}
        />
      ) : items.length === 0 ? (
        <StateView
          icon="chat"
          title={t("empty")}
          body={compose ? t("emptyBody") : undefined}
          action={
            compose
              ? {
                  label: compose.label,
                  icon: "penLine",
                  onPress: compose.onPress,
                  testID: compose.testID,
                }
              : undefined
          }
        />
      ) : (
        <RowGroup>
          {items.map((comment) => (
            <Animated.View
              key={comment.id}
              layout={MAKE_ROOM}
              exiting={LEAVE}
              entering={loaded.current && comment.isMine ? ARRIVE : undefined}
              style={styles.row}
            >
              <PersonAvatar
                name={comment.author}
                image={comment.authorImage}
                size={44}
              />
              <View style={styles.body}>
                <View style={styles.head}>
                  <Text
                    variant="bodyStrong"
                    numberOfLines={1}
                    style={styles.name}
                  >
                    {comment.isMine ? tn("you") : comment.author}
                  </Text>
                  <Text variant="callout" tone="secondary">
                    {ago(comment.createdAt)}
                  </Text>
                </View>
                <Text>{comment.body}</Text>
              </View>
              {!comment.isMine ? (
                <ContentMenu
                  target={{ kind: "comment", ref: comment.id }}
                  onHidden={() => void refetch()}
                />
              ) : confirming === comment.id ? (
                <PillButton
                  icon="trash"
                  label={t("delete")}
                  kind="danger"
                  compact
                  fill={false}
                  haptic="light"
                  onPress={() => deleteComment(comment.id)}
                />
              ) : (
                <IconButton
                  icon="trash"
                  label={t("delete")}
                  onPress={() => setConfirming(comment.id)}
                />
              )}
            </Animated.View>
          ))}
        </RowGroup>
      )}
      {comments.hasNextPage && items.length < total ? (
        <PillButton
          icon="chevronDown"
          label={comments.isFetchNextPageError ? tc("retry") : t("more")}
          kind="tonal"
          fill={false}
          loading={comments.isFetchingNextPage}
          onPress={() => void comments.fetchNextPage()}
        />
      ) : null}
      {empty ? null : composer}
    </View>
  );
}

const MAKE_ROOM = LinearTransition.duration(timing.base);
const LEAVE = FadeOut.duration(timing.fast);
const ARRIVE = FadeInDown.duration(timing.base);

const styles = StyleSheet.create({
  thread: { gap: space.sm, alignSelf: "stretch" },
  row: {
    flexDirection: "row",
    gap: 12,
    alignItems: "flex-start",
    padding: space.md,
  },
  body: { flex: 1, gap: 4 },
  head: {
    flexDirection: "row",
    alignItems: "baseline",
    flexWrap: "wrap",
    columnGap: space.sm,
  },
  name: { flexShrink: 1 },
});
