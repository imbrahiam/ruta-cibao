import { ORPCError } from "@orpc/client";
import type { OpenConsultationInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import {
  ArrowRight,
  ChevronLeft,
  CircleCheck,
  CloudOff,
  MapPin,
  Send,
} from "lucide-react-native";
import { useCallback, useEffect, useMemo, useState } from "react";
import { BackHandler, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { uploadConsultationPhoto } from "@/features/consultations/photos";
import {
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { PhotoStrip } from "@/features/places/photo-strip";
import { type LocalPhoto, pickPhoto } from "@/features/places/photos";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { NativePicker } from "@/ui/native-picker";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { metrics, radius, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const MAX_PHOTOS = 4;
const STEPS = ["category", "municipality", "title", "body", "photos"] as const;

/**
 * Opening a case: what, where (municipality is required, a pin is optional),
 * and a description. Typed errors come back as sentences the person can act on.
 */
export default function NewConsultationScreen() {
  const t = useTranslations("consultations");
  const tc = useTranslations("common");
  const tp = useTranslations("contribute");
  const to = useTranslations("offline");
  const { me } = useMe();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const categories = useQuery(orpc.consultations.categories.queryOptions());
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  const picked = usePickedLocation();

  const [step, setStep] = useState(0);
  const [category, setCategory] = useState<string | null>(null);
  const [municipality, setMunicipality] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [serverError, setServerError] = useState<string | null>(null);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [queued, setQueued] = useState(false);

  useEffect(() => setPickedLocation(null), []);
  // The person's own town is the likely address of the case.
  useEffect(() => {
    const options = municipalities.data ?? [];
    setMunicipality((current) => {
      if (current) return current;
      if (me?.municipalityId && options.some((o) => o.id === me.municipalityId))
        return me.municipalityId;
      return options.length === 1 ? (options[0]?.id ?? null) : null;
    });
  }, [municipalities.data, me?.municipalityId]);
  useEffect(() => {
    if (picked?.municipalityId) setMunicipality(picked.municipalityId);
  }, [picked]);

  const open = useMutation({
    mutationFn: async (input: OpenConsultationInput) => {
      const result = await api.consultations.open(input);
      // The case exists; a photo that fails must not undo it.
      let failed = 0;
      for (const photo of photos) {
        try {
          await uploadConsultationPhoto(result.id, photo);
        } catch {
          failed += 1;
        }
      }
      return { result, failed };
    },
    onSuccess: ({ result, failed }) => {
      queryClient.invalidateQueries({
        queryKey: orpc.consultations.browse.key(),
      });
      if (failed > 0) {
        toast.show({
          title: tp("photos.failed", { count: failed }),
          tone: "error",
        });
      } else {
        toast.show({ title: t("opened"), body: t("openedBody") });
      }
      router.replace(`/consultation/${result.slug}`);
    },
    onError: async (error, input) => {
      if (isNetworkError(error) && me?.kind === "member" && me.userId) {
        try {
          await enqueueOutbox({
            userId: me.userId,
            procedure: "consultations.open",
            input,
            photos: photos.map(({ uri, requestId: photoId }) => ({
              uri,
              requestId: photoId,
            })),
          });
          setQueued(true);
          return;
        } catch {
          // expected: a failed local save keeps the case intact in memory.
        }
      }
      if (
        error instanceof ORPCError &&
        error.code === "MUNICIPALITY_MISMATCH"
      ) {
        setStep(1);
        setServerError(t("mismatch"));
        return;
      }
      setServerError(isNetworkError(error) ? tc("offline") : tc("errorTitle"));
    },
  });

  const addPhoto = async (source: "camera" | "library") => {
    try {
      const result = await pickPhoto(source);
      if (result.status === "denied") {
        toast.show({
          title: tp("photos.denied"),
          body: t("photoPermission"),
          tone: "info",
        });
      } else if (result.status === "picked") {
        setPhotos((current) => [...current, result.photo].slice(0, MAX_PHOTOS));
      }
    } catch {
      toast.show({ title: tp("photos.readError"), tone: "error" });
    }
  };

  const current = STEPS[step] ?? "category";
  const last = step === STEPS.length - 1;
  const valid = {
    category: !!category,
    municipality: !!municipality,
    title: title.trim().length >= 8,
    body: body.trim().length >= 40,
    photos: true,
  };

  const goBack = useCallback(() => {
    if (open.isPending) return true;
    if (queued || step === 0) return false;
    setServerError(null);
    setStep((current) => current - 1);
    return true;
  }, [open.isPending, queued, step]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        goBack,
      );
      return () => subscription.remove();
    }, [goBack]),
  );

  const next = () => {
    if (open.isPending || !valid[current]) return;
    setServerError(null);
    if (!last) {
      setStep(step + 1);
      return;
    }
    if (!category || !municipality || !valid.title || !valid.body) return;
    open.mutate({
      requestId: id,
      categoryId: category,
      municipalityId: municipality,
      title: title.trim(),
      body: body.trim(),
      location: picked ? { lng: picked.lng, lat: picked.lat } : undefined,
    });
  };

  const options = current === "category" ? categories : municipalities;
  const selection = current === "category" || current === "municipality";
  const ready =
    valid[current] && (!selection || options.isSuccess || !!options.data);

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen
        options={{
          headerShown: false,
          gestureEnabled: (step === 0 || queued) && !open.isPending,
        }}
      />
      {queued ? (
        <>
          <View
            style={[
              styles.sent,
              { paddingBottom: ACTION_BAR_SPACE + insets.bottom },
            ]}
          >
            <StateView
              icon={CloudOff}
              title={to("queuedToast")}
              body={to("queuedToastBody")}
            />
          </View>
          <ActionBar>
            <PillButton
              icon={CircleCheck}
              label={tc("done")}
              onPress={() => router.back()}
            />
          </ActionBar>
        </>
      ) : (
        <>
          <View
            style={[
              styles.top,
              {
                paddingTop: insets.top + space.sm,
                paddingLeft: insets.left + space.gutter,
                paddingRight: insets.right + space.gutter,
              },
            ]}
          >
            <View style={[styles.progress, { backgroundColor: colors.paper3 }]}>
              <View
                style={{
                  width: `${((step + 1) / STEPS.length) * 100}%`,
                  height: "100%",
                  backgroundColor: colors.accentInk,
                }}
              />
            </View>
            <View style={styles.nav}>
              <IconButton
                icon={ChevronLeft}
                label={tc("back")}
                variant="glass"
                disabled={open.isPending}
                onPress={() => {
                  if (!goBack()) router.back();
                }}
              />
              <Text
                variant="callout"
                tone="secondary"
                accessibilityLiveRegion="polite"
              >
                {t("step", { current: step + 1, total: STEPS.length })}
              </Text>
            </View>
          </View>
          <KeyboardAwareScrollView
            key={current}
            bottomOffset={ACTION_BAR_SPACE}
            contentContainerStyle={[
              styles.content,
              {
                paddingBottom: ACTION_BAR_SPACE + insets.bottom,
                paddingLeft: insets.left + space.gutter,
                paddingRight: insets.right + space.gutter,
              },
            ]}
            keyboardShouldPersistTaps="handled"
            keyboardDismissMode="interactive"
          >
            <View style={styles.form}>
              <Text variant="headline" accessibilityRole="header">
                {t(`steps.${current}`)}
              </Text>
              {current === "category" ? (
                <Text variant="lead">{t("newLede")}</Text>
              ) : null}
              {selection ? (
                options.isPending ? (
                  <Skeleton height={52} rounded={radius.field} />
                ) : options.isError && !options.data ? (
                  <ErrorStateView
                    offline={isNetworkError(options.error)}
                    onRetry={() => void options.refetch()}
                  />
                ) : (
                  <NativePicker
                    label={t(current)}
                    placeholder={tc("choose")}
                    value={current === "category" ? category : municipality}
                    options={(options.data ?? []).map((item) => ({
                      value: item.id,
                      label: item.name,
                    }))}
                    onChange={
                      current === "category" ? setCategory : setMunicipality
                    }
                    testID={`consultation-${current}`}
                  />
                )
              ) : null}
              {current === "municipality" ? (
                <View style={styles.location}>
                  <Text variant="callout" tone="secondary">
                    {picked
                      ? t("locationSet", {
                          place: picked.municipalityName ?? t("pinned"),
                        })
                      : t("locationOptional")}
                  </Text>
                  <PillButton
                    icon={MapPin}
                    label={picked ? t("changeLocation") : t("addLocation")}
                    kind="tonal"
                    fill={false}
                    onPress={() =>
                      router.push({
                        pathname: "/pick-location",
                        params: picked
                          ? { lng: String(picked.lng), lat: String(picked.lat) }
                          : {},
                      })
                    }
                  />
                </View>
              ) : null}
              {current === "title" ? (
                <Field
                  label={t("titleLabel")}
                  helper={t("errors.title")}
                  value={title}
                  onChangeText={setTitle}
                  autoFocus
                  maxLength={120}
                  returnKeyType="next"
                  onSubmitEditing={next}
                  testID="consultation-title"
                />
              ) : null}
              {current === "body" ? (
                <Field
                  label={t("bodyLabel")}
                  helper={t("bodyHelper", { count: body.trim().length })}
                  value={body}
                  onChangeText={setBody}
                  autoFocus
                  multiline
                  maxLength={2000}
                  testID="consultation-body"
                />
              ) : null}
              {last ? (
                <>
                  <PhotoStrip
                    photos={photos}
                    max={MAX_PHOTOS}
                    onAdd={(source) => void addPhoto(source)}
                    onRemove={(photo) =>
                      setPhotos((current) =>
                        current.filter(
                          (item) => item.requestId !== photo.requestId,
                        ),
                      )
                    }
                    disabled={open.isPending}
                  />
                  <Text variant="callout" tone="secondary">
                    {t("publicNote")}
                  </Text>
                </>
              ) : null}
              {serverError ? (
                <Text tone="danger" accessibilityLiveRegion="assertive">
                  {serverError}
                </Text>
              ) : null}
            </View>
          </KeyboardAwareScrollView>
          <ActionBar>
            <PillButton
              icon={last ? Send : ArrowRight}
              label={
                last
                  ? serverError
                    ? tc("retry")
                    : t("submit")
                  : tc("continue")
              }
              disabled={!ready}
              loading={open.isPending}
              onPress={next}
              testID={last ? "consultation-submit" : "consultation-next"}
            />
          </ActionBar>
        </>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  top: { gap: space.sm },
  progress: { height: space.xs, borderRadius: radius.pill, overflow: "hidden" },
  nav: { flexDirection: "row", alignItems: "center", gap: space.md },
  content: { paddingTop: space.xxl },
  form: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    gap: space.lg,
  },
  sent: { flex: 1, justifyContent: "center" },
  location: { alignItems: "flex-start", gap: space.sm },
});
