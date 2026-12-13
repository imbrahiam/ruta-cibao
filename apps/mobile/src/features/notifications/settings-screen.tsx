import type { ApiOutputs } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Linking,
  RefreshControl,
  ScrollView,
  StyleSheet,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useBoundaries } from "@/features/map/data";
import { isNetworkError } from "@/features/offline/fallback";
import { transportProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import {
  ListRow,
  ListSection,
  ROW_GAP,
  ROW_TILE,
  Row,
  RowGroup,
} from "@/ui/list";
import { haptic } from "@/ui/pressable";
import {
  ErrorStateView,
  Notice,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { permissionGranted, registerPush } from "./push";

type Preferences = ApiOutputs["notifications"]["getPreferences"];
type ToggleKey = "caseUpdatesEnabled" | "trafficEnabled" | "emailEnabled";
type Permission = "granted" | "denied" | "undetermined" | "unknown";

/** The phone says no: why nothing will reach it, and the one way to change that. */
function PermissionWarning({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("notificationSettings");
  return (
    <Notice
      icon="bellOff"
      tone="warning"
      title={t("deniedTitle")}
      body={t("deniedBody")}
      action={{
        label: t("enableInSettings"),
        icon: "settings",
        onPress: onOpen,
        testID: "notifications-open-settings",
      }}
    />
  );
}

/** Two toggle rows as they will look: tile, two lines of words, a switch. */
function SettingsSkeleton() {
  return (
    <RowGroup>
      {[0, 1].map((row) => (
        <View key={row} style={styles.skeletonRow}>
          <Skeleton width={ROW_TILE} height={ROW_TILE} rounded={radius.field} />
          <View style={styles.skeletonText}>
            <SkeletonLine width="55%" />
            <SkeletonLine width="85%" />
          </View>
          <Skeleton width={51} height={31} rounded={radius.pill} />
        </View>
      ))}
    </RowGroup>
  );
}

export default function NotificationSettingsScreen() {
  const t = useTranslations("notificationSettings");
  const te = useTranslations("onboarding");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const { me, signedIn, isPending: sessionPending } = useMe();
  const hasEmail = me?.kind === "member" && !!me.email;
  const queryClient = useQueryClient();
  const options = orpc.notifications.getPreferences.queryOptions();
  const preferences = useQuery({ ...options, enabled: signedIn });
  const waitingOffline = preferences.fetchStatus === "paused";
  const boundaries = useBoundaries();
  const categories = useQuery(orpc.traffic.categories.queryOptions());
  const [permission, setPermission] = useState<Permission>("unknown");
  const changing = useRef(false);
  const [refreshing, setRefreshing] = useState(false);

  const openSystemSettings = async () => {
    try {
      await Linking.openSettings();
    } catch {
      toast.show({ title: t("settingsFailed"), tone: "error" });
    }
  };

  const refreshPermission = useCallback(async () => {
    try {
      const result = await Notifications.getPermissionsAsync();
      setPermission(
        permissionGranted(result)
          ? "granted"
          : result.status === "undetermined"
            ? "undetermined"
            : "denied",
      );
    } catch {
      setPermission("unknown");
    }
  }, []);

  useEffect(() => {
    void refreshPermission();
    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        void refreshPermission();
        if (signedIn) void registerPush();
      }
    });
    if (signedIn) void registerPush();
    return () => subscription.remove();
  }, [refreshPermission, signedIn]);

  // Each change lands on screen at once (the cache is the switch's state); saves
  // go out one at a time, the latest change waiting behind the one in flight,
  // so no tap is ever dropped or greyed out. A failure rolls back to the last
  // state the server confirmed and says why.
  const confirmed = useRef<Preferences | null>(null);
  const queued = useRef<{ next: Preferences; ask: boolean } | null>(null);
  const mutation = useMutation({
    ...orpc.notifications.setPreferences.mutationOptions(),
    retry: false,
    // Offline the default would park the change and show it as saved: it must
    // fail now, roll back and say so.
    networkMode: "always",
    onSuccess: (saved) => {
      confirmed.current = saved;
      if (!queued.current) queryClient.setQueryData(options.queryKey, saved);
    },
    onError: async (error) => {
      queued.current = null;
      if (confirmed.current) {
        queryClient.setQueryData(options.queryKey, confirmed.current);
      }
      const problem = await transportProblem(error);
      toast.show(
        problem === "offline"
          ? { title: tc("offline"), body: tc("offlineBody"), tone: "error" }
          : problem === "serverDown"
            ? {
                title: tc("serverDown"),
                body: tc("serverDownBody"),
                tone: "error",
              }
            : { title: t("saveFailed"), tone: "error" },
      );
    },
    onSettled: () => {
      changing.current = false;
      const waiting = queued.current;
      queued.current = null;
      if (waiting) send(waiting.next, waiting.ask);
    },
  });

  const send = (next: Preferences, askPermission: boolean) => {
    changing.current = true;
    mutation.mutate(
      { ...next, requestId: requestId() },
      {
        onSuccess: () => {
          if (askPermission) {
            void registerPush(true).finally(refreshPermission);
          }
        },
      },
    );
  };

  const save = (next: Preferences, askPermission = false) => {
    const current = queryClient.getQueryData<Preferences>(options.queryKey);
    if (!changing.current) confirmed.current = current ?? null;
    queryClient.setQueryData(options.queryKey, next);
    if (changing.current) {
      queued.current = {
        next,
        ask: askPermission || (queued.current?.ask ?? false),
      };
      return;
    }
    void queryClient.cancelQueries({ queryKey: options.queryKey });
    send(next, askPermission);
  };

  const data = preferences.data;
  const toggle = (key: ToggleKey, enabled: boolean) => {
    // The switch has no tick of its own; chips fire theirs.
    void haptic("selection");
    if (data)
      save({ ...data, [key]: enabled }, enabled && key !== "emailEnabled");
  };
  const toggleSelection = (
    key: "municipalityIds" | "categoryIds",
    id: string,
  ) => {
    if (!data) return;
    const selected = data[key].includes(id);
    if (!selected && key === "municipalityIds" && data[key].length >= 3) {
      toast.show({ title: t("municipalityLimit"), tone: "info" });
      return;
    }
    save({
      ...data,
      [key]: selected
        ? data[key].filter((item) => item !== id)
        : [...data[key], id],
    });
  };
  const permissionLabel = {
    granted: "permissionGranted",
    denied: "permissionOff",
    undetermined: "permissionUndetermined",
    unknown: "permissionUnknown",
  } as const;
  const permissionTone = {
    granted: "success",
    denied: "warning",
    undetermined: "neutral",
    unknown: "neutral",
  } as const;
  const refresh = async () => {
    setRefreshing(true);
    await Promise.allSettled([
      preferences.refetch(),
      boundaries.refetch(),
      categories.refetch(),
    ]);
    setRefreshing(false);
  };
  const filters = [
    {
      key: "municipalityIds",
      id: "municipality",
      title: "municipalities",
      items: boundaries.data?.features.map(({ properties }) => properties),
      hint: "municipalitiesHint",
      pending: boundaries.isPending && boundaries.fetchStatus !== "paused",
      failed: boundaries.isError || !boundaries.data?.features.length,
      offline: boundaries.fetchStatus === "paused",
      error: boundaries.error,
      retry: boundaries.refetch,
    },
    {
      key: "categoryIds",
      id: "category",
      title: "categories",
      items: categories.data,
      hint: "categoriesHint",
      pending: categories.isPending && categories.fetchStatus !== "paused",
      failed: categories.isError || !categories.data,
      offline: categories.fetchStatus === "paused",
      error: categories.error,
      retry: categories.refetch,
    },
  ] as const;

  const loaded = data && !preferences.isPending;
  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={[
        styles.content,
        {
          paddingLeft: space.gutter + insets.left,
          paddingRight: space.gutter + insets.right,
          paddingBottom: insets.bottom + space.xl,
        },
      ]}
      refreshControl={
        loaded ? (
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void refresh()}
            tintColor={colors.accentInk}
          />
        ) : undefined
      }
      testID="notification-settings"
    >
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      <View style={styles.column}>
        {sessionPending ||
        (signedIn && preferences.isPending && !waitingOffline) ? (
          <SettingsSkeleton />
        ) : !signedIn ? (
          <StateView
            icon="bell"
            title={t("signInTitle")}
            body={t("signInBody")}
            prominent
            action={{
              label: t("signIn"),
              icon: "user",
              onPress: () => router.push("/sign-in"),
            }}
            testID="notification-settings-signed-out"
          />
        ) : !data ? (
          <ErrorStateView
            offline={waitingOffline || isNetworkError(preferences.error)}
            onRetry={() => void preferences.refetch()}
          />
        ) : (
          <Reveal style={styles.column}>
            <Text variant="callout" tone="secondary">
              {t("intro")}
            </Text>
            {permission === "denied" ? (
              <PermissionWarning onOpen={() => void openSystemSettings()} />
            ) : null}
            {permission === "undetermined" ? (
              <Notice
                icon="bell"
                title={te("notificationsTitle")}
                body={te("notificationsBody")}
                action={{
                  label: te("enableNotifications"),
                  icon: "bell",
                  onPress: () =>
                    void registerPush(true).finally(refreshPermission),
                  testID: "notifications-enable",
                }}
              />
            ) : null}
            {/* Titled like "En este dispositivo" below, so the page's two
                groups read at one size and the filters inside stay labels. */}
            <ListSection title={t("received")}>
              <Row
                title={t("caseUpdates")}
                subtitle={t("caseHint")}
                icon="chat"
                toggle={{
                  value: data.caseUpdatesEnabled,
                  onChange: (value) => toggle("caseUpdatesEnabled", value),
                }}
                testID="notifications-case"
              />
              <Row
                title={t("traffic")}
                subtitle={t("trafficHint")}
                icon="trafficCone"
                toggle={{
                  value: data.trafficEnabled,
                  onChange: (value) => toggle("trafficEnabled", value),
                }}
                testID="notifications-traffic"
              />
              {data.trafficEnabled ? (
                <View style={styles.filters}>
                  {filters.map((filter) => {
                    const picked = data[filter.key].length;
                    const atLimit =
                      filter.key === "municipalityIds" && picked >= 3;
                    return (
                      <View key={filter.key} style={styles.filter}>
                        <View style={styles.filterHead}>
                          <Text
                            variant="label"
                            accessibilityRole="header"
                            style={styles.filterTitle}
                          >
                            {t(filter.title)}
                          </Text>
                          {filter.key === "municipalityIds" ? (
                            <Text variant="callout" tone="secondary" tabular>
                              {t("municipalitiesCount", { count: picked })}
                            </Text>
                          ) : null}
                        </View>
                        <Text variant="callout" tone="secondary">
                          {t(filter.hint)}
                        </Text>
                        {filter.pending ? (
                          <Skeleton
                            width="100%"
                            height={40}
                            rounded={radius.pill}
                          />
                        ) : filter.failed ? (
                          <ErrorStateView
                            layout="inline"
                            title={t("filtersFailed")}
                            offline={filter.offline}
                            error={filter.error ?? undefined}
                            onRetry={() => void filter.retry()}
                          />
                        ) : (
                          <View style={styles.chips}>
                            {filter.key === "categoryIds" ? (
                              <Chip
                                label={t("allCategories")}
                                selected={data.categoryIds.length === 0}
                                onPress={() =>
                                  save({ ...data, categoryIds: [] })
                                }
                                testID="notifications-categories-all"
                              />
                            ) : null}
                            {filter.items?.map(({ id, name }) => {
                              const selected = data[filter.key].includes(id);
                              return (
                                <Chip
                                  key={id}
                                  label={name}
                                  selected={selected}
                                  // Three picked: the rest wait for one to go.
                                  disabled={atLimit && !selected}
                                  onPress={() =>
                                    toggleSelection(filter.key, id)
                                  }
                                  testID={`notifications-${filter.id}-${id}`}
                                />
                              );
                            })}
                          </View>
                        )}
                      </View>
                    );
                  })}
                </View>
              ) : null}
              {hasEmail ? (
                <Row
                  title={t("email")}
                  subtitle={t("emailHint")}
                  icon="mail"
                  toggle={{
                    value: data.emailEnabled,
                    onChange: (value) => toggle("emailEnabled", value),
                  }}
                  testID="notifications-email"
                />
              ) : null}
            </ListSection>
            <ListSection title={t("device")} footer={t("permissionHint")}>
              <ListRow
                title={t("permissionRow")}
                chip={{
                  label: t(permissionLabel[permission]),
                  tone: permissionTone[permission],
                }}
                icon="settings"
                onPress={
                  permission === "denied"
                    ? () => void openSystemSettings()
                    : undefined
                }
                testID="notifications-permission"
              />
            </ListSection>
          </Reveal>
        )}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: { flexGrow: 1, paddingTop: space.gutter },
  /** The reading column: capped and centred, and tall enough to centre a state. */
  column: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    gap: space.lg,
  },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    paddingHorizontal: space.md,
    paddingVertical: 12,
  },
  skeletonText: { flex: 1 },
  filters: { padding: space.md, gap: space.lg },
  filter: { gap: space.sm },
  filterHead: { flexDirection: "row", alignItems: "center", gap: space.sm },
  filterTitle: { flex: 1 },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
