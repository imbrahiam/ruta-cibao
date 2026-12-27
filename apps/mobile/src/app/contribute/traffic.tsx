import { isDefinedError } from "@orpc/client";
import { reportTrafficInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useEffect, useRef, useState } from "react";
import { Keyboard } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useDefaultToCurrentLocation } from "@/features/contributions/current-location";
import { errorReason } from "@/features/contributions/error-reason";
import {
  type FormFailure,
  FormScreen,
  useDiscardGuard,
} from "@/features/contributions/form-screen";
import {
  LocationField,
  useFormLocation,
} from "@/features/contributions/location-field";
import { SentView } from "@/features/contributions/sent-view";
import { SignGrid, SignGridSkeleton } from "@/features/contributions/sign-grid";
import type { PickedLocation } from "@/features/map/picked-location";
import { trafficSignKind } from "@/features/map/traffic-signs";
import { useFormDraft } from "@/features/offline/drafts";
import {
  isNetworkError,
  withOfflineFallback,
} from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { SavedCopyNotice } from "@/features/offline/saved-copy-notice";
import { offlineTrafficCategories } from "@/features/offline/traffic";
import { transportProblem } from "@/features/offline/transport";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Field } from "@/ui/field";
import { ErrorStateView, StateView } from "@/ui/states";

type Problem =
  | "duplicate"
  | "outside"
  | "limited"
  | "offline"
  | "serverDown"
  | "error";

type TrafficDraft = {
  category: string | null;
  description: string;
  location: PickedLocation | null;
};

/** The detail field's height: a few lines of a road's story. */
const DETAIL_HEIGHT = 88;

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
  // One request per report as sent: a resend after no answer reuses its id
  // and the time it was seen, so the server recognises it; a changed report
  // goes as a new one.
  const attempt = useRef<{
    id: string;
    observedAt: string;
    content: string;
  } | null>(null);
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
        if (transport) {
          setProblem(transport);
          return;
        }
        // A refused request is not sent again under the same id.
        attempt.current = null;
        if (isDefinedError(error) && error.code === "DUPLICATE_REPORT") {
          setProblem("duplicate");
        } else if (errorReason(error) === "outside_province") {
          setProblem("outside");
        } else if (errorReason(error) === "rate_limited") {
          setProblem("limited");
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
    const words = description.trim() || undefined;
    const content = JSON.stringify([category, point.lng, point.lat, words]);
    if (attempt.current?.content !== content) {
      attempt.current = {
        id: requestId(),
        observedAt: new Date().toISOString(),
        content,
      };
    }
    report.mutate({
      requestId: attempt.current.id,
      categoryId: category,
      location: { lng: point.lng, lat: point.lat },
      shape: "point",
      extentMeters: 500,
      observedAt: attempt.current.observedAt,
      description: words,
    });
  };

  const failure: FormFailure | null = !problem
    ? null
    : problem === "duplicate"
      ? {
          icon: "users",
          tone: "neutral",
          title: t("traffic.duplicate"),
          body: t("traffic.duplicateBody"),
        }
      : problem === "offline"
        ? {
            icon: "wifiOff",
            tone: "offline",
            title: tc("offline"),
            retry: true,
          }
        : problem === "serverDown"
          ? {
              icon: "cloudAlert",
              tone: "warning",
              title: tc("serverDown"),
              retry: true,
            }
          : problem === "error"
            ? {
                icon: "alertCircle",
                tone: "danger",
                title: tc("errorTitle"),
                retry: true,
              }
            : {
                icon: "alertCircle",
                tone: "danger",
                title:
                  problem === "outside"
                    ? t("traffic.outsideProvince")
                    : t("traffic.rateLimited"),
              };

  return (
    <FormScreen
      testID="traffic-submit"
      failure={failure}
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
        <SignGridSkeleton />
      ) : categories.isError ? (
        <ErrorStateView
          layout="inline"
          error={categories.error}
          offline={isNetworkError(categories.error)}
          onRetry={() => void categories.refetch()}
        />
      ) : categories.data?.length ? (
        <SignGrid
          categories={categories.data}
          selected={category}
          onSelect={(next) => set((value) => ({ ...value, category: next }))}
        />
      ) : (
        <StateView icon="warning" title={t("traffic.noCategories")} />
      )}
      <LocationField point={point} title={t("location")} required />
      <Field
        label={t("traffic.description")}
        helper={tc("optional")}
        value={description}
        onChangeText={(next) =>
          set((value) => ({ ...value, description: next }))
        }
        multiline
        minHeight={DETAIL_HEIGHT}
        maxLength={280}
      />
    </FormScreen>
  );
}
