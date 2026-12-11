import type { ApiOutputs } from "@ruta/contracts";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  ChevronDown,
  ChevronUp,
  CircleCheck,
  Flag,
  MapPinOff,
} from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMemberAction } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { Button } from "@/ui/button";
import { Icon } from "@/ui/icon";
import { PressableScale } from "@/ui/pressable";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, TOUCH } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { type PlaceInfo, placeDetailOptions } from "./place-data";
import { PlaceReportForm } from "./place-report-form";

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
  const [reporting, setReporting] = useState(false);
  const t = useTranslations();
  const toast = useToast();
  const client = useQueryClient();
  const asMember = useMemberAction();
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
      onError: () =>
        toast.show({ title: t("common.errorTitle"), tone: "error" }),
    }),
  );
  const status =
    place.trust.confirmations > 0
      ? t("place.confirmationCount", { count: place.trust.confirmations })
      : place.trust.state === "confirmed" || place.trust.state === "doubted"
        ? t(`place.trust.${place.trust.state}`)
        : null;
  return (
    <Card style={styles.card}>
      <PressableScale
        onPress={() => setExpanded(!expanded)}
        accessibilityRole="button"
        accessibilityState={{ expanded }}
        style={styles.row}
      >
        <View style={styles.copy}>
          <Text variant="headline">{t("place.stillThere")}</Text>
          {status ? (
            <Text variant="callout" tone="secondary">
              {status}
            </Text>
          ) : null}
          {place.myVerdict ? (
            <View style={styles.verdict}>
              <Icon as={CircleCheck} size={16} color="accent" />
              <Text variant="callout" tone="accent">
                {t(`place.${place.myVerdict}`)}
              </Text>
            </View>
          ) : null}
        </View>
        <Icon
          as={expanded ? ChevronUp : ChevronDown}
          size={20}
          color="textSecondary"
        />
      </PressableScale>
      {expanded ? (
        <View style={styles.answers}>
          {(["exists", "gone"] as const).map((verdict) => (
            <View style={styles.answer} key={verdict}>
              <Button
                label={t(`place.${verdict}`)}
                icon={verdict === "exists" ? CircleCheck : MapPinOff}
                variant={place.myVerdict === verdict ? "tertiary" : "secondary"}
                block
                disabled={confirm.isPending || place.myVerdict === verdict}
                loading={
                  confirm.isPending && confirm.variables?.verdict === verdict
                }
                onPress={() =>
                  asMember(() => confirm.mutate({ placeId: place.id, verdict }))
                }
              />
            </View>
          ))}
        </View>
      ) : null}
      {report ? (
        reporting ? (
          <PlaceReportForm
            placeId={place.id}
            onClose={() => setReporting(false)}
            onSent={() => setReporting(false)}
          />
        ) : (
          <Button
            label={t("place.report")}
            icon={Flag}
            variant="secondary"
            block
            onPress={() => asMember(() => setReporting(true))}
          />
        )
      ) : null}
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { gap: space.md },
  row: {
    minHeight: TOUCH,
    flexDirection: "row",
    alignItems: "center",
    gap: space.sm,
  },
  copy: { flex: 1, gap: space.xs },
  verdict: { flexDirection: "row", alignItems: "center", gap: space.xs },
  answers: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  answer: { flexGrow: 1, flexBasis: 128 },
});
