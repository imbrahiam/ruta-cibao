import { ORPCError } from "@orpc/client";
import type { OpenConsultationInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import { useCallback, useEffect, useRef, useState } from "react";
import { BackHandler, ScrollView, StyleSheet, View } from "react-native";
import Animated, { FadeOut, LinearTransition } from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { uploadConsultationPhoto } from "@/features/consultations/photos";
import { useDiscardGuard } from "@/features/contributions/form-screen";
import {
  type PickedLocation,
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { NotificationsPrompt } from "@/features/notifications/permission-card";
import { useFormDraft } from "@/features/offline/drafts";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { PhotoStrip } from "@/features/places/photo-strip";
import {
  type LocalPhoto,
  pickPhoto,
  recoverPendingPhoto,
} from "@/features/places/photos";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { Field, type TextInputHandle } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { OptionRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { Rise } from "@/ui/rise";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { SuccessMark } from "@/ui/success-mark";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { radius, raised, space, timing, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const MAX_PHOTOS = 4;
const STEPS = ["category", "municipality", "body"] as const;
/** The contract's minimums (`openConsultationInput`). */
const TITLE_MIN = 8;
const BODY_MIN = 40;
/** Long enough to see the tile take the outline before the next step slides in. */
const ADVANCE_AFTER = 180;

type Draft = {
  requestId: string;
  step: number;
  category: string | null;
  /** Only an explicit choice; the profile's town is the default. */
  municipality: string | null;
  title: string;
  body: string;
  photos: LocalPhoto[];
  location: PickedLocation | null;
};

function blankDraft(): Draft {
  return {
    requestId: requestId(),
    step: 0,
    category: null,
    municipality: null,
    title: "",
    body: "",
    photos: [],
    location: null,
  };
}

/**
 * Opening a case in three steps: what it is about (a grid of category tiles
 * that moves on by itself), where (the person's own town already chosen, a
 * point on the map optional), and the case in their words with photos. What
 * is typed is kept on the phone until it is sent, so closing the app or a
 * switch of appearance never loses it. It ends on a sent screen with the
 * offer to be told when the ayuntamiento answers.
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
  const categories = useQuery(orpc.consultations.categories.queryOptions());
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());

  const [blank] = useState(blankDraft);
  const draft = useFormDraft<Draft>("consultation", blank);
  const { value, set } = draft;
  const [kept, setKept] = useState(false);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [queued, setQueued] = useState(false);

  const step = Math.min(Math.max(value.step, 0), STEPS.length - 1);
  const current = STEPS[step] ?? "category";
  const last = step === STEPS.length - 1;
  const goTo = (next: number) => set((prev) => ({ ...prev, step: next }));

  // The person's own town is the likely address of the case.
  const options = municipalities.data ?? [];
  const preset =
    me?.municipalityId && options.some((o) => o.id === me.municipalityId)
      ? me.municipalityId
      : options.length === 1
        ? (options[0]?.id ?? null)
        : null;
  const municipality = value.municipality ?? preset;

  // The map picker answers through a shared store: start it from the draft,
  // then keep what it returns.
  const picked = usePickedLocation();
  const opened = useRef(false);
  // biome-ignore lint/correctness/useExhaustiveDependencies: once, with the restored draft.
  useEffect(() => {
    setPickedLocation(value.location);
  }, []);
  useEffect(() => {
    if (!opened.current) {
      opened.current = true;
      return;
    }
    if (!picked) return;
    set((prev) => ({
      ...prev,
      location: picked,
      municipality: picked.municipalityId ?? prev.municipality,
    }));
  }, [picked, set]);

  // A photo taken just before Android closed the app comes back here.
  useEffect(() => {
    void recoverPendingPhoto().then((photo) => {
      if (photo)
        set((prev) => ({
          ...prev,
          photos: [...prev.photos, photo].slice(0, MAX_PHOTOS),
        }));
    });
  }, [set]);

  const open = useMutation({
    mutationFn: async (input: OpenConsultationInput) => {
      const result = await api.consultations.open(input);
      // The case exists; a photo that fails must not undo it.
      let failed = 0;
      for (const photo of value.photos) {
        try {
          await uploadConsultationPhoto(result.id, photo);
        } catch {
          failed += 1;
        }
      }
      return { result, failed };
    },
    onSuccess: ({ result, failed }) => {
      draft.clear();
      queryClient.invalidateQueries({
        queryKey: orpc.consultations.browse.key(),
      });
      if (failed > 0) {
        toast.show({
          title: tp("photos.failed", { count: failed }),
          tone: "error",
        });
      }
      setSent(result.slug);
    },
    onError: async (error, input) => {
      if (isNetworkError(error) && me?.kind === "member" && me.userId) {
        try {
          await enqueueOutbox({
            userId: me.userId,
            procedure: "consultations.open",
            input,
            photos: value.photos.map(({ uri, requestId: photoId }) => ({
              uri,
              requestId: photoId,
            })),
          });
          draft.clear();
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
        goTo(1);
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
        set((prev) => ({
          ...prev,
          photos: [...prev.photos, result.photo].slice(0, MAX_PHOTOS),
        }));
      }
    } catch {
      toast.show({ title: tp("photos.readError"), tone: "error" });
    }
  };

  const titleLength = value.title.trim().length;
  const bodyLength = value.body.trim().length;
  const valid = {
    category: !!value.category,
    municipality: !!municipality,
    body: titleLength >= TITLE_MIN && bodyLength >= BODY_MIN,
  };
  const done = sent !== null || queued;
  const dirty =
    !!value.category ||
    !!value.municipality ||
    titleLength > 0 ||
    bodyLength > 0 ||
    value.photos.length > 0 ||
    value.location !== null;
  useDiscardGuard(dirty && !done && !open.isPending, () => {
    draft.discard();
    setPickedLocation(null);
  });

  const goBack = useCallback(() => {
    if (open.isPending) return true;
    if (done || step === 0) return false;
    setServerError(null);
    set((prev) => ({ ...prev, step: Math.max(prev.step - 1, 0) }));
    return true;
  }, [open.isPending, done, step, set]);

  useFocusEffect(
    useCallback(() => {
      const subscription = BackHandler.addEventListener(
        "hardwareBackPress",
        goBack,
      );
      return () => subscription.remove();
    }, [goBack]),
  );

  // A tile picked on the first step moves on by itself.
  const advance = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(advance.current), []);
  const chooseCategory = (id: string) => {
    set((prev) => ({ ...prev, category: id }));
    clearTimeout(advance.current);
    advance.current = setTimeout(
      () => set((prev) => (prev.step === 0 ? { ...prev, step: 1 } : prev)),
      ADVANCE_AFTER,
    );
  };

  const next = () => {
    if (open.isPending || !valid[current]) return;
    setServerError(null);
    if (!last) {
      goTo(step + 1);
      return;
    }
    if (!value.category || !municipality) return;
    open.mutate({
      requestId: value.requestId,
      categoryId: value.category,
      municipalityId: municipality,
      title: value.title.trim(),
      body: value.body.trim(),
      location: value.location
        ? { lng: value.location.lng, lat: value.location.lat }
        : undefined,
    });
  };

  const bodyInput = useRef<TextInputHandle>(null);
  const choices = current === "category" ? categories : municipalities;
  const choosing = current === "category" || current === "municipality";
  const ready =
    valid[current] && (!choosing || choices.isSuccess || !!choices.data);

  if (sent !== null || queued) {
    return (
      <View style={[styles.screen, { backgroundColor: colors.page }]}>
        <Stack.Screen options={{ gestureEnabled: true }} />
        <ScrollView
          contentContainerStyle={[
            styles.sent,
            {
              paddingTop: insets.top + space.xxl,
              paddingBottom:
                ACTION_BAR_SPACE + (sent ? 52 + space.sm : 0) + insets.bottom,
            },
          ]}
        >
          {sent ? (
            <SuccessMark />
          ) : (
            <Rise>
              <View
                style={[styles.disc, { backgroundColor: colors.warningSoft }]}
              >
                <Icon
                  name="cloudOff"
                  size={36}
                  color="warningInk"
                  weight="semibold"
                />
              </View>
            </Rise>
          )}
          <Rise order={1} style={styles.sentCopy}>
            <Text
              variant="headline"
              accessibilityRole="header"
              accessibilityLiveRegion="polite"
            >
              {sent ? t("opened") : to("queuedToast")}
            </Text>
            <Text variant="lead">
              {sent ? t("openedBody") : to("queuedToastBody")}
            </Text>
          </Rise>
          <NotificationsPrompt />
        </ScrollView>
        <ActionBar
          secondary={
            sent ? (
              <PillButton
                label={tc("done")}
                kind="quiet"
                onPress={() => router.back()}
              />
            ) : undefined
          }
        >
          {sent ? (
            <PillButton
              icon="arrowRight"
              label={t("viewMine")}
              // Replaces the sheet in one step: the case is pushed on the
              // stack as the sheet slides away, never beneath a live sheet.
              onPress={() => router.replace(`/consultation/${sent}`)}
            />
          ) : (
            <PillButton
              icon="checkCircle"
              label={tc("done")}
              onPress={() => router.back()}
            />
          )}
        </ActionBar>
      </View>
    );
  }

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ gestureEnabled: !open.isPending }} />
      <FormStep
        title={t(`steps.${current}`)}
        lead={current === "category" ? t("newLede") : undefined}
        exit={step === 0 ? "close" : "back"}
        onExit={() => {
          if (!goBack()) router.back();
        }}
        step={step + 1}
        total={STEPS.length}
        busy={open.isPending}
        actions={
          <ActionBar>
            <PillButton
              icon={last ? "send" : "arrowRight"}
              label={
                last
                  ? serverError
                    ? tc("retry")
                    : t("submit")
                  : tc("continue")
              }
              disabled={!ready}
              haptic={last ? "light" : "none"}
              onPress={next}
              testID={last ? "consultation-submit" : "consultation-next"}
            />
          </ActionBar>
        }
      >
        {draft.restored && !kept ? (
          <DraftCard
            onKeep={() => setKept(true)}
            onRestart={() => {
              setKept(true);
              draft.discard();
              setPickedLocation(null);
              setServerError(null);
            }}
          />
        ) : null}
        {choosing && choices.isPending ? (
          <ChoiceSkeleton grid={current === "category"} />
        ) : choosing && choices.isError && !choices.data ? (
          <ErrorStateView
            error={choices.error}
            onRetry={() => void choices.refetch()}
          />
        ) : null}
        {current === "category" && categories.data ? (
          categories.data.length ? (
            <View style={styles.grid} accessibilityRole="radiogroup">
              {categories.data.map((category) => (
                <CategoryTile
                  key={category.id}
                  name={category.name}
                  icon={category.icon}
                  color={category.color}
                  selected={value.category === category.id}
                  onPress={() => chooseCategory(category.id)}
                  testID={`consultation-category-${category.id}`}
                />
              ))}
            </View>
          ) : (
            <StateView icon="layoutGrid" title={t("noCategories")} />
          )
        ) : null}
        {current === "municipality" && municipalities.data ? (
          <>
            <View style={styles.options} accessibilityRole="radiogroup">
              {municipalities.data.map((option) => (
                <OptionRow
                  key={option.id}
                  icon="pin"
                  label={option.name}
                  selected={municipality === option.id}
                  onPress={() =>
                    set((prev) => ({ ...prev, municipality: option.id }))
                  }
                  testID={`consultation-municipality-${option.id}`}
                />
              ))}
            </View>
            <View style={styles.location}>
              <Text variant="callout" tone="secondary">
                {value.location
                  ? t("locationSet", {
                      place: value.location.municipalityName ?? t("pinned"),
                    })
                  : t("locationOptional")}
              </Text>
              <PillButton
                icon="pin"
                label={value.location ? t("changeLocation") : t("markOnMap")}
                kind="tonal"
                compact
                fill={false}
                onPress={() =>
                  router.push({
                    pathname: "/pick-location",
                    params: value.location
                      ? {
                          lng: String(value.location.lng),
                          lat: String(value.location.lat),
                        }
                      : {},
                  })
                }
              />
            </View>
          </>
        ) : null}
        {current === "body" ? (
          <>
            <Field
              label={t("titleLabel")}
              helper={
                titleLength < TITLE_MIN ? t("errors.title") : t("titleHelper")
              }
              value={value.title}
              onChangeText={(title) => set((prev) => ({ ...prev, title }))}
              autoFocus={!value.title}
              maxLength={120}
              returnKeyType="next"
              submitBehavior="submit"
              onSubmitEditing={() => bodyInput.current?.focus()}
              testID="consultation-title"
            />
            <Field
              ref={bodyInput}
              label={t("bodyLabel")}
              helper={
                bodyLength < BODY_MIN
                  ? t("lettersLeft", { count: BODY_MIN - bodyLength })
                  : undefined
              }
              value={value.body}
              onChangeText={(body) => set((prev) => ({ ...prev, body }))}
              multiline
              maxLength={2000}
              testID="consultation-body"
            />
            <Text variant="callout" tone="secondary">
              {t("dictateHint")}
            </Text>
            <PhotoStrip
              photos={value.photos}
              max={MAX_PHOTOS}
              onAdd={(source) => void addPhoto(source)}
              onRemove={(photo) =>
                set((prev) => ({
                  ...prev,
                  photos: prev.photos.filter(
                    (item) => item.requestId !== photo.requestId,
                  ),
                }))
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
      </FormStep>
    </View>
  );
}

/**
 * One category to pick: its glyph in its own colour above its name, on a
 * card. The pick is outlined in pine ink with a check, so it reads without
 * colour too.
 */
function CategoryTile({
  name,
  icon,
  color,
  selected,
  onPress,
  testID,
}: {
  name: string;
  icon: string;
  color: string;
  selected: boolean;
  onPress: () => void;
  testID: string;
}) {
  const { colors, scheme } = useTheme();
  return (
    <PressableScale
      onPress={onPress}
      haptic="selection"
      accessibilityRole="radio"
      accessibilityLabel={name}
      accessibilityState={{ selected }}
      testID={testID}
      containerStyle={styles.cell}
      style={[
        styles.tile,
        raised(scheme),
        {
          backgroundColor: colors.card,
          borderColor: selected ? colors.accentInk : "transparent",
        },
      ]}
    >
      <CategoryBadge icon={icon} color={color} size={44} />
      <Text variant="bodyStrong" numberOfLines={2}>
        {name}
      </Text>
      {selected ? (
        <View style={[styles.check, { backgroundColor: colors.accentInk }]}>
          <Icon
            name="check"
            size={14}
            color={colors.background}
            weight="semibold"
          />
        </View>
      ) : null}
    </PressableScale>
  );
}

/** The step's choices while they load: tiles for the grid, rows for the list. */
function ChoiceSkeleton({ grid }: { grid: boolean }) {
  if (!grid) {
    return (
      <View style={styles.options}>
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} height={64} rounded={radius.option} />
        ))}
      </View>
    );
  }
  return (
    <View style={styles.grid}>
      {[0, 1, 2, 3, 4, 5].map((key) => (
        <View key={key} style={styles.cell}>
          <Skeleton height={TILE_HEIGHT} rounded={radius.option} />
        </View>
      ))}
    </View>
  );
}

/**
 * "Seguir donde lo dejaste": the form holds what was typed last time.
 * The same card as the contribution forms' (`form-screen.tsx`).
 */
function DraftCard({
  onKeep,
  onRestart,
}: {
  onKeep: () => void;
  onRestart: () => void;
}) {
  const t = useTranslations("contribute.draft");
  const { colors } = useTheme();
  return (
    <Animated.View
      exiting={FadeOut.duration(timing.fast)}
      layout={LinearTransition.duration(timing.base)}
    >
      <Card style={styles.draft}>
        <View style={styles.draftLead}>
          <View
            style={[styles.draftTile, { backgroundColor: colors.brandSoft }]}
          >
            <Icon name="rotate" size={22} color="accentInk" weight="semibold" />
          </View>
          <View style={styles.draftCopy}>
            <Text variant="heading" accessibilityRole="header">
              {t("title")}
            </Text>
            <Text tone="secondary">{t("body")}</Text>
          </View>
        </View>
        <View style={styles.draftActions}>
          <PillButton
            label={t("keep")}
            kind="tonal"
            compact
            fill={false}
            onPress={onKeep}
          />
          <PillButton
            label={t("restart")}
            kind="quiet"
            compact
            fill={false}
            onPress={onRestart}
          />
        </View>
      </Card>
    </Animated.View>
  );
}

const TILE_HEIGHT = 112;
const MARK = 88;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: space.sm,
    marginHorizontal: -space.xs,
  },
  cell: { width: "50%", paddingHorizontal: space.xs },
  tile: {
    minHeight: TILE_HEIGHT,
    alignSelf: "stretch",
    justifyContent: "space-between",
    gap: 12,
    padding: 14,
    borderRadius: radius.option,
    borderCurve: "continuous",
    borderWidth: 2,
  },
  check: {
    position: "absolute",
    top: 10,
    right: 10,
    width: 22,
    height: 22,
    borderRadius: 11,
    alignItems: "center",
    justifyContent: "center",
  },
  options: { gap: space.sm },
  location: { alignItems: "flex-start", gap: space.sm, paddingTop: space.sm },
  sent: { gap: space.lg, paddingHorizontal: space.gutter },
  sentCopy: { gap: space.sm + 4, alignItems: "flex-start" },
  disc: {
    width: MARK,
    height: MARK,
    borderRadius: MARK / 2,
    alignItems: "center",
    justifyContent: "center",
  },
  draft: { gap: space.md },
  draftLead: { flexDirection: "row", alignItems: "flex-start", gap: space.md },
  draftTile: {
    width: 44,
    height: 44,
    borderRadius: radius.field,
    borderCurve: "continuous",
    alignItems: "center",
    justifyContent: "center",
  },
  draftCopy: { flex: 1, gap: space.xs },
  draftActions: { flexDirection: "row", flexWrap: "wrap", gap: space.sm },
});
