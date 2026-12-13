import { router } from "expo-router";
import { ScrollView, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { Figure } from "@/ui/figure";
import { ActivityRow, GroupHeader, ROW_GAP, Row, RowGroup } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Reveal, Skeleton, StateView } from "@/ui/states";
import { StatusTag } from "@/ui/tags";
import { Text } from "@/ui/text";
import { radius, space, useTheme } from "@/ui/theme";
import { sheetContent } from "./sheet-style";
import { KIND_GLYPHS, rankIndex, useReputation } from "./use-reputation";

export function RankSheet() {
  const { colors } = useTheme();
  const t = useTranslations("reputation");
  const ta = useTranslations("account");
  const tc = useTranslations("common");
  const { signedIn, isPending } = useMe();
  const query = useReputation();
  const reputation = query.data;
  const offline = query.fetchStatus === "paused";

  return (
    <ScrollView
      style={{ backgroundColor: colors.page }}
      contentContainerStyle={sheetContent}
    >
      <SheetHeader title={t("rankSheetTitle")} />
      {reputation ? (
        <Reveal style={styles.loaded}>
          <Figure
            id="rank-points"
            value={reputation.points}
            unit={t("pointsLabel")}
          />
          <Text variant="lead">{t("rankSheetBody")}</Text>
          <RowGroup>
            {reputation.ranks.map((step, i) => (
              <ActivityRow
                key={step.id}
                title={t(`rank.${step.id}`)}
                leading={
                  <RankEmblem
                    rank={step.id}
                    size={40}
                    reached={i <= rankIndex(reputation)}
                  />
                }
                trailing={
                  step.id === reputation.rank ? (
                    <StatusTag
                      icon="check"
                      label={t("yourLevel")}
                      tone="accent"
                    />
                  ) : (
                    <StatusTag label={t("rangeFrom", { min: step.min })} />
                  )
                }
                meta={
                  step.id === reputation.rank
                    ? `${t(`rankLine.${step.id}`)}\n${t("rangeFrom", { min: step.min })}`
                    : t(`rankLine.${step.id}`)
                }
              />
            ))}
          </RowGroup>
          <GroupHeader title={t("contributions")} />
          <RowGroup>
            {reputation.breakdown.map((line) => (
              <Row
                key={line.kind}
                icon={KIND_GLYPHS[line.kind]}
                title={t(`kind.${line.kind}`)}
                subtitle={t("yours", { count: line.count })}
                chip={{ label: t("pointsEach", { points: line.each }) }}
              />
            ))}
          </RowGroup>
        </Reveal>
      ) : isPending || (signedIn && query.isPending && !offline) ? (
        <View
          accessible
          accessibilityLabel={tc("loading")}
          style={styles.loading}
        >
          <Skeleton width="35%" height={56} />
          <Skeleton height={20} width="85%" />
          <View style={[styles.skeletons, { backgroundColor: colors.card }]}>
            {[1, 2, 3, 4].map((row) => (
              <View key={row} style={styles.skeletonRow}>
                <Skeleton width={40} height={40} rounded={20} />
                <View style={styles.skeletonText}>
                  <Skeleton width="45%" height={16} />
                  <Skeleton width="70%" height={14} />
                </View>
              </View>
            ))}
          </View>
        </View>
      ) : signedIn ? (
        <ErrorStateView
          layout="inline"
          offline={offline || isNetworkError(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <StateView
          icon="user"
          title={ta("signedOutTitle")}
          body={ta("signedOutBody")}
          action={{
            label: ta("signIn"),
            icon: "logIn",
            onPress: () => router.push("/sign-in"),
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  loading: { gap: space.md },
  loaded: { gap: space.md },
  skeletons: { borderRadius: radius.card, borderCurve: "continuous" },
  skeletonRow: {
    flexDirection: "row",
    alignItems: "center",
    gap: ROW_GAP,
    padding: space.md,
  },
  skeletonText: { flex: 1, gap: space.sm },
});
