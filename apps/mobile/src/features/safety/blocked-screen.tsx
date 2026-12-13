import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Stack } from "expo-router";
import { Alert, RefreshControl, ScrollView, StyleSheet } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { ListSection, Row } from "@/ui/list";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { space, timing, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { refreshHiddenTargets } from "./hidden-targets";

/** The authors this person hid, with a way to undo each. Reached from Account. */
export function BlockedScreen() {
  const t = useTranslations("safety");
  const tu = useTranslations("safetyUi");
  const tc = useTranslations("common");
  const { colors } = useTheme();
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
    Alert.alert(tu("unblockTitle", { name }), tu("unblockBody"), [
      { text: tc("cancel"), style: "cancel" },
      {
        text: t("blocks.unblock"),
        onPress: () => unblock.mutate({ requestId: requestId(), blockId: id }),
      },
    ]);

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
        contentContainerStyle={styles.content}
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
            title={t("blocks.title")}
            body={t("blocks.signIn")}
          />
        ) : blocks.isPending && !stalled ? (
          <Skeleton height={56} />
        ) : (blocks.isError || stalled) && !blocks.data ? (
          <ErrorStateView
            offline={stalled || isNetworkError(blocks.error)}
            onRetry={() => void blocks.refetch()}
          />
        ) : items.length === 0 ? (
          <StateView
            icon="eyeOff"
            title={t("blocks.empty")}
            body={t("blocks.emptyBody")}
          />
        ) : (
          <ListSection footer={t("blocks.intro")}>
            {items.map((item) => {
              const name = item.displayName ?? t("blocks.unnamed");
              return (
                <Animated.View
                  key={item.id}
                  exiting={FadeOut.duration(timing.fast)}
                  layout={LinearTransition.duration(timing.base)}
                >
                  <Row
                    title={name}
                    icon="user"
                    testID={`blocked-${item.id}`}
                    accessory={
                      <PillButton
                        icon="eye"
                        label={t("blocks.unblock")}
                        kind="quiet"
                        fill={false}
                        disabled={unblock.isPending}
                        loading={
                          unblock.isPending &&
                          unblock.variables?.blockId === item.id
                        }
                        testID={`unblock-${item.id}`}
                        onPress={() => confirmUnblock(item.id, name)}
                      />
                    }
                  />
                </Animated.View>
              );
            })}
          </ListSection>
        )}
      </ScrollView>
    </>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, padding: space.gutter, gap: space.md },
});
