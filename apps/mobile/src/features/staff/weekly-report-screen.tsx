import { ORPCError } from "@orpc/client";
import { useQuery } from "@tanstack/react-query";
import { Directory, File, Paths } from "expo-file-system";
import { Stack, useLocalSearchParams, useNavigation } from "expo-router";
import * as Sharing from "expo-sharing";
import {
  Download,
  FileText,
  Hourglass,
  MapPin,
  MessageSquare,
  Share2,
  ShieldAlert,
  TriangleAlert,
} from "lucide-react-native";
import { useRef, useState } from "react";
import {
  ScrollView,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { type ApiOutputs, api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { API_ORIGIN } from "@/lib/config";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { RowGroup } from "@/ui/list";
import { ErrorStateView, SkeletonLine, StateView } from "@/ui/states";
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
    refetchOnReconnect: false,
    refetchOnWindowFocus: false,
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
      const detail = await staffCall(() =>
        api.reports.detail({ reportId: id }),
      );
      if (!detail.pdfUrl) {
        setExportError("unavailable");
        return;
      }
      if (!navigation.isFocused() || session !== (await authClient.getCookie()))
        return;
      const title = `${tg("weekly")} ${detail.municipalityName}`;
      const file = await downloadPdf(id, title, detail.pdfUrl);
      if (!navigation.isFocused() || session !== (await authClient.getCookie()))
        return;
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

  return (
    <ScrollView
      style={{ backgroundColor: colors.grouped }}
      contentInsetAdjustmentBehavior="automatic"
      contentContainerStyle={styles.content}
    >
      <Stack.Screen
        options={{
          title: tg("weekly"),
          headerRight: data
            ? () => (
                <IconButton
                  icon={Share2}
                  label={tc("share")}
                  onPress={() => void exportPdf("share")}
                  disabled={preparing}
                />
              )
            : undefined,
        }}
      />
      {notFound ? (
        <StateView icon={FileText} title={t("notFound")} />
      ) : isPending || (userId && report.isPending && !waitingOffline) ? (
        <View style={styles.skeleton} accessibilityLabel={tc("loading")}>
          <SkeletonLine width="64%" lineHeight={42} barHeight={24} />
          <SkeletonLine width="78%" lineHeight={24} />
          <Card>
            <SkeletonLine width="88%" lineHeight={72} barHeight={56} />
          </Card>
          <Card>
            <SkeletonLine width="75%" lineHeight={72} barHeight={56} />
          </Card>
        </View>
      ) : !userId || forbidden ? (
        <StateView icon={ShieldAlert} title={t("forbidden")} />
      ) : !data ? (
        <ErrorStateView
          offline={waitingOffline || isNetworkError(report.error)}
          onRetry={() => void report.refetch()}
        />
      ) : (
        <>
          <View style={styles.heading}>
            <Text variant="display" accessibilityRole="header">
              {data.municipalityName}
            </Text>
            <Text tone="secondary">
              {t("week", {
                start: format.dateTime(new Date(data.periodStart), {
                  day: "numeric",
                  month: "long",
                }),
                end: format.dateTime(new Date(data.periodEnd), {
                  day: "numeric",
                  month: "long",
                }),
              })}
            </Text>
          </View>
          {data.metrics ? (
            <ReportMetrics values={data.metrics} />
          ) : (
            <StateView
              icon={FileText}
              title={data.status === "ready" ? t("unreadable") : t(data.status)}
            />
          )}
          <PillButton
            label={preparing ? t("preparingPdf") : t("downloadPdf")}
            icon={Download}
            loading={preparing}
            onPress={() => void exportPdf("preview")}
          />
          {exportError ? (
            <Text tone="danger" align="center" accessibilityLiveRegion="polite">
              {exportError === "unavailable"
                ? tg("weeklyUnavailable")
                : exportError === "offline"
                  ? tc("offlineBody")
                  : t("pdfFailed")}
            </Text>
          ) : null}
        </>
      )}
    </ScrollView>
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
  const { width, fontScale } = useWindowDimensions();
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
  const headline = [
    {
      value: places.published,
      label: "placesPublished",
      area: "places",
      icon: MapPin,
    },
    {
      value: consultations.opened,
      label: "consultationsOpened",
      area: "consultations",
      icon: MessageSquare,
    },
    {
      value: consultations.stillOpen,
      label: "consultationsStillOpen",
      area: "consultations",
      icon: Hourglass,
    },
    {
      value: traffic.reported,
      label: "trafficReported",
      area: "traffic",
      icon: TriangleAlert,
    },
  ] as const;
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
  const twoColumns = width / fontScale >= 340;

  return (
    <>
      <View style={styles.grid}>
        {headline.map(({ value, label, area, icon }) => (
          <Card
            key={label}
            style={[styles.tile, { flexBasis: twoColumns ? "46%" : "100%" }]}
          >
            <View style={styles.figure}>
              <Text variant="display">{f.number(value)}</Text>
              <Icon as={icon} color="textTertiary" size={20} />
            </View>
            <Text variant="bodyStrong">{t(`metrics.${label}`)}</Text>
            <Text tone="secondary" variant="callout">
              {t(`sections.${area}`)}
            </Text>
          </Card>
        ))}
      </View>
      {sections.map(({ key, rows }) => (
        <View style={styles.section} key={key}>
          <Text variant="title3" accessibilityRole="header">
            {t(`sections.${key}`)}
          </Text>
          <RowGroup>
            {rows.map(([label, value]) => (
              <View style={styles.metric} key={label} accessible>
                <Text style={styles.metricLabel}>{t(`metrics.${label}`)}</Text>
                <Text variant="bodyStrong">
                  {typeof value === "number" ? f.number(value) : value}
                </Text>
              </View>
            ))}
          </RowGroup>
        </View>
      ))}
      {topCategories.length ? (
        <View style={styles.section}>
          <Text variant="title3" accessibilityRole="header">
            {t("sections.topCategories")}
          </Text>
          <Card style={styles.section}>
            {topCategories.map(({ name, count }) => (
              <View key={name} style={styles.category} accessible>
                <View style={styles.figure}>
                  <Text style={styles.metricLabel}>{name}</Text>
                  <Text variant="bodyStrong">{f.number(count)}</Text>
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
        </View>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  content: {
    gap: space.lg,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
    padding: space.gutter,
    paddingBottom: space.xxl,
  },
  heading: { gap: space.xs },
  skeleton: { gap: space.md },
  grid: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  tile: { flexGrow: 1, gap: space.xs },
  figure: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
  },
  section: { gap: space.sm },
  metric: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    gap: space.md,
    minHeight: 48,
    paddingHorizontal: space.md,
    paddingVertical: space.sm,
  },
  metricLabel: { flexShrink: 1 },
  category: { gap: space.xs },
  track: { height: space.sm, borderRadius: radius.pill },
});
