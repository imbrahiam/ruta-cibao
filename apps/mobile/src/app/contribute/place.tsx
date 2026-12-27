import { MAX_SUGGESTION_PHOTOS, submitPlaceInput } from "@ruta/contracts";
import { formatPhoneInput } from "@ruta/shared/phone";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet } from "react-native";
import Animated, {
  FadeIn,
  LinearTransition,
  useReducedMotion,
} from "react-native-reanimated";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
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
import {
  type PickedLocation,
  setPickedLocation,
} from "@/features/map/picked-location";
import { useFormDraft } from "@/features/offline/drafts";
import { enqueueOutbox } from "@/features/offline/outbox";
import { transportProblem } from "@/features/offline/transport";
import { PhotoStrip } from "@/features/places/photo-strip";
import {
  type LocalPhoto,
  pickPhoto,
  recoverPendingPhoto,
  uploadSuggestionPhoto,
} from "@/features/places/photos";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { queryState } from "@/lib/query";
import { ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { GroupHeader } from "@/ui/list";
import { NativePicker } from "@/ui/native-picker";
import { ErrorStateView, Notice, Skeleton, StateView } from "@/ui/states";
import { radius, space, timing } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** A suggestion carries one to three photos; the server checks the same. */
const MAX_PHOTOS = MAX_SUGGESTION_PHOTOS;
/** A field's box, as `Field` draws it; the skeleton keeps its room. */
const BOX = 52;
const queuedInput = submitPlaceInput.omit({ photoStorageKeys: true });

type PlaceDraft = {
  /** Kept with the draft: its photos are reserved under this suggestion. */
  requestId: string;
  category: string | null;
  name: string;
  description: string;
  address: string;
  phone: string;
  whatsapp: string;
  hours: string;
  photos: LocalPhoto[];
  location: PickedLocation | null;
};

const BLANK: Omit<PlaceDraft, "requestId"> = {
  category: null,
  name: "",
  description: "",
  address: "",
  phone: "",
  whatsapp: "",
  hours: "",
  photos: [],
  location: null,
};

/**
 * Suggest a place or a business. It is published after municipal review.
 * A photo comes first and is required: a place on the map is shown by it.
 */
export default function SubmitPlaceScreen() {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
  const { me } = useMe();
  const toast = useToast();
  const reduced = useReducedMotion();
  const queryClient = useQueryClient();
  const categories = useQuery(orpc.places.categories.queryOptions());
  const mine = useQuery(orpc.places.contributions.queryOptions());
  // Opened from a search that found nothing: the name typed there.
  const { name: searched } = useLocalSearchParams<{ name?: string }>();
  const [blank] = useState<PlaceDraft>(() => ({
    ...BLANK,
    requestId: requestId(),
    name: searched?.trim() ?? "",
  }));
  // The request id is not typed work: a cleared form keeps no draft. A draft
  // reopened keeps it, so its photos reuse their reservations.
  const draft = useFormDraft<PlaceDraft>("place", blank, {
    version: 2,
    ignore: ["requestId"],
  });
  const { set } = draft;
  const id = draft.value.requestId;
  const picked = useFormLocation(draft.value.location);
  const {
    category,
    name,
    description,
    address,
    phone,
    whatsapp,
    hours,
    photos,
  } = draft.value;
  const edit =
    <K extends keyof PlaceDraft>(key: K) =>
    (next: PlaceDraft[K]) =>
      set((value) => ({ ...value, [key]: next }));
  const setPhotos = (next: (current: LocalPhoto[]) => LocalPhoto[]) =>
    set((value) => ({ ...value, photos: next(value.photos) }));

  // The picker answers through its own store; the draft keeps a copy.
  useEffect(() => {
    set((value) =>
      value.location === picked ? value : { ...value, location: picked },
    );
  }, [picked, set]);

  // A photo taken just before Android closed the app comes back here.
  useEffect(() => {
    void recoverPendingPhoto().then((photo) => {
      if (photo)
        set((value) => ({
          ...value,
          photos: [...value.photos, photo].slice(0, MAX_PHOTOS),
        }));
    });
  }, [set]);

  const [problem, setProblem] = useState<
    | "offline"
    | "serverDown"
    | "error"
    | "duplicate"
    | "outsideProvince"
    | "category"
    | null
  >(null);
  const [limited, setLimited] = useState(false);
  const [sent, setSent] = useState<"sent" | "offline" | "serverDown" | null>(
    null,
  );
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [photoProblem, setPhotoProblem] = useState(false);

  // Offline with nothing kept the list waits for the network: say so under the picker.
  const categoriesState = queryState(categories);
  const chosen = categories.data?.find((item) => item.id === category);
  const kind = chosen?.kind;
  // The list of what is already with the team decides which screen opens:
  // until it answers, the form shows its shape instead of swapping in later.
  const checking = queryState(mine) === "loading";
  const hasPending = (mine.data ?? []).some(
    (item) => item.kind === "place" && item.status === "pending",
  );

  const finish = () => {
    queryClient.invalidateQueries({
      queryKey: orpc.places.contributions.key(),
    });
    queryClient.invalidateQueries({ queryKey: orpc.reputation.get.key() });
    draft.clear();
    Keyboard.dismiss();
    setSent("sent");
  };

  /** Keeps the suggestion and its photos on the phone until it goes out. */
  const queue = async (input: object, reason: "offline" | "serverDown") => {
    if (!me?.userId || me.kind !== "member") return false;
    try {
      await enqueueOutbox({
        userId: me.userId,
        procedure: "places.submit",
        input: queuedInput.parse(input),
        photos: photos.map(({ uri, requestId: photoId }) => ({
          uri,
          requestId: photoId,
        })),
      });
      draft.clear();
      Keyboard.dismiss();
      setSent(reason);
      return true;
    } catch {
      // expected: a failed local save keeps the form intact.
      return false;
    }
  };

  const submit = useMutation(
    orpc.places.submit.mutationOptions({
      // Offline the default would park the send until the signal returns,
      // with the form stuck sending: it must fail now and go to the outbox.
      networkMode: "always",
      onSuccess: finish,
      // The queued copy drops the storage keys; its photos go up again at
      // send time under the same request ids.
      onError: async (error, input) => {
        const transport = await transportProblem(error);
        if (transport && (await queue(input, transport))) return;
        const reason = errorReason(error);
        if (reason === "pending_limit") {
          setLimited(true);
          return;
        }
        if (reason === "photo_required" || reason === "invalid_photo") {
          setPhotoProblem(true);
          return;
        }
        if (reason === "duplicate") return setProblem("duplicate");
        if (reason === "outside_province") return setProblem("outsideProvince");
        if (reason === "invalid_category") return setProblem("category");
        setProblem(transport ?? "error");
      },
    }),
  );

  const addPhoto = async (source: "camera" | "library") => {
    const result = await pickPhoto(source);
    if (result.status === "denied") {
      toast.show({
        title: t("photos.denied"),
        body: t("photos.deniedRequired"),
        tone: "info",
      });
    } else if (result.status === "picked") {
      setPhotoProblem(false);
      setPhotos((current) => [...current, result.photo].slice(0, MAX_PHOTOS));
    }
  };
  const busy = submit.isPending || progress !== undefined;
  // Nothing to protect once sent, or when the form cannot be sent anyway.
  const typed =
    category !== null ||
    photos.length > 0 ||
    picked !== null ||
    name.trim() !== blank.name ||
    [description, address, phone, whatsapp, hours].some(
      (text) => text.trim().length > 0,
    );
  const dirty = !sent && !hasPending && !limited && typed;
  const restart = () => {
    draft.discard();
    setPickedLocation(null);
  };
  const guard = useDiscardGuard(dirty && !busy, restart);

  if (sent) {
    const queued = sent === "sent" ? false : sent;
    return (
      <SentView
        queued={queued}
        title={queued ? to("queuedToast") : t("place.sent")}
        message={queued ? to("queuedToastBody") : t("place.sentBody")}
        summary={{
          kind: "place",
          title: name.trim(),
          municipality: picked?.municipalityName ?? undefined,
          icon: chosen?.icon,
          color: chosen?.color,
          photoUri: photos[0]?.uri ?? null,
        }}
      />
    );
  }

  if (checking) {
    return (
      <FormStep
        title={t("place.question")}
        lead={t("place.lede")}
        onExit={() => router.back()}
        busy
        actions={
          <ActionBar>
            <PillButton label={t("place.submit")} disabled />
          </ActionBar>
        }
      >
        {[0, 1, 2].map((key) => (
          <Skeleton key={key} height={BOX} rounded={radius.field} />
        ))}
      </FormStep>
    );
  }

  if (hasPending || limited) {
    return (
      <FormStep
        title={t("place.title")}
        onExit={() => router.back()}
        actions={
          <ActionBar>
            <PillButton
              label={tc("done")}
              onPress={() => router.back()}
              testID="place-pending-done"
            />
          </ActionBar>
        }
      >
        <StateView
          icon="clock"
          title={t("place.pendingTitle")}
          body={t("place.pendingBody")}
          action={{
            label: t("viewStatus"),
            icon: "arrowRight",
            onPress: () => router.dismissTo("/contributions"),
          }}
          testID="place-pending"
        />
      </FormStep>
    );
  }

  // The same rules the send checks, named for the line over the button.
  const missing = [
    photos.length === 0 && t("missing.photo"),
    name.trim().length < 3 && t("missing.name"),
    description.trim().length < 20 && t("missing.description"),
    category === null && t("missing.category"),
    picked === null && t("missing.location"),
  ].filter((field): field is string => typeof field === "string");

  /**
   * The photos go up first, one at a time, and the suggestion carries their
   * keys; the server attaches them with the place in one step. Without a
   * connection, the suggestion and its photos wait in the outbox together.
   */
  const send = async () => {
    setProblem(null);
    if (missing.length > 0 || !category || !picked) return;
    const input = {
      requestId: id,
      categoryId: category,
      name: name.trim(),
      description: description.trim(),
      address: address.trim() || undefined,
      location: { lng: picked.lng, lat: picked.lat },
      locationSource:
        picked.source === "gps" ? ("gps" as const) : ("map" as const),
      business:
        kind === "business"
          ? { contactPhone: phone, whatsapp, openingHours: hours.trim() }
          : undefined,
    };
    const photoStorageKeys: string[] = [];
    try {
      for (const [index, photo] of photos.entries()) {
        setProgress({ done: index, total: photos.length });
        photoStorageKeys.push(await uploadSuggestionPhoto(id, photo));
      }
    } catch (error) {
      setProgress(undefined);
      const transport = await transportProblem(error);
      if (transport && (await queue(input, transport))) return;
      if (errorReason(error) === "invalid_photo") setPhotoProblem(true);
      else setProblem(transport ?? "error");
      return;
    }
    setProgress(undefined);
    submit.mutate({ ...input, photoStorageKeys });
  };

  const failure: FormFailure | null = !problem
    ? null
    : problem === "offline"
      ? { icon: "wifiOff", tone: "offline", title: tc("offline"), retry: true }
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
              title: t(`place.errors.${problem}`),
            };

  return (
    <FormScreen
      title={t("place.question")}
      lead={t("place.lede")}
      submit={
        progress
          ? t("photos.uploading", {
              done: progress.done + 1,
              total: progress.total,
            })
          : t("place.submit")
      }
      sending={busy}
      enabled={missing.length === 0}
      missing={missing}
      onSend={() => void send()}
      onPullToDismiss={guard.ask}
      failure={failure}
      draft={{
        restored: draft.restored,
        value: draft.value,
        onRestart: restart,
      }}
    >
      <PhotoStrip
        photos={photos}
        max={MAX_PHOTOS}
        required
        error={photoProblem ? t("place.errors.photo") : undefined}
        onAdd={addPhoto}
        onRemove={(photo) =>
          setPhotos((current) =>
            current.filter((item) => item.requestId !== photo.requestId),
          )
        }
        disabled={busy}
      />

      <Field
        testID="place-name"
        label={t("place.name")}
        value={name}
        onChangeText={edit("name")}
        maxLength={100}
        editable={!busy}
      />
      <Field
        testID="place-description"
        label={t("place.description")}
        helper={t("place.descriptionHelper")}
        value={description}
        onChangeText={edit("description")}
        multiline
        maxLength={600}
        editable={!busy}
      />
      {categoriesState === "loading" ? (
        <Skeleton height={BOX} rounded={radius.field} />
      ) : (
        <NativePicker
          label={t("place.category")}
          placeholder={tc("choose")}
          value={category}
          options={(categories.data ?? []).map((item) => ({
            value: item.id,
            label: item.name,
          }))}
          onChange={edit("category")}
          testID="place-category"
        />
      )}
      {categoriesState === "error" || categoriesState === "offline" ? (
        <ErrorStateView
          layout="inline"
          error={categories.error}
          offline={categoriesState === "offline"}
          onRetry={() => void categories.refetch()}
        />
      ) : null}
      <LocationField point={picked} title={t("location")} required />
      <Field
        testID="place-address"
        label={t("place.address")}
        helper={tc("optional")}
        value={address}
        onChangeText={edit("address")}
        maxLength={240}
        editable={!busy}
      />

      {kind === "business" ? (
        <Animated.View
          style={styles.group}
          entering={reduced ? undefined : FadeIn.duration(timing.base)}
          layout={reduced ? undefined : LinearTransition.duration(timing.base)}
        >
          <GroupHeader title={t("place.businessContact")} first />
          <Field
            testID="place-phone"
            editable={!busy}
            label={t("place.phone")}
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(text) => edit("phone")(formatPhoneInput(text))}
          />
          <Field
            testID="place-whatsapp"
            editable={!busy}
            label="WhatsApp"
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={whatsapp}
            onChangeText={(text) => edit("whatsapp")(formatPhoneInput(text))}
          />
          <Field
            testID="place-hours"
            editable={!busy}
            label={t("place.hours")}
            helper={tc("optional")}
            value={hours}
            onChangeText={edit("hours")}
            maxLength={240}
          />
        </Animated.View>
      ) : null}

      <Notice icon="clock" body={t("reviewNote")} fill="none" />
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  group: { gap: space.md },
});
