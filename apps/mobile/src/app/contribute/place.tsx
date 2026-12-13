import { MAX_SUGGESTION_PHOTOS, submitPlaceInput } from "@ruta/contracts";
import { formatPhoneInput } from "@ruta/shared/phone";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, useLocalSearchParams } from "expo-router";
import { useEffect, useState } from "react";
import { Keyboard, StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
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
import { ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { FormStep } from "@/ui/form-step";
import { Icon } from "@/ui/icon";
import { NativePicker } from "@/ui/native-picker";
import { ErrorStateView } from "@/ui/states";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** A suggestion carries one to three photos; the server checks the same. */
const MAX_PHOTOS = MAX_SUGGESTION_PHOTOS;
const queuedInput = submitPlaceInput.omit({ photoStorageKeys: true });

type PlaceDraft = {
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

const BLANK: PlaceDraft = {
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
  const queryClient = useQueryClient();
  const [id] = useState(requestId);
  const categories = useQuery(orpc.places.categories.queryOptions());
  const mine = useQuery(orpc.places.contributions.queryOptions());
  // Opened from a search that found nothing: the name typed there.
  const { name: searched } = useLocalSearchParams<{ name?: string }>();
  const [blank] = useState(() => ({ ...BLANK, name: searched?.trim() ?? "" }));
  const draft = useFormDraft<PlaceDraft>("place", blank);
  const { set } = draft;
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
    "offline" | "serverDown" | "error" | null
  >(null);
  const [limited, setLimited] = useState(false);
  const [sent, setSent] = useState<"sent" | "offline" | "serverDown" | null>(
    null,
  );
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [photoProblem, setPhotoProblem] = useState(false);

  const chosen = categories.data?.find((item) => item.id === category);
  const kind = chosen?.kind;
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

  if (hasPending || limited) {
    return (
      <FormStep
        title={t("place.pendingTitle")}
        lead={t("place.pendingBody")}
        onExit={() => router.back()}
        actions={
          <ActionBar>
            <PillButton label={tc("done")} onPress={() => router.back()} />
          </ActionBar>
        }
      />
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
      locationSource: "map" as const,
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
      {categories.isError ? (
        <ErrorStateView
          layout="inline"
          error={categories.error}
          onRetry={() => void categories.refetch()}
        />
      ) : null}
      <LocationField point={picked} title={t("place.location")} required />
      <Field
        label={t("place.address")}
        helper={tc("optional")}
        value={address}
        onChangeText={edit("address")}
        maxLength={240}
        editable={!busy}
      />

      {kind === "business" ? (
        <View style={styles.group}>
          <Text variant="title">{t("place.businessContact")}</Text>
          <Field
            label={t("place.phone")}
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(text) => edit("phone")(formatPhoneInput(text))}
          />
          <Field
            label="WhatsApp"
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={whatsapp}
            onChangeText={(text) => edit("whatsapp")(formatPhoneInput(text))}
          />
          <Field
            label={t("place.hours")}
            helper={tc("optional")}
            value={hours}
            onChangeText={edit("hours")}
            maxLength={240}
          />
        </View>
      ) : null}

      {problem ? (
        <View style={styles.line} accessibilityLiveRegion="polite">
          <Icon name="alertCircle" size={18} color="dangerInk" />
          <Text variant="callout" tone="danger" style={styles.flex}>
            {problem === "error" ? tc("errorTitle") : tc(problem)}
          </Text>
        </View>
      ) : null}
      <View style={styles.line}>
        <Icon name="clock" size={16} color="textTertiary" />
        <Text variant="callout" tone="tertiary" style={styles.flex}>
          {t("reviewNote")}
        </Text>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  flex: { flex: 1 },
  group: { gap: space.md },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
});
