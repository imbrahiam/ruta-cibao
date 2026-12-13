import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { askConfirm } from "@/ui/confirm";
import { ACTIVITY_LEAD, ActivityRow, ROW_GAP, RowGroup } from "@/ui/list";
import { PersonAvatar } from "@/ui/people";
import {
  ErrorStateView,
  Notice,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { metrics, radius, space, timing, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { refreshHiddenTargets } from "./hidden-targets";

/** The authors this person hid, with a way to undo each. Reached from Account. */
export function BlockedScreen() {
  const t = useTranslations("safety");
  const tu = useTranslations("safetyUi");
  const tc = useTranslations("common");
  const ta = useTranslations("account");
  const { colors } = useTheme();
  const { left, right } = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const { signedIn } = useMe();
  const blocks = useQuery({
    ...orpc.safety.blocks.queryOptions(),
    enabled: signedIn,
  });

  const unblock = useMutation(
    orpc.safety.unblock.mutationOptions({
      onSuccess: async () => {
        await Promise.all([
          queryClient.invalidateQueries({
            queryKey: orpc.safety.blocks.key(),
          }),
          refreshHiddenTargets(queryClient),
        ]);
        // What was hidden may now be shown again.
        for (const key of [
          orpc.places.key(),
          orpc.traffic.key(),
          orpc.routes.key(),
          orpc.consultations.key(),
        ]) {
          void queryClient.invalidateQueries({ queryKey: key });
        }
        toast.show({ title: t("blocks.unblocked") });
      },
      onError: () =>
        toast.show({ title: tu("unblockedFailed"), tone: "error" }),
    }),
  );

  const confirmUnblock = (id: string, name: string) =>
    askConfirm({
      title: tu("unblockTitle", { name }),
      message: tu("unblockBody"),
      confirmLabel: t("blocks.unblock"),
      cancelLabel: tc("cancel"),
      onConfirm: () => unblock.mutate({ requestId: requestId(), blockId: id }),
    });

  const items = blocks.data ?? [];
  // Offline with nothing cached the query waits (paused) instead of failing.
  const stalled = blocks.isPending && blocks.fetchStatus === "paused";

  return (
    <>
      <Stack.Screen
        options={{ title: t("blocks.title"), headerLargeTitleEnabled: false }}
      />
      <ScrollView
        contentInsetAdjustmentBehavior="automatic"
        style={{ backgroundColor: colors.page }}
        contentContainerStyle={[
          styles.content,
          {
            paddingLeft: Math.max(space.gutter, left),
            paddingRight: Math.max(space.gutter, right),
          },
        ]}
        refreshControl={
          <RefreshControl
            refreshing={blocks.isRefetching}
            onRefresh={() => void blocks.refetch()}
            tintColor={colors.accentInk}
          />
        }
      >
        {!signedIn ? (
          <StateView
            icon="eyeOff"
            title={t("blocks.signIn")}
            action={{
              label: ta("signIn"),
              icon: "logIn",
              onPress: () => router.push("/sign-in"),
            }}
          />
        ) : blocks.isPending && !stalled ? (
          <View
            style={styles.list}
            accessible
            accessibilityLabel={tc("loading")}
          >
            <RowGroup>
              {[0, 1, 2].map((row) => (
                <View key={row} style={styles.skeletonRow}>
                  <Skeleton
                    width={ACTIVITY_LEAD}
                    height={ACTIVITY_LEAD}
                    rounded={ACTIVITY_LEAD / 2}
                  />
                  <View style={styles.skeletonText}>
                    <SkeletonLine width="55%" lineHeight={24} barHeight={16} />
                  </View>
                  <Skeleton width={96} height={40} rounded={radius.pill} />
                </View>
              ))}
            </RowGroup>
          </View>
        ) : (blocks.isError || stalled) && !blocks.data ? (
          <ErrorStateView
            offline={stalled || isNetworkError(blocks.error)}
            onRetry={() => void blocks.refetch()}
          />
        ) : items.length === 0 ? (
          <Reveal style={styles.fill}>
            <StateView
              icon="eyeOff"
              title={t("blocks.empty")}
              body={t("blocks.emptyBody")}
            />
          </Reveal>
        ) : (
          <Reveal style={styles.list}>
            <Notice icon="eyeOff" body={t("blocks.intro")} />
            <RowGroup>
              {items.map((item) => {
                const name = item.displayName ?? t("blocks.unnamed");
                return (
                  <Animated.View
                    key={item.id}
                    exiting={FadeOut.duration(timing.fast)}
                    layout={LinearTransition.duration(timing.base)}
                  >
                    <ActivityRow
                      title={name}
                      testID={`blocked-${item.id}`}
                      leading={
                        <PersonAvatar name={name} size={ACTIVITY_LEAD} />
                      }
                      trailing={
                        <PillButton
                          icon="eye"
                          label={t("blocks.unblock")}
                          kind="tonal"
                          compact
                          fill={false}
                          loading={
                            unblock.isPending &&
                            unblock.variables?.blockId === item.id
                          }
                          disabled={unblock.isPending}
                          testID={`unblock-${item.id}`}
                          onPress={() => confirmUnblock(item.id, name)}
                        />
                      }
                    />
                  </Animated.View>
                );
              })}
            </RowGroup>
          </Reveal>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    paddingVertical: space.gutter,
  },
  fill: { flexGrow: 1 },
  list: { gap: space.md },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingHorizontal: space.md,
    paddingVertical: space.md,
  },
  skeletonText: { flex: 1 },
});
