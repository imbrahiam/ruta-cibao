import { ORPCError } from "@orpc/client";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import * as Clipboard from "expo-clipboard";
import { router, Stack, useFocusEffect } from "expo-router";
import * as SecureStore from "expo-secure-store";
import { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useTranslations } from "use-intl";
import { signOutLocally, useMe } from "@/features/auth/session";
import { clearDrafts } from "@/features/offline/drafts";
import { clearOutboxForUser } from "@/features/offline/outbox";
import { describeProblem } from "@/features/offline/transport";
import { api, orpc } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { requestId } from "@/lib/ids";
import {
  ACTION_BAR_SPACE,
  ActionBar,
  ActionBarHeightProvider,
  FormMissingProvider,
  PillButton,
  useActionBarRest,
} from "@/ui/button";
import { GlyphDisc } from "@/ui/category-badge";
import { Field } from "@/ui/field";
import type { IconName } from "@/ui/icon";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import {
  ErrorStateView,
  Notice,
  Reveal,
  Skeleton,
  StateView,
} from "@/ui/states";
import { SuccessMark } from "@/ui/success-mark";
import { Card, IconButton } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { metrics, radius, space, type, useTheme } from "@/ui/theme";

/** Maximum session age accepted by `me.requestDeletion` on the server. */
/** Room kept under the focused field for its message line. */
const HELPER_LINE = type.callout.lineHeight + space.sm;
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
    bullets: [
      { key: "deletedAccount", icon: "user" },
      { key: "deletedContributions", icon: "send" },
      { key: "deletedDevice", icon: "smartphone" },
    ],
  },
  {
    title: "keptTitle",
    bullets: [
      { key: "keptResponses", icon: "message" },
      { key: "keptDirectory", icon: "building" },
      { key: "keptAudit", icon: "lock" },
    ],
  },
] as const satisfies ReadonlyArray<{
  title: string;
  bullets: ReadonlyArray<{ key: string; icon: IconName }>;
}>;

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
  const tr = useTranslations("reputation");
  const delErrors = useTranslations("errors.deletion");
  const { colors } = useTheme();
  const bottom = useActionBarRest();
  // The bar's real height (two pills on the receipt, the "Falta" line on
  // the form), so the last line and the field's message end above it.
  const [bar, setBar] = useState(ACTION_BAR_SPACE + bottom);
  const [copied, setCopied] = useState(false);
  const copyTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  useEffect(
    () => () => {
      if (copyTimer.current) clearTimeout(copyTimer.current);
    },
    [],
  );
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

  const copyReceipt = async () => {
    if (!receipt) return;
    try {
      await Clipboard.setStringAsync(receipt.deletionId);
      setCopied(true);
      if (copyTimer.current) clearTimeout(copyTimer.current);
      copyTimer.current = setTimeout(() => setCopied(false), 2000);
    } catch {
      // expected: copying is a convenience; the id stays selectable.
    }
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
            receipt && { paddingBottom: bar + space.md },
          ]}
        >
          {receipt ? (
            <Reveal style={styles.blocks}>
              <View
                style={styles.completionHeader}
                accessible
                accessibilityRole="summary"
                testID="delete-account-completion"
              >
                {completed ? (
                  <SuccessMark />
                ) : (
                  <GlyphDisc icon="clock" tint="brand" size={64} />
                )}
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
                style={styles.receiptCard}
                testID="delete-account-receipt-card"
              >
                <View style={styles.receiptRow}>
                  <Text variant="callout" weight="600" tone="secondary">
                    {t("receiptLabel")}
                  </Text>
                  <StatusTag
                    label={t(completed ? "statusCompleted" : "statusPending")}
                    tone={completed ? "success" : "neutral"}
                    icon={completed ? "checkCircle" : "clock"}
                  />
                </View>
                <View style={styles.receiptRow}>
                  <Text
                    variant="callout"
                    tone="secondary"
                    tabular
                    selectable
                    style={styles.receiptId}
                    testID="delete-account-receipt-id"
                  >
                    {receipt.deletionId}
                  </Text>
                  <IconButton
                    icon={copied ? "check" : "copy"}
                    label={tr("copy")}
                    onPress={() => void copyReceipt()}
                    haptic="selection"
                    size={40}
                  />
                </View>
              </Card>
              {!completed &&
              (statusQuery.isError || statusQuery.fetchStatus === "paused") ? (
                <ErrorStateView
                  layout="inline"
                  offline={statusQuery.fetchStatus === "paused"}
                  error={statusQuery.error}
                  onRetry={() => void statusQuery.refetch()}
                />
              ) : null}
            </Reveal>
          ) : checkingReceipt || mePending ? (
            <>
              <Skeleton height={44} rounded={radius.card} />
              <Skeleton width="45%" height={28} />
              <Skeleton height={180} rounded={radius.card} />
              <Skeleton width="45%" height={28} />
              <Skeleton height={180} rounded={radius.card} />
              <Skeleton height={52} rounded={radius.input} />
            </>
          ) : (
            <StateView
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
          bottomOffset={bar - bottom + space.md + HELPER_LINE}
          contentInsetAdjustmentBehavior="automatic"
          keyboardShouldPersistTaps="handled"
          style={{ backgroundColor: colors.page }}
          contentContainerStyle={[
            styles.content,
            { paddingBottom: bar + space.md },
          ]}
        >
          <Text tone="secondary">{t("lede")}</Text>

          {DELETION_DETAILS.map(({ title, bullets }) => (
            <View key={title}>
              <GroupHeader title={t(title)} first />
              <RowGroup>
                {bullets.map(({ key, icon }) => (
                  <Row key={key} icon={icon} title={t(key)} />
                ))}
              </RowGroup>
              {title === "keptTitle" ? (
                <Text variant="callout" tone="secondary" style={styles.note}>
                  {t("offlineNote")}
                </Text>
              ) : null}
            </View>
          ))}

          {!sessionFresh ? (
            <Notice
              icon="shieldAlert"
              tone="warning"
              title={t("reauthNoticeTitle")}
              body={t("reauthNoticeBody")}
              testID="delete-account-reauth-notice"
            />
          ) : null}

          {errorMessage ? (
            <Notice
              icon="alertCircle"
              tone="danger"
              title={
                errorKey === "last_administrator"
                  ? t("lastAdminTitle")
                  : undefined
              }
              body={errorMessage}
              live="assertive"
              testID="delete-account-error"
            />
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
      <ActionBarHeightProvider value={setBar}>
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
          <FormMissingProvider value={confirmed ? [] : [confirmWord]}>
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
          </FormMissingProvider>
        ) : null}
      </ActionBarHeightProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.lg,
    paddingBottom: ACTION_BAR_SPACE,
  },
  blocks: { gap: space.lg },
  note: { paddingTop: space.sm },
  completionHeader: {
    alignItems: "center",
    gap: space.sm,
    paddingVertical: space.lg,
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
  receiptId: { flex: 1 },
});
