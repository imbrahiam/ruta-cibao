import { useQueryClient } from "@tanstack/react-query";
import * as Notifications from "expo-notifications";
import { router } from "expo-router";
import { useEffect, useState } from "react";
import {
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import {
  TrafficBadge,
  type TrafficSignKind,
} from "@/features/map/traffic-signs";
import {
  NotificationsPrompt,
  promptDue,
} from "@/features/notifications/permission-card";
import { permissionGranted } from "@/features/notifications/push";
import { useReputation } from "@/features/reputation/use-reputation";
import { orpc } from "@/lib/api";
import { ActionBar, ActionBarHeightProvider, PillButton } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { CoverPhoto } from "@/ui/cover-photo";
import { townFact } from "@/ui/facts";
import { Figure } from "@/ui/figure";
import { Icon, type IconName } from "@/ui/icon";
import { ACTIVITY_LEAD, ActivityRow, GroupHeader } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { Notice } from "@/ui/states";
import { SuccessMark } from "@/ui/success-mark";
import { Card } from "@/ui/surfaces";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useLargeText, useTheme } from "@/ui/theme";
import { Timeline } from "@/ui/timeline";

/** The sent screen's mark, beside the headline; smaller on a short window. */
const MARK = 64;
const MARK_SHORT = 56;
/**
 * Below this window height (an iPhone SE is 667) the screen tightens: the
 * timeline loses its heading, the points shrink to a line, gaps close.
 */
const SHORT_WINDOW = 760;
const THUMB = ACTIVITY_LEAD;
/** The points start rolling this long after the mark lands. */
const ROLL_DELAY = 250;

export type SentSummary = {
  kind: "consultation" | "place" | "traffic";
  title: string;
  municipality?: string;
  /** The category tile (consultation, place): the category's own icon key, as the API names it. */
  icon?: string;
  color?: string;
  /** Traffic: the drawn sign instead of the tile. */
  sign?: TrafficSignKind;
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
function EarnedPoints({
  before,
  after,
  short,
}: {
  before: number;
  after: number;
  /** A short window: the total as a line of type, not a display figure. */
  short: boolean;
}) {
  const tr = useTranslations("reputation");
  const t = useTranslations("sent");
  const large = useLargeText();
  const [value, setValue] = useState(before);
  useEffect(() => {
    const roll = setTimeout(() => setValue(after), ROLL_DELAY);
    return () => clearTimeout(roll);
  }, [after]);
  return (
    <View style={[styles.points, large && styles.pointsLarge]}>
      <Figure
        id="earned-points"
        value={value}
        unit={tr("pointsLabel")}
        size={short ? "inline" : "figureSm"}
        accessibilityLabel={tr("points", { count: after })}
        trailing={
          <View style={styles.gained}>
            <StatusTag
              label={t("pointsGained", { count: after - before })}
              tone="accent"
            />
          </View>
        }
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
      if (await promptDue()) return "due" as const;
      try {
        const permission = await Notifications.getPermissionsAsync();
        return permissionGranted(permission)
          ? ("granted" as const)
          : ("off" as const);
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

/** What happens next, as the shared timeline: the first step is where this stands now. */
function NextSteps({
  steps,
  short,
}: {
  steps: ReadonlyArray<{ icon: IconName; label: string }>;
  /** A short window: the steps alone; their labels already say what follows. */
  short: boolean;
}) {
  const t = useTranslations("sent");
  return (
    <View>
      {short ? null : <GroupHeader title={t("next")} first />}
      <Timeline
        steps={steps.map((step, index) => ({
          key: step.label,
          icon: step.icon,
          label: step.label,
          state: index === 0 ? "current" : "upcoming",
        }))}
      />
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
  const large = useLargeText();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const earned = useEarnedPoints();
  const push = usePushState();
  const [bar, setBar] = useState(0);
  const short = useWindowDimensions().height < SHORT_WINDOW;
  const mark = short ? MARK_SHORT : MARK;

  // The form may leave its keyboard up: it slides away while the screen
  // rises in. Holding a blank page until it had gone read as a dropped frame
  // between the form and this screen.
  useEffect(() => {
    Keyboard.dismiss();
  }, []);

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
    <TrafficBadge kind={summary.sign} size={THUMB} shape="tile" />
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
            // A sheet on iOS already starts below the status bar.
            paddingTop:
              (Platform.OS === "ios" ? 0 : insets.top) +
              (short ? space.lg : space.xl),
            paddingBottom: bar + space.md,
            gap: short ? space.md : space.gutter,
          },
        ]}
      >
        {/* Everything has to fit above the action bar on an SE: the mark
            stands beside the headline instead of above it. */}
        <View style={styles.head}>
          <Rise>
            {queued ? (
              <View
                style={[
                  styles.disc,
                  {
                    width: mark,
                    height: mark,
                    borderRadius: mark / 2,
                    backgroundColor: colors.warningSoft,
                  },
                ]}
              >
                <Icon
                  name="cloudOff"
                  size={Math.round(mark * 0.42)}
                  color="warningInk"
                  weight="semibold"
                />
              </View>
            ) : (
              <SuccessMark size={mark} />
            )}
          </Rise>
          <Rise order={1} style={styles.copy}>
            <Text
              variant="headline"
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
              numberOfLines={2}
              adjustsFontSizeToFit
              minimumFontScale={0.7}
            >
              {title}
            </Text>
            {queued === "serverDown" ? (
              <Text variant="lead">{to("queuedServerBody")}</Text>
            ) : message ? (
              <Text variant="lead">{message}</Text>
            ) : null}
          </Rise>
        </View>
        {queued ? (
          <Rise order={1}>
            <StatusTag label={waiting} tone="warning" icon="clock" />
          </Rise>
        ) : null}
        <Rise order={2}>
          <Card padded={false} style={styles.summary}>
            <ActivityRow
              testID="sent-summary"
              title={summary.title}
              leading={leading}
              // At large text the town leaves the right edge, so the title keeps its width.
              facts={
                large && summary.municipality
                  ? [townFact(summary.municipality)]
                  : undefined
              }
              trailing={
                summary.municipality && !large ? (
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
            <NextSteps steps={steps} short={short} />
          </Rise>
        ) : null}
        {!queued && earned ? (
          <Rise order={4}>
            <EarnedPoints {...earned} short={short} />
          </Rise>
        ) : null}
        {queued ? null : (
          <Rise order={5}>
            <NotificationsPrompt />
            {told ? <Notice icon="bell" body={told} fill="none" /> : null}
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
                icon: "arrowRight" as const,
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
    paddingHorizontal: space.gutter,
  },
  head: { flexDirection: "row", alignItems: "center", gap: space.md },
  disc: { alignItems: "center", justifyContent: "center" },
  copy: { flex: 1, gap: space.xs, alignItems: "flex-start" },
  summary: { overflow: "hidden", paddingHorizontal: space.md },
  thumb: { width: THUMB, height: THUMB, borderRadius: radius.input },
  /** The chip's words sit on the figure's baseline, as one line of type. */
  points: {
    flexDirection: "row",
    flexWrap: "wrap",
    alignItems: "baseline",
    columnGap: space.md,
    rowGap: space.sm,
  },
  pointsLarge: { alignItems: "flex-start" },
  // The chip rides the figure's line, a gap past its unit.
  gained: { marginLeft: space.sm },
});
