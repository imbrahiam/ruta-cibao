import {
  useInfiniteQuery,
  useMutation,
  useQueryClient,
} from "@tanstack/react-query";
import { router } from "expo-router";
import { Ellipsis, MessageCircle } from "lucide-react-native";
import { useEffect, useRef } from "react";
import { Alert, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { PublicProfileButton } from "@/features/consultations/public-profile-button";
import { useAgo } from "@/i18n/ago";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { PersonAvatar } from "@/ui/people";
import { Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const PAGE_SIZE = 20;

/**
 * The public thread under a case, oldest first. More arrive on request; your
 * own comments can be taken down, anyone else's reported. `official` is true
 * when official replies already stand above, so an empty thread says nothing.
 */
export function CommentThread({
  slug,
  official,
}: {
  slug: string;
  official: boolean;
}) {
  const t = useTranslations("comments");
  const tc = useTranslations("common");
  const tn = useTranslations("consultations");
  const ago = useAgo();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { signedIn } = useMe();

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

  const remove = useMutation(
    orpc.comments.delete.mutationOptions({
      onSuccess: () => {
        void queryClient.invalidateQueries({ queryKey: orpc.comments.key() });
        void queryClient.invalidateQueries({
          queryKey: orpc.consultations.key(),
        });
      },
      onError: () => toast.show({ title: t("actionFailed"), tone: "error" }),
    }),
  );

  const options = (comment: { id: string; isMine: boolean }) => {
    if (comment.isMine) {
      Alert.alert(t("options"), undefined, [
        {
          text: t("delete"),
          style: "destructive",
          onPress: () => remove.mutate({ commentId: comment.id }),
        },
        { text: tc("cancel"), style: "cancel" },
      ]);
      return;
    }
    Alert.alert(t("options"), undefined, [
      {
        text: t("report"),
        onPress: () =>
          router.push({
            pathname: "/safety/report",
            params: { kind: "comment", ref: comment.id },
          }),
      },
      { text: tc("cancel"), style: "cancel" },
    ]);
  };

  const items = comments.data?.pages.flatMap((page) => page.items) ?? [];
  const total = comments.data?.pages[0]?.total ?? 0;

  return (
    <View style={styles.thread}>
      <Text variant="title3" accessibilityRole="header">
        {t("title")}
      </Text>
      {comments.isPending ? (
        <View style={styles.rows}>
          {[0, 1, 2].map((key) => (
            <View key={key} style={styles.row}>
              <Skeleton width={36} height={36} rounded={18} />
              <View style={styles.body}>
                <Skeleton width="40%" height={14} />
                <Skeleton width="90%" height={16} />
              </View>
            </View>
          ))}
        </View>
      ) : comments.isError ? (
        <StateView
          title={tc("errorTitle")}
          tone="danger"
          action={{ label: tc("retry"), onPress: () => void refetch() }}
        />
      ) : items.length === 0 ? (
        official ? null : (
          <StateView icon={MessageCircle} title={t("empty")} />
        )
      ) : (
        <View style={styles.rows}>
          {items.map((comment) => (
            <View key={comment.id} style={styles.row}>
              <PublicProfileButton
                id={comment.id}
                name={comment.author}
                image={comment.authorImage}
              >
                <PersonAvatar
                  name={comment.author}
                  image={comment.authorImage}
                  size={36}
                />
              </PublicProfileButton>
              <View style={styles.body}>
                <View style={styles.head}>
                  <Text
                    variant="bodyStrong"
                    numberOfLines={1}
                    style={styles.name}
                  >
                    {comment.isMine ? tn("you") : comment.author}
                  </Text>
                  <Text variant="callout" tone="tertiary">
                    {ago(comment.createdAt)}
                  </Text>
                </View>
                <Text>{comment.body}</Text>
              </View>
              <IconButton
                icon={Ellipsis}
                label={t("options")}
                onPress={() => options(comment)}
                size={36}
                haptic="selection"
              />
            </View>
          ))}
        </View>
      )}
      {comments.hasNextPage && items.length < total ? (
        <PillButton
          label={tc("seeAll")}
          kind="tonal"
          compact
          fill={false}
          loading={comments.isFetchingNextPage}
          onPress={() => void comments.fetchNextPage()}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  thread: { gap: space.md },
  rows: { gap: 18 },
  row: { flexDirection: "row", gap: 12, alignItems: "flex-start" },
  body: { flex: 1, gap: 4 },
  head: { flexDirection: "row", alignItems: "baseline", gap: 8 },
  name: { flexShrink: 1 },
});
