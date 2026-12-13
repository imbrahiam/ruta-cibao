import type { ApiOutputs } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router, Stack } from "expo-router";
import { Fragment, useCallback, useEffect, useRef, useState } from "react";
import {
  AppState,
  Linking,
  ScrollView,
  StyleSheet,
  Switch,
  View,
} from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useBoundaries } from "@/features/map/data";
import { isNetworkError } from "@/features/offline/fallback";
import { transportProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Button, PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { ListRow, type ListRowProps, ListSection } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Chip } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { permissionGranted, registerPush } from "./push";

type Preferences = ApiOutputs["notifications"]["getPreferences"];
type ToggleKey = "caseUpdatesEnabled" | "trafficEnabled" | "emailEnabled";
type Permission = "granted" | "denied" | "undetermined" | "unknown";

function ToggleRow({
  title,
  subtitle,
  icon,
  value,
  disabled,
  onChange,
  testID,
}: Pick<ListRowProps, "title" | "subtitle" | "icon"> & {
  testID: string;
  value: boolean;
  disabled: boolean;
  onChange: (value: boolean) => void;
}) {
  const { colors } = useTheme();
  // The visual row is hidden from assistive tech: the Switch carries the same
  // label/hint and is the single focusable, operable element.
  return (
    <View style={styles.toggleRow}>
      <View
        style={styles.rowLabel}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
      >
        <ListRow title={title} subtitle={subtitle} icon={icon} />
      </View>
      <View style={styles.switchTarget}>
        <Switch
          testID={testID}
          accessibilityLabel={title}
          accessibilityHint={subtitle}
          value={value}
          disabled={disabled}
          onValueChange={onChange}
          trackColor={{ true: colors.accent }}
        />
      </View>
    </View>
  );
}

/** The phone says no: why nothing will reach it, and the one way to change that. */
function PermissionWarning({ onOpen }: { onOpen: () => void }) {
  const t = useTranslations("notificationSettings");
  const { colors } = useTheme();
  return (
    <Card style={styles.warning}>
      <View style={styles.warningLead}>
        <View style={[styles.tile, { backgroundColor: colors.warningSoft }]}>
          <Icon name="bellOff" size={22} color="warningInk" weight="semibold" />
        </View>
        <Text variant="heading" style={styles.warningTitle}>
          {t("deniedTitle")}
        </Text>
      </View>
      <PillButton
        label={t("enableInSettings")}
        icon="settings"
        kind="tonal"
        compact
        fill={false}
        onPress={onOpen}
        testID="notifications-open-settings"
      />
    </Card>
  );
}

export default function NotificationSettingsScreen() {
  const t = useTranslations("notificationSettings");
  const te = useTranslations("onboarding");
  const tc = useTranslations("common");
  const { colors } = useTheme();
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

  const mutation = useMutation({
    ...orpc.notifications.setPreferences.mutationOptions(),
    retry: false,
    // Offline the default would park the change and show it as saved: it must
    // fail now, roll back and say so.
    networkMode: "always",
    onMutate: async (input) => {
      await queryClient.cancelQueries({ queryKey: options.queryKey });
      const previous = queryClient.getQueryData<Preferences>(options.queryKey);
      const { requestId: _id, ...next } = input;
      queryClient.setQueryData(options.queryKey, next);
      return { previous };
    },
    onSuccess: (saved) => {
      queryClient.setQueryData(options.queryKey, saved);
    },
    onError: async (error, _input, context) => {
      if (context?.previous) {
        queryClient.setQueryData(options.queryKey, context.previous);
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
    },
  });

  const save = (next: Preferences, askPermission = false) => {
    if (changing.current) return;
    changing.current = true;
    haptic("selection");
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

  const data = preferences.data;
  const toggle = (key: ToggleKey, enabled: boolean) => {
    if (data)
      save({ ...data, [key]: enabled }, enabled && key !== "emailEnabled");
  };
  const toggleSelection = (
    key: "municipalityIds" | "categoryIds",
    id: string,
  ) => {
    if (!data || changing.current) return;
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
  // With the phone's permission off, a push toggle only reaches the app itself.
  const pushHint = (hint: string) =>
    permission === "denied" ? t("pushInAppOnly") : hint;
  const filters = [
    {
      key: "municipalityIds",
      id: "municipality",
      title: "municipalities",
      items: boundaries.data?.features.map(({ properties }) => properties),
      pending: boundaries.isPending && boundaries.fetchStatus !== "paused",
      failed: boundaries.isError || !boundaries.data?.features.length,
      retry: boundaries.refetch,
    },
    {
      key: "categoryIds",
      id: "category",
      title: "categories",
      items: categories.data,
      pending: categories.isPending && categories.fetchStatus !== "paused",
      failed: categories.isError || !categories.data,
      retry: categories.refetch,
    },
  ] as const;

  return (
    <ScrollView
      contentInsetAdjustmentBehavior="automatic"
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={styles.content}
      testID="notification-settings"
    >
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      {sessionPending ||
      (signedIn && preferences.isPending && !waitingOffline) ? (
        <View style={styles.loading}>
          <Skeleton width="100%" height={100} />
          <Skeleton width="100%" height={150} />
        </View>
      ) : !signedIn ? (
        <StateView
          icon="bell"
          title={t("signInTitle")}
          body={t("signInBody")}
          action={{
            label: t("signIn"),
            onPress: () => router.push("/sign-in"),
          }}
        />
      ) : !data ? (
        <ErrorStateView
          offline={waitingOffline || isNetworkError(preferences.error)}
          onRetry={() => void preferences.refetch()}
        />
      ) : (
        <>
          <Text tone="secondary">{t("intro")}</Text>
          {permission === "denied" ? (
            <PermissionWarning onOpen={() => void openSystemSettings()} />
          ) : null}
          {permission === "undetermined" ? (
            <ListSection>
              <ListRow
                title={te("enableNotifications")}
                icon="bell"
                onPress={() =>
                  void registerPush(true).finally(refreshPermission)
                }
                testID="notifications-enable"
              />
            </ListSection>
          ) : null}
          <ListSection
            footer={data.trafficEnabled ? t("municipalitiesHint") : undefined}
          >
            <ToggleRow
              title={t("caseUpdates")}
              subtitle={pushHint(t("caseHint"))}
              icon="chat"
              value={data.caseUpdatesEnabled}
              disabled={mutation.isPending}
              onChange={(value) => toggle("caseUpdatesEnabled", value)}
              testID="notifications-case"
            />
            <ToggleRow
              title={t("traffic")}
              subtitle={pushHint(t("trafficHint"))}
              icon="trafficCone"
              value={data.trafficEnabled}
              disabled={mutation.isPending}
              onChange={(value) => toggle("trafficEnabled", value)}
              testID="notifications-traffic"
            />
            {data.trafficEnabled ? (
              <View style={styles.filters}>
                {filters.map((filter) => (
                  <Fragment key={filter.key}>
                    <Text
                      variant="subhead"
                      weight="600"
                      accessibilityRole="header"
                    >
                      {t(filter.title)}
                    </Text>
                    {filter.key === "categoryIds" ? (
                      <Text variant="footnote" tone="secondary">
                        {t("categoriesHint")}
                      </Text>
                    ) : null}
                    {filter.pending ? (
                      <Skeleton width="100%" height={48} />
                    ) : filter.failed ? (
                      <Button
                        label={t("retry")}
                        icon="refresh"
                        variant="tertiary"
                        onPress={() => void filter.retry()}
                        accessibilityHint={t("filtersFailed")}
                      />
                    ) : (
                      <View style={styles.chips}>
                        {filter.key === "categoryIds" ? (
                          <Chip
                            label={t("allCategories")}
                            selected={data.categoryIds.length === 0}
                            onPress={() => save({ ...data, categoryIds: [] })}
                            testID="notifications-categories-all"
                          />
                        ) : null}
                        {filter.items?.map(({ id, name }) => (
                          <Chip
                            key={id}
                            label={name}
                            selected={data[filter.key].includes(id)}
                            onPress={() => toggleSelection(filter.key, id)}
                            testID={`notifications-${filter.id}-${id}`}
                          />
                        ))}
                      </View>
                    )}
                  </Fragment>
                ))}
              </View>
            ) : null}
            {hasEmail ? (
              <ToggleRow
                title={t("email")}
                subtitle={t("emailHint")}
                icon="mail"
                value={data.emailEnabled}
                disabled={mutation.isPending}
                onChange={(value) => toggle("emailEnabled", value)}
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
              testID="notifications-permission"
            />
          </ListSection>
        </>
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  content: {
    padding: space.gutter,
    gap: space.lg,
    paddingBottom: space.xxl + space.xl,
  },
  loading: { gap: space.lg },
  warning: { gap: space.md },
  warningLead: { flexDirection: "row", alignItems: "center", gap: space.md },
  warningTitle: { flex: 1 },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  toggleRow: { flexDirection: "row", alignItems: "center" },
  rowLabel: { flex: 1 },
  switchTarget: {
    minHeight: 48,
    minWidth: 48,
    justifyContent: "center",
    marginRight: space.md,
  },
  filters: { padding: space.md, gap: space.md },
  chips: { flexDirection: "row", flexWrap: "wrap", gap: space.md },
});
