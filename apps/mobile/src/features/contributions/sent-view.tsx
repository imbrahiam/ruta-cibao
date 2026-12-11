import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import {
  TrafficBadge,
  type trafficSignKind,
} from "@/features/map/traffic-signs";
import { NotificationsPrompt } from "@/features/notifications/permission-card";
import {
  hasAskedForPush,
  permissionGranted,
} from "@/features/notifications/push";
import { useReputation } from "@/features/reputation/use-reputation";
import { orpc } from "@/lib/api";
import { ActionBar, ActionBarHeightProvider, PillButton } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { CoverPhoto } from "@/ui/cover-photo";
import { Figure } from "@/ui/figure";
import { Icon, type IconName } from "@/ui/icon";
import { ActivityRow } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { SuccessMark } from "@/ui/success-mark";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

/** The sent screen's mark. */
const MARK = 88;
/** A step's tile, and the connector's weight. */
const STEP = 44;
const LINE = 2;
const THUMB = 48;
/** The points start rolling this long after the mark lands. */
const ROLL_DELAY = 250;

export type SentSummary = {
  kind: "consultation" | "place" | "traffic";
  title: string;
  municipality?: string;
  /** The category tile (consultation, place). */
  icon?: IconName;
  color?: string;
  /** Traffic: the drawn sign instead of the tile. */
  sign?: ReturnType<typeof trafficSignKind>;
  /** The first photo, when there is one. */
  photoUri?: string | null;
  /** Traffic: when the report comes off the map. */
  expiresAt?: string | null;
};

type SentAction = { label: string; icon?: IconName; onPress: () => void };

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
  const t = useTranslations("sent");
  const [value, setValue] = useState(before);
  useEffect(() => {
    const roll = setTimeout(() => setValue(after), ROLL_DELAY);
    return () => clearTimeout(roll);
  }, [after]);
  return (
    <View style={styles.points}>
      <Figure
        id="earned-points"
        value={value}
        unit={tr("pointsLabel")}
        size="figure"
        accessibilityLabel={tr("points", { count: after })}
      />
      <StatusTag
        label={t("pointsGained", { count: after - before })}
        tone="accent"
      />
    </View>
  );
}

/**
 * Whether the person still has to decide on phone alerts (`due`: the prompt
 * card shows itself), already allows them (`granted`), or has said no
 * (`off`). Null until the system answers.
 */
function usePushState(): "due" | "granted" | "off" | null {
  const [state, setState] = useState<"due" | "granted" | "off" | null>(null);
  useEffect(() => {
    let live = true;
    void (async () => {
      try {
        const permission = await Notifications.getPermissionsAsync();
        if (permissionGranted(permission)) return "granted" as const;
        if (await hasAskedForPush()) return "off" as const;
        const open =
          Platform.OS === "ios"
            ? permission.status === "undetermined"
            : permission.canAskAgain;
        return open ? ("due" as const) : ("off" as const);
      } catch {
        return null; // expected: unreadable permission state says nothing.
      }
    })().then((next) => {
      if (live) setState(next);
    });
    return () => {
      live = false;
    };
  }, []);
  return state;
}

/** One line of what happens next: a row of icon tiles joined by a connector. */
function NextSteps({
  steps,
}: {
  steps: ReadonlyArray<{ icon: IconName; label: string }>;
}) {
  const t = useTranslations("sent");
  const { colors } = useTheme();
  return (
    <View style={styles.next}>
      <Text variant="title" accessibilityRole="header">
        {t("next")}
      </Text>
      <View style={styles.steps}>
        {steps.map((step, index) => (
          <View
            key={step.label}
            style={styles.step}
            accessible
            accessibilityLabel={step.label}
          >
            {index > 0 ? (
              <View
                style={[
                  styles.connector,
                  {
                    backgroundColor: colors.line,
                    top: STEP / 2 - LINE / 2,
                  },
                ]}
              />
            ) : null}
            <View
              style={[
                styles.tile,
                index === 0
                  ? { backgroundColor: colors.primary }
                  : {
                      backgroundColor: colors.page,
                      borderWidth: LINE,
                      borderColor: colors.line,
                    },
              ]}
            >
              <Icon
                name={step.icon}
                size={22}
                color={index === 0 ? "onPrimary" : "textSecondary"}
                weight="semibold"
              />
            </View>
            <Text variant="label" align="center">
              {step.label}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}

/**
 * A submitted form's last word: the success mark (or a cloud when it is
 * saved on the phone until there is signal), what happened in one headline,
 * a summary of what was sent, what follows, the points it earned rolling up,
 * one truthful line about being told, and the next step: by default to see it
 * among your contributions, or a form's own (`action`), with a quiet "Listo"
 * under it.
 */
export function SentView({
  title,
  message,
  queued = false,
  action,
  summary,
}: {
  title: string;
  message?: string;
  /** Saved on this phone and waiting to go out, and why it has not. */
  queued?: false | "offline" | "serverDown";
  /** The main pill instead of "Ver mis aportes"; `null` leaves "Listo" as the only, main pill. */
  action?: SentAction | null;
  summary: SentSummary;
}) {
  const t = useTranslations("contribute");
  const ts = useTranslations("sent");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
  const tl = useTranslations("consultations.statusLabel");
  const tp = useTranslations("contributions.status");
  const tt = useTranslations("traffic");
  const format = useFormatter();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const earned = useEarnedPoints();
  const push = usePushState();
  const [bar, setBar] = useState(0);

  useEffect(() => {
    if (queued) void haptic("light");
  }, [queued]);

  const steps = queued
    ? []
    : summary.kind === "consultation"
      ? [
          { icon: "inbox" as const, label: tl("open") },
          { icon: "eye" as const, label: tl("in_review") },
          { icon: "chat" as const, label: tl("answered") },
        ]
      : summary.kind === "place"
        ? [
            { icon: "eye" as const, label: tp("pending") },
            { icon: "checkCircle" as const, label: tp("published") },
          ]
        : [
            { icon: "checkCircle" as const, label: tp("published") },
            {
              icon: "clock" as const,
              label: tt("expires", {
                time: summary.expiresAt
                  ? format.dateTime(new Date(summary.expiresAt), {
                      hour: "numeric",
                      minute: "2-digit",
                    })
                  : "",
              }),
            },
          ];
  const told =
    queued || summary.kind === "traffic" || push === null || push === "due"
      ? null
      : push === "granted"
        ? ts("toldGranted")
        : summary.kind === "consultation"
          ? ts("toldConsultation")
          : ts("toldPlace");

  const leading = summary.photoUri ? (
    <CoverPhoto source={summary.photoUri} style={styles.thumb} />
  ) : summary.sign ? (
    <TrafficBadge kind={summary.sign} size={THUMB} />
  ) : (
    <CategoryBadge icon={summary.icon} color={summary.color} size={THUMB} />
  );
  const waiting =
    queued === "offline"
      ? to("outboxStatusWaitingSignal")
      : to("outboxStatusWaiting");

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <ScrollView
        contentContainerStyle={[
          styles.sent,
          {
            paddingTop: insets.top + space.xl,
            paddingBottom: bar + space.lg,
          },
        ]}
      >
        <Rise>
          {queued ? (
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
          ) : (
            <SuccessMark size={MARK} />
          )}
        </Rise>
        <Rise order={1} style={styles.copy}>
          <Text
            variant="headline"
            accessibilityRole="header"
            accessibilityLiveRegion="polite"
          >
            {title}
          </Text>
          {queued === "serverDown" ? (
            <Text variant="lead">{to("queuedServerBody")}</Text>
          ) : message ? (
            <Text variant="lead">{message}</Text>
          ) : null}
          {queued ? (
            <StatusTag label={waiting} tone="warning" icon="clock" />
          ) : null}
        </Rise>
        <Rise order={2}>
          <Card padded={false} style={styles.summary}>
            <ActivityRow
              title={summary.title}
              leading={leading}
              trailing={
                summary.municipality ? (
                  <StatusTag label={summary.municipality} icon="building" />
                ) : undefined
              }
              accessibilityLabel={[summary.title, summary.municipality]
                .filter(Boolean)
                .join(", ")}
            />
          </Card>
        </Rise>
        {steps.length > 0 ? (
          <Rise order={3}>
            <NextSteps steps={steps} />
          </Rise>
        ) : null}
        {!queued && earned ? (
          <Rise order={4}>
            <EarnedPoints {...earned} />
          </Rise>
        ) : null}
        {queued ? null : (
          <Rise order={5}>
            <NotificationsPrompt />
            {told ? (
              <View style={styles.told}>
                <Icon name="bell" size={18} color="textSecondary" />
                <Text tone="secondary" style={styles.toldText}>
                  {told}
                </Text>
              </View>
            ) : null}
          </Rise>
        )}
      </ScrollView>
      <ActionBarHeightProvider value={setBar}>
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
      </ActionBarHeightProvider>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  sent: {
    flexGrow: 1,
    justifyContent: "center",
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
  copy: { gap: space.sm + 4, alignItems: "flex-start" },
  summary: { overflow: "hidden" },
  thumb: { width: THUMB, height: THUMB, borderRadius: 14 },
  next: { gap: space.md },
  steps: { flexDirection: "row" },
  step: { flex: 1, alignItems: "center", gap: space.sm },
  /** From the middle of the step before to the middle of this one, behind the tiles. */
  connector: {
    position: "absolute",
    left: "-50%",
    width: "100%",
    height: LINE,
  },
  tile: {
    width: STEP,
    height: STEP,
    borderRadius: STEP / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  points: { flexDirection: "row", alignItems: "baseline", gap: space.md },
  told: { flexDirection: "row", alignItems: "center", gap: space.sm + 2 },
  toldText: { flex: 1 },
});
