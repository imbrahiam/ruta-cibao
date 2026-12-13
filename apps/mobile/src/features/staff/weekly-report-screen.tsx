import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Directory, File, Paths } from "expo-file-system";
import { router, useLocalSearchParams, useNavigation } from "expo-router";
import * as Sharing from "expo-sharing";
import { Fragment, useRef, useState } from "react";
import { RefreshControl, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { type ApiOutputs, api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { API_ORIGIN } from "@/lib/config";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Figure } from "@/ui/figure";
import { GroupHeader, Row, RowGroup } from "@/ui/list";
import { haptic } from "@/ui/pressable";
import { SheetBar } from "@/ui/sheet-header";
import {
  ErrorStateView,
  Notice,
  Reveal,
  Skeleton,
  SkeletonLine,
  StateView,
} from "@/ui/states";
import { Card, IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";
import { StepUpDismissed, staffCall } from "./staff-call";

type Metrics = NonNullable<ApiOutputs["reports"]["detail"]["metrics"]>;
type ExportMode = "preview" | "share";
type ExportError = "offline" | "unavailable" | "failed";
const PDF_MIME = "application/pdf";
const REPORT_ID =
  /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const WEEK_DATE = { day: "numeric", month: "long" } as const;
const DAY_MS = 86_400_000;
const PENDING_POLL = 5_000;

export function WeeklyReportScreen() {
  const tg = useTranslations("gestion");
  const t = useTranslations("reports");
  const tc = useTranslations("common");
  const format = useFormatter();
  const { colors } = useTheme();
  const { me, isPending } = useMe();
  const userId =
    me?.kind === "member" && me.staffRole !== "none" ? me.userId : null;
  const { id } = useLocalSearchParams<{ id: string }>();
  const validId = typeof id === "string" && REPORT_ID.test(id);
  const navigation = useNavigation();
  // `top` is 0 in an iOS sheet; Android shows the modal full screen.
  const { top, bottom, left, right } = useSafeAreaInsets();
  const report = useQuery({
    queryKey: ["staff", userId, "weekly-report", id],
    queryFn: async () => {
      const { pdfUrl: _pdfUrl, ...report } = await staffCall(() =>
        api.reports.detail({ reportId: id }),
      );
      return report;
    },
    enabled: userId !== null && validId,
    retry: false,
    // A report can be rebuilt on the server: every visit and every return to
    // the app reads it again, and one still being built is polled until ready.
    staleTime: 0,
    refetchOnMount: "always",
    refetchInterval: (query) =>
      query.state.data?.status === "pending" ? PENDING_POLL : false,
  });
  const data = report.data;
  const waitingOffline = report.fetchStatus === "paused";
  const exporting = useRef(false);
  const [preparing, setPreparing] = useState(false);
  const [exportError, setExportError] = useState<ExportError | null>(null);

  const exportPdf = async (mode: ExportMode) => {
    if (!data || exporting.current) return;
    exporting.current = true;
    setPreparing(true);
    setExportError(null);
    try {
      const session = await authClient.getCookie();
      const canExport = async () =>
        navigation.isFocused() && session === (await authClient.getCookie());
      const detail = await staffCall(() =>
        api.reports.detail({ reportId: id }),
      );
      if (!detail.pdfUrl) {
        setExportError("unavailable");
        haptic("error");
        return;
      }
      if (!(await canExport())) return;
      const title = `${tg("weekly")} ${detail.municipalityName}`;
      const file = await downloadPdf(id, title, detail.pdfUrl);
      if (!(await canExport())) return;
      if (mode === "preview") {
        try {
          await file.preview({ mimeType: PDF_MIME, title });
          return;
        } catch {
          // Android may have no PDF viewer. The share sheet can still save the file.
        }
      }
      if (!(await Sharing.isAvailableAsync()))
        throw new Error("PDF sharing unavailable");
      await Sharing.shareAsync(file.uri, {
        mimeType: PDF_MIME,
        UTI: "com.adobe.pdf",
        dialogTitle: tc("share"),
      });
    } catch (error) {
      if (!(error instanceof StepUpDismissed)) {
        setExportError(isNetworkError(error) ? "offline" : "failed");
        haptic("error");
      }
    } finally {
      exporting.current = false;
      setPreparing(false);
    }
  };

  const notFound =
    !validId ||
    (report.error instanceof ORPCError && report.error.code === "NOT_FOUND");
  const forbidden =
    report.error instanceof ORPCError && report.error.code === "FORBIDDEN";
  /** The PDF exists only for a report that finished and can be read. */
  const ready = !!data?.metrics && data.status === "ready";
  const gutter = {
    paddingLeft: Math.max(space.gutter, left),
    paddingRight: Math.max(space.gutter, right),
  };

  return (
    <View
      style={[styles.page, { backgroundColor: colors.page, paddingTop: top }]}
    >
      {/* A sheet of its own, with nothing pushed inside it: always a close. */}
      <SheetBar
        title={tg("weekly")}
        onClose={() =>
          router.canGoBack() ? router.back() : router.replace("/")
        }
        action={
          userId && !notFound && !forbidden ? (
            <IconButton
              icon="share"
              variant="glass"
              label={tc("share")}
              onPress={() => void exportPdf("share")}
              disabled={!ready || preparing}
              testID="report-share"
            />
          ) : undefined
        }
      />
      <ScrollView
        refreshControl={
          <RefreshControl
            refreshing={report.isRefetching}
            onRefresh={() => void report.refetch()}
            tintColor={colors.accentInk}
          />
        }
        contentContainerStyle={[
          styles.content,
          gutter,
          ready && { paddingBottom: ACTION_BAR_SPACE + bottom },
        ]}
      >
        {notFound ? (
          <StateView icon="fileText" title={t("notFound")} />
        ) : isPending || (userId && report.isPending && !waitingOffline) ? (
          <View
            style={styles.skeleton}
            accessible
            accessibilityLabel={tc("loading")}
          >
            <View style={styles.intro}>
              <SkeletonLine width="64%" lineHeight={42} barHeight={24} />
              <SkeletonLine width="78%" lineHeight={24} />
              <Skeleton width={72} height={44} rounded={22} />
            </View>
            <View style={styles.skeletonHeader}>
              <SkeletonLine width="40%" lineHeight={32} barHeight={18} />
            </View>
            <RowGroup>
              {[0, 1, 2, 3].map((row) => (
                <View key={row} style={styles.skeletonRow}>
                  <SkeletonLine width="55%" lineHeight={24} barHeight={16} />
                  <Skeleton width={36} height={24} rounded={radius.pill} />
                </View>
              ))}
            </RowGroup>
          </View>
        ) : !userId || forbidden ? (
          <StateView icon="shieldAlert" title={t("forbidden")} />
        ) : !data ? (
          <ErrorStateView
            offline={waitingOffline || isNetworkError(report.error)}
            onRetry={() => void report.refetch()}
          />
        ) : (
          <Reveal style={styles.loaded}>
            <View style={styles.heading}>
              <Text variant="headline" accessibilityRole="header">
                {data.municipalityName}
              </Text>
              <Text tone="secondary">
                {t("week", {
                  start: format.dateTime(new Date(data.periodStart), WEEK_DATE),
                  // The period ends at the next Monday's midnight: show the Sunday.
                  end: format.dateTime(
                    new Date(new Date(data.periodEnd).getTime() - DAY_MS),
                    WEEK_DATE,
                  ),
                })}
              </Text>
            </View>
            {data.metrics ? (
              <ReportMetrics values={data.metrics} />
            ) : (
              <StateView
                icon={data.status === "pending" ? "clock" : "fileText"}
                title={
                  data.status === "ready" ? t("unreadable") : t(data.status)
                }
                action={
                  data.status === "failed"
                    ? {
                        label: tc("retry"),
                        icon: "rotate",
                        onPress: () => void report.refetch(),
                      }
                    : undefined
                }
              />
            )}
          </Reveal>
        )}
      </ScrollView>
      {userId && ready && !notFound && !forbidden ? (
        <ActionBar>
          {exportError ? (
            <Notice
              icon="alertCircle"
              tone="danger"
              fill="none"
              live="assertive"
              title={
                exportError === "unavailable"
                  ? tg("weeklyUnavailable")
                  : exportError === "offline"
                    ? tc("offlineBody")
                    : t("pdfFailed")
              }
            />
          ) : null}
          <PillButton
            label={preparing ? t("preparingPdf") : t("previewPdf")}
            icon="eye"
            loading={preparing}
            testID="report-preview"
            onPress={() => void exportPdf("preview")}
          />
        </ActionBar>
      ) : null}
    </View>
  );
}

async function downloadPdf(reportId: string, title: string, signedUrl: string) {
  const folder = new Directory(Paths.cache, "informes", reportId);
  folder.create({ intermediates: true, idempotent: true });
  const name = title
    .replace(/[^\p{L}\p{N} -]/gu, "")
    .trim()
    .slice(0, 100);
  const file = new File(folder, `${name}.pdf`);
  try {
    return await File.downloadFileAsync(
      new URL(signedUrl, `${API_ORIGIN}/`).href,
      file,
      { idempotent: true },
    );
  } catch (error) {
    if (file.exists) file.delete();
    throw error;
  }
}

function ReportMetrics({ values }: { values: Metrics }) {
  const t = useTranslations("reports");
  const f = useFormatter();
  const { colors } = useTheme();
  const {
    places,
    consultations,
    traffic,
    businesses,
    routes,
    people,
    topCategories,
  } = values;
  const median = consultations.medianResponseHours;
  const sections = [
    {
      key: "places",
      rows: [
        ["placesSubmitted", places.submitted],
        ["placesPublished", places.published],
        ["placesRejected", places.rejected],
        ["placesTotal", places.total],
      ],
    },
    {
      key: "consultations",
      rows: [
        ["consultationsOpened", consultations.opened],
        ["consultationsAnswered", consultations.answered],
        ["consultationsResolved", consultations.resolved],
        ["consultationsStillOpen", consultations.stillOpen],
        [
          "medianResponse",
          median === null
            ? t("metrics.medianResponseNone")
            : t("metrics.medianResponseHours", {
                hours: f.number(median, { maximumFractionDigits: 1 }),
              }),
        ],
      ],
    },
    {
      key: "traffic",
      rows: [
        ["trafficReported", traffic.reported],
        ["trafficCleared", traffic.cleared],
        ["trafficExpired", traffic.expired],
        ["trafficRemoved", traffic.removed],
      ],
    },
    {
      key: "businesses",
      rows: [
        ["businessesClaimed", businesses.claimed],
        ["businessesApproved", businesses.approved],
      ],
    },
    {
      key: "routes",
      rows: [
        ["routesSubmitted", routes.submitted],
        ["routesPublished", routes.published],
      ],
    },
    {
      key: "people",
      rows: [
        ["peopleVerified", people.verified],
        ["peopleContributors", people.contributors],
      ],
    },
  ] as const;
  const most = Math.max(1, ...topCategories.map((category) => category.count));

  return (
    <>
      <Figure
        value={consultations.opened}
        id="report-opened"
        caption={t("metrics.consultationsOpened")}
        style={styles.start}
      />
      {sections.map(({ key, rows }, index) => (
        <Fragment key={key}>
          <GroupHeader title={t(`sections.${key}`)} first={index === 0} />
          <RowGroup>
            {rows.map(([label, value]) => (
              <Row
                key={label}
                title={t(`metrics.${label}`)}
                chip={{
                  label: typeof value === "number" ? f.number(value) : value,
                }}
              />
            ))}
          </RowGroup>
        </Fragment>
      ))}
      {topCategories.length ? (
        <>
          <GroupHeader title={t("sections.topCategories")} />
          <Card style={styles.categories}>
            {topCategories.map(({ name, count }) => (
              <View key={name} style={styles.category} accessible>
                <View style={styles.figure}>
                  <Text style={styles.metricLabel}>{name}</Text>
                  <Text variant="bodyStrong" tabular>
                    {f.number(count)}
                  </Text>
                </View>
                <View style={[styles.track, { backgroundColor: colors.fill }]}>
                  <View
                    style={[
                      styles.track,
                      {
                        width: `${(count / most) * 100}%`,
                        backgroundColor: colors.accent,
                      },
                    ]}
                  />
                </View>
              </View>
            ))}
          </Card>
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    flexGrow: 1,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    paddingTop: space.sm,
    paddingBottom: space.xxl,
  },
  /** Fills the page, so a state centres. */
  loaded: { flexGrow: 1 },
  page: { flex: 1 },
  heading: { gap: space.xs, paddingBottom: space.md },
  start: { alignSelf: "flex-start" },
  skeleton: { gap: space.sm },
  intro: { gap: space.xs, paddingBottom: space.md },
  skeletonHeader: { paddingTop: space.sm },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    paddingHorizontal: space.md,
    paddingVertical: 12,
    minHeight: 56,
  },
  figure: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  categories: { gap: space.md },
  metricLabel: { flexShrink: 1 },
  category: { gap: space.xs },
  track: { height: space.sm, borderRadius: radius.pill },
});
