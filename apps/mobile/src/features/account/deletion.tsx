import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { signOutLocally, useMe } from "@/features/auth/session";
import { clearDrafts } from "@/features/offline/drafts";
import { clearOutboxForUser } from "@/features/offline/outbox";
import { describeProblem } from "@/features/offline/transport";
import { api, orpc } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { EmptyState, Skeleton } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Badge } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";

/** Maximum session age accepted by `me.requestDeletion` on the server. */
const FRESH_SESSION_MS = 5 * 60_000;

/**
 * Keychain slot where the deletion receipt UUID is written BEFORE sending
 * `me.requestDeletion`, so a lost acknowledgement or revoked session never
 * loses the receipt needed to poll `me.deletionStatus`.
 */
const DELETION_RECEIPT_KEY = "account.deletion-receipt";

/**
 * Private device storage keys written by Better Auth and native push.
 * Public offline database keys are intentionally excluded so downloaded
 * provincial snapshots remain usable when signed out.
 */
const PRIVATE_SECURE_STORE_KEYS = [
  "rutacibao_cookie",
  "rutacibao_session_data",
  "rutacibao_last_login_method",
  "notifications.installation-id",
  "notifications.contribution-prompted",
  "auth.last-viewer",
] as const;

const CHUNK_PREFIX = "ba-chunks:";

const REASONS = [
  "recent_authentication_required",
  "last_administrator",
  "rate_limited",
  "not_found",
] as const;

const DELETION_DETAILS = [
  {
    title: "deletedTitle",
    icon: "trash",
    color: "dangerInk",
    bullets: ["deletedAccount", "deletedContributions", "deletedDevice"],
  },
  {
    title: "keptTitle",
    icon: "building",
    color: "textSecondary",
    bullets: ["keptResponses", "keptDirectory", "keptAudit"],
  },
] as const;

type DeletionErrorKey = (typeof REASONS)[number] | "generic";

function deletionErrorKey(error: unknown): DeletionErrorKey {
  if (!(error instanceof ORPCError)) return "generic";
  const reason = (error.data as { reason?: unknown } | undefined)?.reason;
  const matched = REASONS.find((known) => known === reason);
  if (matched) return matched;
  if (error.code === "TOO_MANY_REQUESTS") return "rate_limited";
  if (error.code === "NOT_FOUND") return "not_found";
  return "generic";
}

function isSessionFresh(createdAt: Date | string | null | undefined): boolean {
  const now = Date.now();
  if (!createdAt) return false;
  const timestamp =
    createdAt instanceof Date
      ? createdAt.getTime()
      : new Date(createdAt).getTime();
  return Number.isFinite(timestamp) && now - timestamp <= FRESH_SESSION_MS;
}

function matchesConfirmationWord(typed: string, expected: string): boolean {
  const cleanExpected = expected.trim().toLocaleUpperCase("es-DO");
  if (!cleanExpected) return false;
  return typed.trim().toLocaleUpperCase("es-DO") === cleanExpected;
}

const saveDeletionReceipt = (id: string) =>
  SecureStore.setItemAsync(DELETION_RECEIPT_KEY, id);
const clearDeletionReceipt = () =>
  SecureStore.deleteItemAsync(DELETION_RECEIPT_KEY).catch(() => undefined);

async function deleteSecureStoreKeyAndChunks(key: string): Promise<void> {
  try {
    const raw = await SecureStore.getItemAsync(key);
    if (raw?.startsWith(CHUNK_PREFIX)) {
      const count = Number(raw.slice(CHUNK_PREFIX.length));
      if (Number.isInteger(count) && count > 0 && count <= 32) {
        for (let i = 0; i < count; i += 1) {
          await SecureStore.deleteItemAsync(`${key}.${i}`).catch(
            () => undefined,
          );
        }
      }
    }
    await SecureStore.deleteItemAsync(key);
  } catch {
    // expected: keychain entries may already be absent.
  }
}

/**
 * Removes what belongs to the account: session and push keys from the keychain,
 * queued contribution payloads from the encrypted outbox, and form drafts. The
 * public offline snapshot is not private and stays.
 */
export async function clearPrivateStorage(): Promise<void> {
  clearDrafts();
  await Promise.all([
    ...PRIVATE_SECURE_STORE_KEYS.map(deleteSecureStoreKeyAndChunks),
    clearOutboxForUser(),
  ]);
}

type ActiveReceipt = {
  deletionId: string;
  status: "pending" | "completed";
};

export function DeleteAccountScreen() {
  const t = useTranslations("accountDeletion");
  const tc = useTranslations("common");
  const ta = useTranslations("account");
  const delErrors = useTranslations("errors.deletion");
  const { colors } = useTheme();
  const { bottom } = useSafeAreaInsets();
  const queryClient = useQueryClient();
  const { me, signedIn, isPending: mePending } = useMe();
  const session = authClient.useSession();

  const [receipt, setReceipt] = useState<ActiveReceipt | null>(null);
  const [checkingReceipt, setCheckingReceipt] = useState(true);
  const [confirmText, setConfirmText] = useState("");
  const [confirmMissing, setConfirmMissing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorKey, setErrorKey] = useState<DeletionErrorKey | null>(null);
  const [failureBody, setFailureBody] = useState<
    "errorBody" | "offlineBody" | "serverDownBody"
  >("errorBody");

  const pendingRequestIdRef = useRef<string | null>(null);
  const awaitingReauthUserIdRef = useRef<string | null>(null);
  const runningRef = useRef(false);

  const confirmWord = t("confirmWord");
  const confirmed = matchesConfirmationWord(confirmText, confirmWord);
  const sessionFresh = isSessionFresh(session.data?.session.createdAt);

  const acceptReceipt = useCallback(
    async (next: ActiveReceipt) => {
      setReceipt(next);
      await signOutLocally(queryClient);
      await clearPrivateStorage();
    },
    [queryClient],
  );

  // Restore an in-flight receipt if the previous request lost its acknowledgement.
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const savedId = await SecureStore.getItemAsync(
        DELETION_RECEIPT_KEY,
      ).catch(() => null);
      if (!savedId) {
        if (!cancelled) setCheckingReceipt(false);
        return;
      }
      try {
        const res = await api.me.deletionStatus({ deletionId: savedId });
        if (cancelled) return;
        await acceptReceipt({ deletionId: savedId, status: res.status });
        if (res.status === "completed") {
          await clearDeletionReceipt();
        }
      } catch (error) {
        if (deletionErrorKey(error) === "not_found") {
          await clearDeletionReceipt();
        }
      } finally {
        if (!cancelled) setCheckingReceipt(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [acceptReceipt]);

  const statusQuery = useQuery({
    ...orpc.me.deletionStatus.queryOptions({
      input: { deletionId: receipt?.deletionId ?? "" },
    }),
    enabled: Boolean(receipt?.deletionId),
    refetchInterval: (query) =>
      query.state.data?.status === "completed" ||
      receipt?.status === "completed"
        ? false
        : 2000,
  });

  const currentStatus =
    statusQuery.data?.status ?? receipt?.status ?? "pending";
  const completed = currentStatus === "completed";

  useEffect(() => {
    if (receipt && completed) {
      void clearDeletionReceipt();
    }
  }, [receipt, completed]);

  const executeDeletion = useCallback(async () => {
    if (runningRef.current) return;
    runningRef.current = true;
    setSubmitting(true);
    setErrorKey(null);

    const id = pendingRequestIdRef.current ?? requestId();
    pendingRequestIdRef.current = id;

    try {
      // Persist the receipt UUID before sending so a dropped response after
      // session revocation still leaves the status receipt on the device.
      await saveDeletionReceipt(id);
      const out = await api.me.requestDeletion({ requestId: id });
      await saveDeletionReceipt(out.deletionId).catch(() => undefined); // expected: the receipt is already in memory for this session.
      await acceptReceipt({ deletionId: out.deletionId, status: out.status });
      haptic("success");
    } catch (error) {
      const key = deletionErrorKey(error);
      if (key === "recent_authentication_required") {
        await clearDeletionReceipt();
        setErrorKey("recent_authentication_required");
        awaitingReauthUserIdRef.current =
          me?.userId ?? session.data?.user.id ?? null;
        router.push("/sign-in");
      } else if (key === "last_administrator") {
        await clearDeletionReceipt();
        haptic("medium");
        setErrorKey("last_administrator");
      } else {
        // Check if the server committed the deletion before the connection failed.
        const recovered = await api.me
          .deletionStatus({ deletionId: id })
          .catch(() => null);
        if (recovered) {
          await acceptReceipt({ deletionId: id, status: recovered.status });
          if (recovered.status === "completed") {
            await clearDeletionReceipt();
          }
          return;
        }
        haptic("medium");
        setFailureBody((await describeProblem(error)).body);
        setErrorKey(key);
      }
    } finally {
      runningRef.current = false;
      setSubmitting(false);
    }
  }, [acceptReceipt, me?.userId, session.data?.user.id]);

  // Resume deletion automatically once `/sign-in` re-verifies the same account.
  const checkReauthAndResume = useCallback(async () => {
    const expectedUserId = awaitingReauthUserIdRef.current;
    if (!expectedUserId || runningRef.current) return;
    const latest = await authClient.getSession().catch(() => null);
    const latestSession = latest?.data?.session;
    const latestUser = latest?.data?.user;
    if (
      latestUser?.id === expectedUserId &&
      isSessionFresh(latestSession?.createdAt)
    ) {
      awaitingReauthUserIdRef.current = null;
      await executeDeletion();
    }
  }, [executeDeletion]);

  useFocusEffect(
    useCallback(() => {
      void checkReauthAndResume();
    }, [checkReauthAndResume]),
  );

  useEffect(() => {
    if (
      awaitingReauthUserIdRef.current &&
      session.data?.user.id === awaitingReauthUserIdRef.current &&
      isSessionFresh(session.data.session.createdAt)
    ) {
      awaitingReauthUserIdRef.current = null;
      void executeDeletion();
    }
  }, [executeDeletion, session.data?.session.createdAt, session.data?.user.id]);

  const handleSubmit = async () => {
    if (submitting) return;
    if (!confirmed) {
      setConfirmMissing(true);
      return;
    }
    setErrorKey(null);
    const latest = await authClient.getSession().catch(() => null);
    const createdAt =
      latest?.data?.session?.createdAt ?? session.data?.session.createdAt;
    if (!isSessionFresh(createdAt)) {
      awaitingReauthUserIdRef.current =
        latest?.data?.user?.id ?? me?.userId ?? session.data?.user.id ?? null;
      router.push("/sign-in");
      return;
    }
    await executeDeletion();
  };

  const errorMessage =
    errorKey === "generic" ? tc(failureBody) : errorKey && delErrors(errorKey);

  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <Stack.Screen
        options={{ title: t("title"), headerLargeTitleEnabled: false }}
      />
      {receipt || checkingReceipt || mePending || !signedIn ? (
        <ScrollView
          contentInsetAdjustmentBehavior="automatic"
          style={{ backgroundColor: colors.page }}
          contentContainerStyle={[
            styles.content,
            receipt && { paddingBottom: ACTION_BAR_SPACE + bottom + space.xxl },
          ]}
        >
          {receipt ? (
            <>
              <View
                style={styles.completionHeader}
                accessible
                accessibilityRole="summary"
                testID="delete-account-completion"
              >
                <View
                  style={[
                    styles.statusIconWrap,
                    {
                      backgroundColor: completed
                        ? colors.successSoft
                        : colors.accentSoft,
                    },
                  ]}
                >
                  <Icon
                    name={completed ? "checkCircle" : "clock"}
                    size={28}
                    color={completed ? "successInk" : "accent"}
                  />
                </View>
                <Text variant="title2" align="center">
                  {t(
                    completed ? "receiptTitleCompleted" : "receiptTitlePending",
                  )}
                </Text>
                <Text tone="secondary" align="center">
                  {t(completed ? "receiptBodyCompleted" : "receiptBodyPending")}
                </Text>
              </View>

              <Card
                style={[styles.receiptCard, { backgroundColor: colors.card }]}
                testID="delete-account-receipt-card"
              >
                <View style={styles.receiptRow}>
                  <Text variant="subhead" weight="600" tone="secondary">
                    {t("receiptLabel")}
                  </Text>
                  <Badge
                    label={t(completed ? "statusCompleted" : "statusPending")}
                    tone={completed ? "success" : "neutral"}
                    icon={completed ? "checkCircle" : "clock"}
                  />
                </View>
                <Text
                  variant="footnote"
                  tone="secondary"
                  tabular
                  selectable
                  testID="delete-account-receipt-id"
                >
                  {receipt.deletionId}
                </Text>
              </Card>
            </>
          ) : checkingReceipt || mePending ? (
            <>
              <Skeleton height={88} rounded={radius.card} />
              <Skeleton height={160} rounded={radius.card} />
              <Skeleton height={160} rounded={radius.card} />
            </>
          ) : (
            <EmptyState
              icon="userX"
              title={t("signedOutTitle")}
              body={t("signedOutBody")}
              action={{
                label: ta("signIn"),
                onPress: () => router.push("/sign-in"),
              }}
            />
          )}
        </ScrollView>
      ) : (
        <KeyboardAwareScrollView
          bottomOffset={ACTION_BAR_SPACE}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: colors.page }}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: ACTION_BAR_SPACE + bottom },
          ]}
        >
          <Text tone="secondary">{t("lede")}</Text>

          {DELETION_DETAILS.map(({ title, icon, color, bullets }) => (
            <Card
              key={title}
              style={[styles.card, { backgroundColor: colors.card }]}
            >
              <View style={styles.cardHeader}>
                <Icon name={icon} size={18} color={color} />
                <Text variant="heading">{t(title)}</Text>
              </View>
              {bullets.map((bullet) => (
                <Text key={bullet} variant="subhead" tone="secondary">
                  {t(bullet)}
                </Text>
              ))}
              {title === "keptTitle" ? (
                <Text variant="footnote" tone="tertiary">
                  {t("offlineNote")}
                </Text>
              ) : null}
            </Card>
          ))}

          {!sessionFresh ? (
            <Card
              style={[styles.card, { backgroundColor: colors.card }]}
              testID="delete-account-reauth-notice"
            >
              <View style={styles.cardHeader}>
                <Icon name="shieldAlert" size={18} color="warningInk" />
                <Text variant="heading">{t("reauthNoticeTitle")}</Text>
              </View>
              <Text variant="subhead" tone="secondary">
                {t("reauthNoticeBody")}
              </Text>
            </Card>
          ) : null}

          {errorMessage ? (
            <View
              accessible
              accessibilityRole="alert"
              accessibilityLiveRegion="assertive"
              testID="delete-account-error"
              style={[
                styles.errorBanner,
                {
                  backgroundColor: colors.dangerSoft,
                  borderColor: colors.danger,
                },
              ]}
            >
              <Icon name="alertCircle" size={20} color="dangerInk" />
              <View style={styles.errorTextWrap}>
                {errorKey === "last_administrator" ? (
                  <Text variant="subhead" weight="600" tone="danger">
                    {t("lastAdminTitle")}
                  </Text>
                ) : null}
                <Text variant="subhead" tone="danger">
                  {errorMessage}
                </Text>
              </View>
            </View>
          ) : null}

          <Field
            testID="delete-account-confirm-input"
            label={t("confirmLabel", { word: confirmWord })}
            helper={t("confirmHelper")}
            error={
              confirmMissing && !confirmed
                ? t("confirmError", { word: confirmWord })
                : undefined
            }
            placeholder={confirmWord}
            value={confirmText}
            onChangeText={(next) => {
              setConfirmText(next);
              setConfirmMissing(false);
              if (errorKey) setErrorKey(null);
            }}
            autoCapitalize="characters"
            autoCorrect={false}
            returnKeyType="done"
            onSubmitEditing={() => void handleSubmit()}
          />
        </KeyboardAwareScrollView>
      )}
      {receipt ? (
        <ActionBar
          secondary={
            !completed ? (
              <PillButton
                label={t("checkStatusAction")}
                icon="refresh"
                kind="quiet"
                loading={statusQuery.isFetching}
                onPress={() => void statusQuery.refetch()}
                testID="delete-account-refresh-status"
              />
            ) : undefined
          }
        >
          <PillButton
            label={t("backToAccountAction")}
            icon="arrowLeft"
            onPress={() => router.dismissTo("/account")}
            testID="delete-account-done"
          />
        </ActionBar>
      ) : !checkingReceipt && !mePending && signedIn ? (
        <ActionBar>
          <PillButton
            testID="delete-account-submit"
            label={
              sessionFresh ? t("submitAction") : t("reauthAndSubmitAction")
            }
            kind="danger"
            icon="trash"
            loading={submitting}
            disabled={!confirmed || submitting}
            onPress={() => void handleSubmit()}
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    padding: space.gutter,
    gap: space.md,
    paddingBottom: space.xxl + space.xl,
  },
  card: {
    gap: space.sm,
  },
  cardHeader: {
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  errorBanner: {
    flexDirection: "row",
    alignItems: "flex-start",
    gap: space.sm,
    padding: space.md,
    borderRadius: radius.card,
    borderWidth: StyleSheet.hairlineWidth,
  },
  errorTextWrap: {
    flex: 1,
    gap: space.xxs,
  },
  completionHeader: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.lg,
  },
  statusIconWrap: {
    width: 56,
    height: 56,
    borderRadius: 28,
    alignItems: "center",
    justifyContent: "center",
  },
  receiptCard: {
    gap: space.sm,
  },
  receiptRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.sm,
  },
});
