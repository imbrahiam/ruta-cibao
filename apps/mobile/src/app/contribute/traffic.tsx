import { isDefinedError } from "@orpc/client";
import { reportTrafficInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useDefaultToCurrentLocation } from "@/features/contributions/current-location";
import { errorReason } from "@/features/contributions/error-reason";
import {
  FormScreen,
  useDiscardGuard,
} from "@/features/contributions/form-screen";
import {
  LocationField,
  useFormLocation,
} from "@/features/contributions/location-field";
import { SentView } from "@/features/contributions/sent-view";
import { SignGrid } from "@/features/contributions/sign-grid";
import type { PickedLocation } from "@/features/map/picked-location";
import { trafficSignKind } from "@/features/map/traffic-signs";
import { useFormDraft } from "@/features/offline/drafts";
import { withOfflineFallback } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { offlineTrafficCategories } from "@/features/offline/traffic";
import { transportProblem } from "@/features/offline/transport";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { haptic } from "@/ui/pressable";
import { ErrorStateView, Skeleton } from "@/ui/states";
import { Text } from "@/ui/text";
import { radius, space } from "@/ui/theme";

type Problem = "duplicate" | "outside" | "offline" | "serverDown" | "error";

type TrafficDraft = {
  category: string | null;
  description: string;
  location: PickedLocation | null;
};

const BLANK: TrafficDraft = { category: null, description: "", location: null };

/** A point marked hours ago is not where the road is now: keep the words only. */
const STALE_POINT = {
  after: 2 * 60 * 60 * 1000,
  keep: (value: TrafficDraft) => ({ ...value, location: null }),
};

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
  const draft = useFormDraft<TrafficDraft>("traffic", BLANK, {
    stale: STALE_POINT,
  });
  const { set } = draft;
  const { category, description } = draft.value;
  const point = useFormLocation(draft.value.location);
  useDefaultToCurrentLocation(point);
  // Where you stand fills in by itself, so the point alone is not work to
  // keep: the draft holds it only once a sign is chosen or a line typed.
  const typed = category !== null || description.trim().length > 0;
  useEffect(() => {
    if (!typed) return;
    set((value) =>
      value.location === point ? value : { ...value, location: point },
    );
  }, [typed, point, set]);
  const [id, setId] = useState(requestId);
  const [problem, setProblem] = useState<Problem | null>(null);
  const [sent, setSent] = useState<"sent" | "offline" | "serverDown" | null>(
    null,
  );
  const categories = useQuery({
    queryKey: [...orpc.traffic.categories.queryOptions().queryKey],
    // Offline the query must still run, to fall back on the saved copy.
    networkMode: "always",
    queryFn: withOfflineFallback(
      () => api.traffic.categories(),
      offlineTrafficCategories,
    ),
  });
  const selected = categories.data?.find((item) => item.id === category);

  const report = useMutation(
    orpc.traffic.report.mutationOptions({
      // Offline the default would park the send until the signal returns,
      // with the form stuck sending: it must fail now and go to the outbox.
      networkMode: "always",
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.traffic.active.key() });
        queryClient.invalidateQueries({
          queryKey: orpc.places.contributions.key(),
        });
        queryClient.invalidateQueries({ queryKey: orpc.reputation.get.key() });
        draft.clear();
        Keyboard.dismiss();
        setSent("sent");
      },
      onError: async (error, input) => {
        const transport = await transportProblem(error);
        if (transport && me?.kind === "member" && me.userId) {
          try {
            await enqueueOutbox({
              userId: me.userId,
              procedure: "traffic.report",
              input: reportTrafficInput.parse(input),
              title: selected?.name,
            });
            draft.clear();
            Keyboard.dismiss();
            setSent(transport);
            return;
          } catch {
            // expected: a failed local save keeps the report on screen.
          }
        }
        void haptic("error");
        if (transport) {
          setProblem(transport);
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

  // Starting over keeps the point: a new report starts where you stand.
  const guard = useDiscardGuard(
    !sent && typed && !report.isPending,
    draft.discard,
  );

  if (sent) {
    const queued = sent === "sent" ? false : sent;
    return (
      <SentView
        queued={queued}
        title={queued ? to("queuedToast") : t("traffic.sent")}
        message={queued ? to("queuedToastBody") : t("traffic.sentBody")}
        summary={{
          kind: "traffic",
          title: selected?.name ?? t("traffic.title"),
          municipality: point?.municipalityName ?? undefined,
          sign: selected
            ? trafficSignKind(selected.name, selected.icon)
            : undefined,
          expiresAt: report.data?.expiresAt ?? null,
        }}
      />
    );
  }

  const missing = [
    !category && t("missing.sign"),
    !point && t("missing.location"),
  ].filter((field): field is string => typeof field === "string");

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
      enabled={missing.length === 0}
      missing={missing}
      onSend={send}
      onPullToDismiss={guard.ask}
      draft={{
        restored: draft.restored,
        value: draft.value,
        onRestart: draft.discard,
      }}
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
      ) : categories.isError ? (
        <ErrorStateView
          layout="inline"
          error={categories.error}
          onRetry={() => void categories.refetch()}
        />
      ) : (
        <SignGrid
          categories={categories.data ?? []}
          selected={category}
          onSelect={(next) => set((value) => ({ ...value, category: next }))}
        />
      )}
      <LocationField point={point} title={t("place.location")} required />
      <Field
        label={t("traffic.description")}
        helper={tc("optional")}
        value={description}
        onChangeText={(next) =>
          set((value) => ({ ...value, description: next }))
        }
        multiline
        minHeight={88}
        maxLength={280}
      />
      {problem === "duplicate" ? (
        <View style={styles.notice} accessibilityLiveRegion="polite">
          <View style={styles.noticeTitle}>
            <Icon name="users" size={18} color="accent" />
            <Text variant="bodyStrong">{t("traffic.duplicate")}</Text>
          </View>
          <Text tone="secondary">{t("traffic.duplicateBody")}</Text>
        </View>
      ) : problem ? (
        <View style={styles.noticeTitle} accessibilityLiveRegion="polite">
          <Icon name="alertCircle" size={18} color="dangerInk" />
          <Text variant="callout" tone="danger" style={styles.flex}>
            {problem === "outside"
              ? t("traffic.outsideProvince")
              : problem === "error"
                ? tc("errorTitle")
                : tc(problem)}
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
