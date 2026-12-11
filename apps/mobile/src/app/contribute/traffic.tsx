import { isDefinedError } from "@orpc/client";
import { reportTrafficInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { CircleAlert, Users } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useDefaultToCurrentLocation } from "@/features/contributions/current-location";
import { errorReason } from "@/features/contributions/error-reason";
import { FormScreen, SentView } from "@/features/contributions/form-screen";
import {
  LocationField,
  useFormLocation,
} from "@/features/contributions/location-field";
import { SignGrid } from "@/features/contributions/sign-grid";
import {
  isNetworkError,
  withOfflineFallback,
} from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { offlineTrafficCategories } from "@/features/offline/traffic";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space } from "@/ui/theme";

type Problem = "duplicate" | "outside" | "offline" | "error";

/**
 * Report what is happening on a road: pick the sign, mark where, add a line if
 * it helps. Where you are standing fills in by itself when location is allowed.
 */
export default function ReportTrafficScreen() {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
  const { me } = useMe();
  const queryClient = useQueryClient();
  const point = useFormLocation();
  useDefaultToCurrentLocation(point);
  const [id, setId] = useState(requestId);
  const [category, setCategory] = useState<string | null>(null);
  const [description, setDescription] = useState("");
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sent, setSent] = useState<"sent" | "queued" | null>(null);
  const categories = useQuery({
    queryKey: [...orpc.traffic.categories.queryOptions().queryKey],
    queryFn: withOfflineFallback(
      () => api.traffic.categories(),
      offlineTrafficCategories,
    ),
  });
  const selected = categories.data?.find((item) => item.id === category);

  const report = useMutation(
    orpc.traffic.report.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.traffic.active.key() });
        queryClient.invalidateQueries({
          queryKey: orpc.places.contributions.key(),
        });
        setSent("sent");
      },
      onError: async (error, input) => {
        if (isNetworkError(error) && me?.kind === "member" && me.userId) {
          try {
            await enqueueOutbox({
              userId: me.userId,
              procedure: "traffic.report",
              input: reportTrafficInput.parse(input),
              title: selected?.name,
            });
            setSent("queued");
            return;
          } catch {
            // expected: a failed local save keeps the report on screen.
          }
        }
        void haptic("error");
        if (isNetworkError(error)) {
          setProblem("offline");
          return;
        }
        // A refused request is not sent again under the same id.
        setId(requestId());
        if (isDefinedError(error) && error.code === "DUPLICATE_REPORT") {
          setProblem("duplicate");
        } else if (errorReason(error) === "outside_province") {
          setProblem("outside");
        } else {
          setProblem("error");
        }
      },
    }),
  );

  if (sent) {
    return (
      <SentView
        queued={sent === "queued"}
        title={sent === "queued" ? to("queuedToast") : t("traffic.sent")}
        message={
          sent === "queued" ? to("queuedToastBody") : t("traffic.sentBody")
        }
      />
    );
  }

  const send = () => {
    if (!category || !point) return;
    setProblem(null);
    report.mutate({
      requestId: id,
      categoryId: category,
      location: { lng: point.lng, lat: point.lat },
      shape: "point",
      extentMeters: 500,
      observedAt: new Date().toISOString(),
      description: description.trim() || undefined,
    });
  };

  return (
    <FormScreen
      title={t("traffic.question")}
      lead={t("traffic.body")}
      submit={t("traffic.submit")}
      sending={report.isPending}
      enabled={Boolean(category && point)}
      onSend={send}
    >
      <SavedCopyNotice date={categories.data?.savedCopyAt} />
      {categories.isPending ? (
        <View style={styles.skeletons}>
          {[0, 1, 2, 3, 4, 5].map((key) => (
            <Skeleton
              key={key}
              width="31.5%"
              height={112}
              rounded={radius.option}
            />
          ))}
        </View>
      ) : (
        <SignGrid
          categories={categories.data ?? []}
          selected={category}
          onSelect={setCategory}
        />
      )}
      <LocationField point={point} title={t("place.location")} required />
      <Field
        label={t("traffic.description")}
        helper={tc("optional")}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={280}
      />
      {problem === "duplicate" ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <View style={styles.noticeTitle}>
            <Icon as={Users} size={18} color="accent" />
            <Text variant="bodyStrong">{t("traffic.duplicate")}</Text>
          </View>
          <Text tone="secondary">{t("traffic.duplicateBody")}</Text>
        </View>
      ) : problem ? (
        <View style={styles.noticeTitle} accessibilityLiveRegion="polite">
          <Icon as={CircleAlert} size={18} color="dangerInk" />
          <Text variant="callout" tone="danger" style={styles.flex}>
            {problem === "outside"
              ? t("traffic.outsideProvince")
              : problem === "offline"
                ? tc("offline")
                : tc("errorTitle")}
          </Text>
        </View>
      ) : null}
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  skeletons: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
  notice: { gap: space.sm, paddingVertical: space.sm },
  noticeTitle: { flexDirection: "row", alignItems: "center", gap: space.sm },
  flex: { flex: 1 },
});
