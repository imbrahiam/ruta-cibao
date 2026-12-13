import type { ApiOutputs } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import Animated, {
  FadeIn,
  FadeOut,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { problemCopy, transportProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { PillButton } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, TOUCH, timing } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { type PlaceInfo, placeDetailOptions } from "./place-data";

type Place = Pick<
  ApiOutputs["places"]["detail"],
  "id" | "slug" | "myVerdict" | "trust"
>;

export function PlaceVerification({
  place,
  report = false,
}: {
  place: PlaceInfo;
  report?: boolean;
}) {
  if (!place?.trust || place.isMine || place.savedCopyAt) return null;
  return (
    <Verification place={{ ...place, trust: place.trust }} report={report} />
  );
}

function Verification({ place, report }: { place: Place; report: boolean }) {
  const [expanded, setExpanded] = useState(false);
  const t = useTranslations();
  const toast = useToast();
  const client = useQueryClient();
  const asMember = useMemberAction();
  const reduced = useReducedMotion();
  const confirm = useMutation(
    orpc.places.confirm.mutationOptions({
      onSuccess: async (trust, { verdict }) => {
        const options = placeDetailOptions(place.slug);
        client.setQueryData<Awaited<ReturnType<typeof options.queryFn>>>(
          options.queryKey,
          (cached) =>
            cached?.trust && !cached.savedCopyAt
              ? { ...cached, trust, myVerdict: verdict }
              : cached,
        );
        toast.show({ title: t("place.thanks") });
        await client.invalidateQueries({ queryKey: options.queryKey });
      },
      onError: async (error) => {
        const copy = problemCopy(await transportProblem(error));
        toast.show({
          title: t(`common.${copy.title}`),
          body: t(`common.${copy.body}`),
          tone: "error",
        });
      },
    }),
  );
  const status =
    place.trust.confirmations > 0
      ? t("place.confirmationCount", { count: place.trust.confirmations })
      : place.trust.state === "confirmed" || place.trust.state === "doubted"
        ? t(`place.trust.${place.trust.state}`)
        : null;
  const inner = (
    <>
      <PressableScale
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityLabel={t("place.stillThere")}
        accessibilityHint={t("place.verify")}
        accessibilityState={{ expanded }}
        testID="place-verification"
        style={styles.row}
      >
        <View style={styles.copy}>
          <Text variant="heading">{t("place.stillThere")}</Text>
          {status ? (
            <Text variant="callout" tone="secondary">
              {status}
            </Text>
          ) : null}
          {place.myVerdict ? (
            <View style={styles.verdict}>
              <Icon name="checkCircle" size={16} color="accentInk" />
              <Text variant="callout" tone="accent">
                {t(`place.${place.myVerdict}`)}
              </Text>
            </View>
          ) : null}
        </View>
        <Animated.View
          style={{
            transform: [{ rotate: expanded ? "180deg" : "0deg" }],
            transitionProperty: "transform",
            transitionDuration: reduced ? 0 : timing.fast,
          }}
        >
          <Icon name="chevronDown" size={20} color="textSecondary" />
        </Animated.View>
      </PressableScale>
      {expanded ? (
        <Animated.View
          entering={reduced ? undefined : FadeIn.duration(timing.fast)}
          exiting={reduced ? undefined : FadeOut.duration(timing.fast)}
          style={styles.answers}
          accessibilityRole="radiogroup"
          accessibilityLabel={t("place.stillThere")}
        >
          {(["exists", "gone"] as const).map((verdict) => (
            <View style={styles.answer} key={verdict}>
              <PillButton
                label={t(`place.${verdict}`)}
                icon={verdict === "exists" ? "checkCircle" : "pinOff"}
                kind="quiet"
                role="radio"
                selected={place.myVerdict === verdict}
                haptic="selection"
                loading={
                  confirm.isPending && confirm.variables?.verdict === verdict
                }
                testID={`place-verdict-${verdict}`}
                onPress={() =>
                  asMember(() => {
                    if (confirm.isPending || place.myVerdict === verdict)
                      return;
                    confirm.mutate({ placeId: place.id, verdict });
                  })
                }
              />
            </View>
          ))}
        </Animated.View>
      ) : null}
    </>
  );
  // In the map sheet the question sits straight on the sheet, never a card
  // inside it; on the page it is a card on the grey field.
  return (
    <Animated.View
      style={styles.block}
      layout={reduced ? undefined : LinearTransition.duration(timing.base)}
    >
      {report ? (
        <View style={styles.card}>{inner}</View>
      ) : (
        <Card
          padded={false}
          style={[styles.card, styles.pad, expanded && styles.open]}
        >
          {inner}
        </Card>
      )}
      {report ? (
        <PillButton
          label={t("place.report")}
          icon="flag"
          kind="quiet"
          compact
          fill={false}
          testID="place-report"
          onPress={() =>
            asMember(() =>
              router.push({
                pathname: "/place/report",
                params: { placeId: place.id },
              }),
            )
          }
        />
      ) : null}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  block: { gap: space.md },
  card: { gap: space.md },
  // The 44-48 pt row is the card's height; this is only its side air.
  pad: { paddingHorizontal: space.md, paddingVertical: space.sm },
  row: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  copy: { flex: 1, gap: space.xs },
  verdict: { flexDirection: "row", alignItems: "center", gap: space.xs },
  open: { paddingBottom: space.md },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  answer: { flexGrow: 1, minWidth: space.xl * 4 },
});
