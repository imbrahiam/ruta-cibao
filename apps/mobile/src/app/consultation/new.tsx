import { ORPCError } from "@orpc/client";
import type { OpenConsultationInput } from "@ruta/contracts";
import { appTargetHref } from "@ruta/shared/app-target";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useFocusEffect } from "expo-router";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useRef,
  useState,
} from "react";
import {
  BackHandler,
  Keyboard,
  StyleSheet,
  useWindowDimensions,
  View,
} from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { uploadConsultationPhoto } from "@/features/consultations/photos";
import {
  RestoredNotice,
  useDiscardGuard,
  useRestoredNotice,
} from "@/features/contributions/form-screen";
import { SentView } from "@/features/contributions/sent-view";
import {
  type PickedLocation,
  setPickedLocation,
  usePickedLocation,
} from "@/features/map/picked-location";
import { useFormDraft } from "@/features/offline/drafts";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { transportProblem } from "@/features/offline/transport";
import { PhotoStrip } from "@/features/places/photo-strip";
import {
  type LocalPhoto,
  pickPhoto,
  recoverPendingPhoto,
} from "@/features/places/photos";
import { api, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ActionBar, PillButton } from "@/ui/button";
import { CategoryBadge } from "@/ui/category-badge";
import { Field, type TextInputHandle } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { categoryIcon, Icon } from "@/ui/icon";
import { OptionRow } from "@/ui/list";
import { PressableScale } from "@/ui/pressable";
import { ErrorStateView, Skeleton, StateView } from "@/ui/states";
import { Text } from "@/ui/text";
import {
  radius,
  raised,
  space,
  type,
  useLargeText,
  useTheme,
} from "@/ui/theme";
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
  const toast = useToast();
  const queryClient = useQueryClient();
  const tm = useTranslations("contribute.missing");
  // Kept for the app's life: a first case can be started without a server.
  const categories = useQuery({
    ...orpc.consultations.categories.queryOptions(),
    gcTime: Number.POSITIVE_INFINITY,
  });
  const municipalities = useQuery({
    ...orpc.municipalities.list.queryOptions(),
    gcTime: Number.POSITIVE_INFINITY,
  });
  const largeText = useLargeText();

  const [blank] = useState(blankDraft);
  // The request id is not typed work: a cleared form keeps no draft.
  const draft = useFormDraft<Draft>("consultation", blank, {
    ignore: ["requestId"],
  });
  const { value, set } = draft;
  const notice = useRestoredNotice(draft.restored, value);
  const [serverError, setServerError] = useState<string | null>(null);
  const [sent, setSent] = useState<string | null>(null);
  const [queued, setQueued] = useState<false | "offline" | "serverDown">(false);
  // The height the category grid may fill, between the lede and the bar.
  const [gridRoom, setGridRoom] = useState(0);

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
    onSuccess: ({ result, failed }, input) => {
      draft.clear();
      Keyboard.dismiss();
      // "Ver mis aportes" must show the case at once, before the list refetches.
      const chosen = categories.data?.find(
        (item) => item.id === input.categoryId,
      );
      queryClient.setQueryData(orpc.places.contributions.queryKey(), (rows) =>
        rows
          ? [
              {
                id: result.id,
                name: input.title,
                status: result.status,
                kind: "consultation" as const,
                note: null,
                categoryIcon: chosen?.icon ?? "",
                categoryColor: chosen?.color ?? "",
                publication: result.publicationStatus,
                href: appTargetHref({ kind: "consultation", ref: result.slug }),
                createdAt: new Date(),
              },
              ...rows.filter((row) => row.id !== result.id),
            ]
          : rows,
      );
      for (const key of [
        orpc.consultations.browse.key(),
        orpc.places.contributions.key(),
        orpc.reputation.get.key(),
      ]) {
        queryClient.invalidateQueries({ queryKey: key });
      }
      if (failed > 0) {
        toast.show({
          title: tp("photos.failed", { count: failed }),
          tone: "error",
        });
      }
      setSent(result.slug);
    },
    onError: async (error, input) => {
      const transport = await transportProblem(error);
      if (transport && me?.kind === "member" && me.userId) {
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
          Keyboard.dismiss();
          setQueued(transport);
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
      setServerError(transport ? tc(transport) : tc("errorTitle"));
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
  const done = sent !== null || queued !== false;
  const dirty =
    !!value.category ||
    !!value.municipality ||
    titleLength > 0 ||
    bodyLength > 0 ||
    value.photos.length > 0 ||
    value.location !== null;
  const guard = useDiscardGuard(dirty && !done && !open.isPending, () => {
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
  // No saved copy and no answer: offline the query waits (paused), with the
  // server down it fails. Either way the step cannot offer anything yet.
  const unreachable =
    choosing &&
    !choices.data &&
    ((choices.isPending && choices.fetchStatus === "paused") ||
      (choices.isError && isNetworkError(choices.error)));
  // Said from the first render while the step's pill is grey, once there is
  // something to choose from.
  const missing =
    current === "body"
      ? [
          titleLength < TITLE_MIN && tm("title"),
          bodyLength < BODY_MIN && tm("description"),
        ].filter((field): field is string => typeof field === "string")
      : !valid[current] && choices.data
        ? [tm(current)]
        : undefined;

  if (sent !== null || queued) {
    const chosen = categories.data?.find((item) => item.id === value.category);
    return (
      <>
        <Stack.Screen options={{ gestureEnabled: true }} />
        <SentView
          title={sent ? t("opened") : to("queuedToast")}
          message={sent ? t("openedBody") : to("queuedToastBody")}
          queued={sent ? false : queued}
          summary={{
            kind: "consultation",
            title: value.title.trim(),
            municipality: options.find((item) => item.id === municipality)
              ?.name,
            icon: chosen ? categoryIcon(chosen.icon) : undefined,
            color: chosen?.color,
            photoUri: value.photos[0]?.uri ?? null,
          }}
          action={
            sent
              ? {
                  icon: "arrowRight",
                  label: t("viewMine"),
                  // Replaces the sheet in one step: the case is pushed on the
                  // stack as the sheet slides away, never beneath a live sheet.
                  onPress: () => router.replace(`/consultation/${sent}`),
                }
              : null
          }
        />
      </>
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
        missing={missing}
        onPullToDismiss={guard.ask}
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
        {notice ? (
          <RestoredNotice
            onRestart={() => {
              draft.discard();
              setPickedLocation(null);
              setServerError(null);
            }}
          />
        ) : null}
        {unreachable || (choosing && choices.isError && !choices.data) ? (
          <ErrorStateView
            layout="inline"
            error={choices.error ?? undefined}
            offline={unreachable && !choices.error}
            title={current === "category" ? t("needConnection") : undefined}
            onRetry={() => void choices.refetch()}
          />
        ) : choosing && choices.isPending ? (
          <ChoiceSkeleton grid={current === "category" && !largeText} />
        ) : null}
        {current === "category" && categories.data ? (
          categories.data.length ? (
            <CategoryGrid
              count={categories.data.length}
              asRows={largeText}
              room={gridRoom}
              onRoom={setGridRoom}
            >
              {(height) =>
                categories.data.map((category) => (
                  <CategoryTile
                    key={category.id}
                    row={largeText}
                    height={height}
                    name={category.name}
                    icon={category.icon}
                    color={category.color}
                    selected={value.category === category.id}
                    onPress={() => chooseCategory(category.id)}
                    testID={`consultation-category-${category.id}`}
                  />
                ))
              }
            </CategoryGrid>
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
                  icon="building"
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
 * The first step's tiles, two across. They share the free height between the
 * lede and the bar, each at most 180 high and never shorter than a glyph and
 * two lines of name. The tiles hang in an absolute layer, so the room shrinks
 * again when the bar grows. With large text the categories are full-width
 * rows in the flow instead.
 */
function CategoryGrid({
  count,
  asRows,
  room,
  onRoom,
  children,
}: {
  count: number;
  asRows: boolean;
  room: number;
  onRoom: (height: number) => void;
  children: (height: number | undefined) => ReactNode;
}) {
  const { fontScale } = useWindowDimensions();
  if (asRows) {
    return (
      <View style={styles.grid} accessibilityRole="radiogroup">
        {children(undefined)}
      </View>
    );
  }
  const rows = Math.ceil(count / 2);
  const gaps = (rows - 1) * space.sm;
  const floor = Math.max(
    TILE_HEIGHT,
    2 * (TILE_PAD + 1) +
      GRID_GLYPH +
      TILE_GAP +
      2 * Math.ceil(type.heading.lineHeight * fontScale),
  );
  const height = Math.max(
    floor,
    Math.min(TILE_MAX, Math.floor((room - gaps) / rows)),
  );
  return (
    <View
      style={[styles.room, { minHeight: rows * floor + gaps }]}
      onLayout={(event) => onRoom(event.nativeEvent.layout.height)}
    >
      <View style={[styles.grid, styles.layer]} accessibilityRole="radiogroup">
        {children(height)}
      </View>
    </View>
  );
}

/**
 * One category to pick: a 56 pt glyph tile in its own colour centred over its
 * name, on a card; with large text, one full-width row with the glyph beside
 * the name. The pick is outlined in pine ink with a check, so it reads without
 * colour too; in light the others keep a 1 pt line.
 */
function CategoryTile({
  name,
  icon,
  color,
  selected,
  row,
  height,
  onPress,
  testID,
}: {
  name: string;
  icon: string;
  color: string;
  selected: boolean;
  row: boolean;
  /** The grid's shared tile height; rows size to their content. */
  height?: number;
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
      containerStyle={row ? styles.wide : styles.cell}
      style={[
        styles.tile,
        row ? styles.row : { minHeight: height },
        raised(scheme),
        {
          backgroundColor: colors.card,
          borderColor: selected
            ? colors.accentInk
            : scheme === "light"
              ? colors.line
              : "transparent",
        },
        // The ring grows inward by 1 pt; the content stays where it was.
        selected ? styles.ring : styles.edge,
      ]}
    >
      <CategoryBadge icon={icon} color={color} size={row ? 44 : GRID_GLYPH} />
      <Text
        variant={row ? "bodyStrong" : "heading"}
        align={row ? undefined : "center"}
        numberOfLines={2}
        style={row ? styles.rowName : undefined}
      >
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

const TILE_HEIGHT = 112;
const TILE_MAX = 180;
const TILE_PAD = 14;
const TILE_GAP = 12;
const GRID_GLYPH = 56;

const styles = StyleSheet.create({
  screen: { flex: 1 },
  grid: {
    flexDirection: "row",
    flexWrap: "wrap",
    rowGap: space.sm,
    marginHorizontal: -space.xs,
  },
  /** Grows into the free height; the tiles hang in `layer` so it can shrink back. */
  room: { flexGrow: 1 },
  layer: { position: "absolute", top: 0, left: 0, right: 0 },
  cell: { width: "50%", paddingHorizontal: space.xs },
  wide: { width: "100%", paddingHorizontal: space.xs },
  tile: {
    minHeight: TILE_HEIGHT,
    alignSelf: "stretch",
    alignItems: "center",
    justifyContent: "center",
    gap: TILE_GAP,
    borderRadius: radius.option,
    borderCurve: "continuous",
  },
  edge: { borderWidth: 1, padding: TILE_PAD + 1 },
  ring: { borderWidth: 2, padding: TILE_PAD },
  row: {
    minHeight: 0,
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "flex-start",
  },
  /** Clear of the check in the top corner. */
  rowName: { flex: 1, paddingRight: 28 },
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
});
