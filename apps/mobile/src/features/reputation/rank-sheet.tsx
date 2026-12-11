import { router } from "expo-router";
import { UserRound } from "lucide-react-native";
import { ScrollView, StyleSheet, View } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { isNetworkError } from "@/features/offline/fallback";
import { ActivityRow, GroupHeader, Row, RowGroup } from "@/ui/list";
import { RankEmblem } from "@/ui/reputation";
import { SheetHeader } from "@/ui/sheet-header";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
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
  const format = useFormatter();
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
        <>
          <View>
            <Text variant="figure">{format.number(reputation.points)}</Text>
            <Text variant="callout" tone="secondary">
              {t("pointsLabel")}
            </Text>
          </View>
          <Text variant="lead">{t("rankSheetBody")}</Text>
          <RowGroup>
            <View style={styles.ranks}>
              {reputation.ranks.map((step, i) => (
                <ActivityRow
                  key={step.id}
                  title={t(`rank.${step.id}`)}
                  meta={t(`rankLine.${step.id}`)}
                  leading={
                    <RankEmblem
                      rank={step.id}
                      size={40}
                      reached={i <= rankIndex(reputation)}
                    />
                  }
                  trailing={
                    <StatusTag
                      label={t("rangeFrom", { min: step.min })}
                      tone={step.id === reputation.rank ? "accent" : "neutral"}
                    />
                  }
                />
              ))}
            </View>
          </RowGroup>
          <GroupHeader title={t("contributions")} first />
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
        </>
      ) : isPending || (signedIn && query.isPending && !offline) ? (
        <View accessibilityLabel={tc("loading")} style={styles.loading}>
          <Skeleton width="35%" height={56} />
          <Skeleton height={176} rounded={radius.card} />
        </View>
      ) : signedIn ? (
        <ErrorStateView
          offline={offline || isNetworkError(query.error)}
          onRetry={() => void query.refetch()}
        />
      ) : (
        <StateView
          icon={UserRound}
          title={ta("signedOutTitle")}
          body={ta("signedOutBody")}
          action={{
            label: ta("signIn"),
            onPress: () => router.push("/sign-in"),
          }}
        />
      )}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  ranks: { paddingHorizontal: space.md },
  loading: { gap: space.md },
});
