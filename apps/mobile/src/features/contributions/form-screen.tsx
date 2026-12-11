import { useQueryClient } from "@tanstack/react-query";
import { router, usePreventRemove } from "expo-router";
import { type ReactNode, useEffect, useState } from "react";
import { Alert, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { NotificationsPrompt } from "@/features/notifications/permission-card";
import { useReputation } from "@/features/reputation/use-reputation";
import { orpc } from "@/lib/api";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { FormStep } from "@/ui/form-step";
import { Icon, type IconName } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { SuccessMark } from "@/ui/success-mark";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, timing, useTheme } from "@/ui/theme";

/** The sent screen's mark, and the room a second pill takes in its bar. */
const MARK = 88;
const SECOND_PILL = 52 + space.sm;

/**
 * Asks before a form with typed work closes (the close button, a swipe down
 * on the sheet, Android back): "Guardar borrador" leaves and keeps the draft
 * for next time, a destructive "Descartar" runs `onDiscard` and leaves, and
 * "Seguir editando" stays. Returns the release to call before leaving on
 * purpose (after a successful send).
 */
export function useDiscardGuard(active: boolean, onDiscard: () => void) {
  const t = useTranslations("contribute.discard");
  return usePreventRemove(active, ({ repeat }) => {
    Alert.alert(t("title"), t("body"), [
      { text: t("save"), onPress: () => repeat() },
      { text: t("keep"), style: "cancel" },
      {
        text: t("confirm"),
        style: "destructive",
        onPress: () => {
          onDiscard();
          repeat();
        },
      },
    ]);
  });
}

/**
 * A form as one step: a close button, the question as a headline, one
 * sentence under it, the fields, and the main pill riding above the keyboard.
 * When the form opened on a saved draft, a card on top says so, with "Seguir"
 * and a quiet "Empezar de nuevo".
 */
export function FormScreen({
  title,
  lead,
  submit,
  submitIcon,
  sending = false,
  enabled = true,
  onSend,
  draft,
  children,
}: {
  /** The question the step asks. */
  title: string;
  lead?: string;
  submit: string;
  submitIcon?: IconName;
  sending?: boolean;
  enabled?: boolean;
  onSend: () => void;
  /** The form's `useFormDraft` state: whether it reopened on a draft, and how to start over. */
  draft?: { restored: boolean; onRestart: () => void };
  children: ReactNode;
}) {
  const [kept, setKept] = useState(false);
  return (
    <FormStep
      title={title}
      lead={lead}
      onExit={() => router.back()}
      busy={sending}
      actions={
        <ActionBar>
          <PillButton
            label={submit}
            icon={submitIcon}
            disabled={!enabled}
            onPress={onSend}
            haptic="light"
            testID="form-submit"
          />
        </ActionBar>
      }
    >
      {draft?.restored && !kept ? (
        <DraftCard
          onKeep={() => setKept(true)}
          onRestart={() => {
            setKept(true);
            draft.onRestart();
          }}
        />
      ) : null}
      {children}
    </FormStep>
  );
}

/**
 * "Seguir donde lo dejaste": the form holds what was typed last time. Shared
 * by every form that keeps a draft (the contribution forms, a new case).
 */
export function DraftCard({
  onKeep,
  onRestart,
}: {
  onKeep: () => void;
  onRestart: () => void;
}) {
  const t = useTranslations("contribute.draft");
  const { colors } = useTheme();
  return (
    <Animated.View
      exiting={FadeOut.duration(timing.fast)}
      layout={LinearTransition.duration(timing.base)}
    >
      <Card style={styles.draft}>
        <View style={styles.draftLead}>
          <View style={[styles.tile, { backgroundColor: colors.brandSoft }]}>
            <Icon name="rotate" size={22} color="accentInk" weight="semibold" />
          </View>
          <View style={styles.draftCopy}>
            <Text variant="heading" accessibilityRole="header">
              {t("title")}
            </Text>
            <Text tone="secondary">{t("body")}</Text>
          </View>
        </View>
        <View style={styles.draftActions}>
          <PillButton
            label={t("keep")}
            kind="tonal"
            compact
            fill={false}
            onPress={onKeep}
          />
          <PillButton
            label={t("restart")}
            kind="quiet"
            compact
            fill={false}
            onPress={onRestart}
          />
        </View>
      </Card>
    </Animated.View>
  );
}

/**
 * The points a send just earned: the total before it, read when the sent
 * screen opens, and the total the server reports once it is refreshed. Null
 * while nothing was earned (a place waits for review).
 */
function useEarnedPoints() {
  const queryClient = useQueryClient();
  const reputation = useReputation();
  const [before] = useState(() => reputation.data?.points);
  useEffect(() => {
    void queryClient.invalidateQueries({
      queryKey: orpc.reputation.get.key(),
    });
  }, [queryClient]);
  const after = reputation.data?.points;
  return before !== undefined && after !== undefined && after > before
    ? { before, after }
    : null;
}

/** The new total rolling up from the old one, a beat after the mark lands. */
function EarnedPoints({ before, after }: { before: number; after: number }) {
  const tr = useTranslations("reputation");
  const [value, setValue] = useState(before);
  useEffect(() => {
    const roll = setTimeout(() => setValue(after), timing.slow);
    return () => clearTimeout(roll);
  }, [after]);
  return (
    <Rise order={2}>
      <Figure
        id="earned-points"
        value={value}
        unit={tr("pointsLabel")}
        caption={tr("pointsEach", { points: after - before })}
        size="figureSm"
        tone="accent"
        accessibilityLabel={tr("points", { count: after })}
      />
    </Rise>
  );
}

type SentAction = { label: string; icon?: IconName; onPress: () => void };

/**
 * A submitted form's last word: the success mark (or a cloud when it is
 * saved on the phone until there is signal), what happened in one headline,
 * the points it earned rolling up, the offer to be told when someone answers,
 * and the next step: by default to see it among your contributions, or a
 * form's own (`action`), with a quiet "Hecho" under it.
 */
export function SentView({
  title,
  message,
  queued = false,
  action,
}: {
  title: string;
  message: string;
  /** Saved on this phone and waiting for a signal. */
  queued?: boolean;
  /** The main pill instead of "Ver estado"; `null` leaves "Hecho" as the only, main pill. */
  action?: SentAction | null;
}) {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const earned = useEarnedPoints();

  useEffect(() => {
    if (queued) void haptic("light");
  }, [queued]);

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <ScrollView
        contentContainerStyle={[
          styles.sent,
          {
            paddingTop: insets.top + space.xxl,
            paddingBottom:
              ACTION_BAR_SPACE +
              (action === null ? 0 : SECOND_PILL) +
              insets.bottom,
          },
        ]}
      >
        {queued ? (
          <Rise>
            <View
              style={[styles.disc, { backgroundColor: colors.warningSoft }]}
            >
              <Icon
                name="cloudOff"
                size={36}
                color="warningInk"
                weight="semibold"
              />
            </View>
          </Rise>
        ) : (
          <SuccessMark size={MARK} />
        )}
        <Rise order={1} style={styles.sentCopy}>
          <Text
            variant="headline"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {title}
          </Text>
          {message ? <Text variant="lead">{message}</Text> : null}
          {queued ? (
            <StatusTag
              label={to("outboxStatusWaiting")}
              tone="warning"
              icon="cloudOff"
            />
          ) : null}
        </Rise>
        {earned ? <EarnedPoints {...earned} /> : null}
        <NotificationsPrompt />
      </ScrollView>
      {action === null ? (
        <ActionBar>
          <PillButton
            icon="checkCircle"
            label={tc("done")}
            onPress={() => router.back()}
            testID="sent-done"
          />
        </ActionBar>
      ) : (
        <ActionBar
          secondary={
            <PillButton
              label={tc("done")}
              kind="quiet"
              onPress={() => router.back()}
              testID="sent-done"
            />
          }
        >
          <PillButton
            {...(action ?? {
              label: t("viewStatus"),
              onPress: () => router.dismissTo("/contributions"),
            })}
          />
        </ActionBar>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sent: {
    gap: space.lg,
    paddingHorizontal: space.gutter,
  },
  disc: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  sentCopy: { gap: space.sm + 4, alignItems: "flex-start" },
  draft: { gap: space.md },
  draftLead: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  tile: {
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  draftCopy: { flex: 1, gap: space.xs },
  draftActions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
