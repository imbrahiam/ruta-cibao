import { submitPlaceInput } from "@ruta/contracts";
import { formatPhoneInput } from "@ruta/shared/phone";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { CircleAlert, Clock } from "lucide-react-native";
import { useState } from "react";
import { StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { errorReason } from "@/features/contributions/error-reason";
import { FormScreen, SentView } from "@/features/contributions/form-screen";
import {
  LocationField,
  useFormLocation,
} from "@/features/contributions/location-field";
import { isNetworkError } from "@/features/offline/fallback";
import { enqueueOutbox } from "@/features/offline/outbox";
import { PhotoStrip } from "@/features/places/photo-strip";
import {
  type LocalPhoto,
  pickPhoto,
  uploadPlacePhoto,
} from "@/features/places/photos";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { NativePicker } from "@/ui/native-picker";
import { SheetBar } from "@/ui/sheet-header";
import { StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** The server keeps at most three photos in review per person and place. */
const MAX_PHOTOS = 3;

/** Suggest a place or a business. It is published after municipal review. */
export default function SubmitPlaceScreen() {
  const t = useTranslations("contribute");
  const tc = useTranslations("common");
  const to = useTranslations("offline");
  const { me } = useMe();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [id] = useState(requestId);
  const categories = useQuery(orpc.places.categories.queryOptions());
  const mine = useQuery(orpc.places.contributions.queryOptions());
  const picked = useFormLocation();

  const [category, setCategory] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [address, setAddress] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [hours, setHours] = useState("");
  const [submitted, setSubmitted] = useState(false);
  const [problem, setProblem] = useState<"offline" | "error" | null>(null);
  const [limited, setLimited] = useState(false);
  const [sent, setSent] = useState<"sent" | "queued" | null>(null);
  const [photos, setPhotos] = useState<LocalPhoto[]>([]);
  const [progress, setProgress] = useState<{ done: number; total: number }>();
  const [failed, setFailed] = useState<{
    placeId: string;
    photos: LocalPhoto[];
  }>();

  const kind = categories.data?.find((item) => item.id === category)?.kind;
  const hasPending = (mine.data ?? []).some(
    (item) => item.kind === "place" && item.status === "pending",
  );

  const finish = () => {
    queryClient.invalidateQueries({
      queryKey: orpc.places.contributions.key(),
    });
    setSent("sent");
  };

  /**
   * Photos go up after the place is accepted, one at a time. A failed photo
   * never takes the place back with it: the place stays sent and the photos
   * can be retried (same request ids, so no duplicate reservation) or dropped.
   */
  const uploadPhotos = async (placeId: string, queue: LocalPhoto[]) => {
    setFailed(undefined);
    const missed: LocalPhoto[] = [];
    for (const [index, photo] of queue.entries()) {
      setProgress({ done: index, total: queue.length });
      try {
        await uploadPlacePhoto(placeId, photo);
      } catch {
        missed.push(photo);
      }
    }
    setProgress(undefined);
    if (missed.length === 0) finish();
    else setFailed({ placeId, photos: missed });
  };

  const submit = useMutation(
    orpc.places.submit.mutationOptions({
      onSuccess: (result) => {
        if (photos.length === 0) finish();
        else void uploadPhotos(result.id, photos);
      },
      onError: async (error, input) => {
        if (isNetworkError(error) && me?.kind === "member" && me.userId) {
          try {
            await enqueueOutbox({
              userId: me.userId,
              procedure: "places.submit",
              input: submitPlaceInput.parse(input),
              photos: photos.map(({ uri, requestId: photoId }) => ({
                uri,
                requestId: photoId,
              })),
            });
            setSent("queued");
            return;
          } catch {
            // expected: a failed local save keeps the form intact.
          }
        }
        if (errorReason(error) === "pending_limit") {
          setLimited(true);
          return;
        }
        setProblem(isNetworkError(error) ? "offline" : "error");
      },
    }),
  );

  const addPhoto = async (source: "camera" | "library") => {
    const result = await pickPhoto(source);
    if (result.status === "denied") {
      toast.show({
        title: t("photos.denied"),
        body: t("photos.deniedBody"),
        tone: "info",
      });
    } else if (result.status === "picked") {
      setPhotos((current) => [...current, result.photo].slice(0, MAX_PHOTOS));
    }
  };
  const busy = submit.isPending || progress !== undefined;

  if (sent) {
    return (
      <SentView
        title={sent === "queued" ? to("queuedToast") : t("place.sent")}
        message={
          sent === "queued" ? to("queuedToastBody") : t("place.sentBody")
        }
      />
    );
  }

  if (hasPending || limited) {
    return (
      <View
        style={[
          styles.screen,
          { backgroundColor: colors.background, paddingTop: insets.top },
        ]}
      >
        <Stack.Screen options={{ headerShown: false }} />
        <SheetBar title={t("place.title")} onClose={() => router.back()} />
        <StateView
          icon={Clock}
          title={t("place.pendingTitle")}
          body={t("place.pendingBody")}
        />
      </View>
    );
  }

  const errors = {
    category: submitted && !category ? t("place.errors.category") : undefined,
    name:
      submitted && name.trim().length < 3 ? t("place.errors.name") : undefined,
    description:
      submitted && description.trim().length < 20
        ? t("place.errors.description")
        : undefined,
    location: submitted && !picked ? t("place.errors.location") : undefined,
  };

  const send = () => {
    setSubmitted(true);
    setProblem(null);
    if (
      !category ||
      name.trim().length < 3 ||
      description.trim().length < 20 ||
      !picked
    )
      return;
    submit.mutate({
      requestId: id,
      categoryId: category,
      name: name.trim(),
      description: description.trim(),
      address: address.trim() || undefined,
      location: { lng: picked.lng, lat: picked.lat },
      locationSource: "map",
      business:
        kind === "business"
          ? { contactPhone: phone, whatsapp, openingHours: hours.trim() }
          : undefined,
    });
  };

  return (
    <FormScreen
      title={t("place.title")}
      submit={
        progress
          ? t("photos.uploading", {
              done: progress.done + 1,
              total: progress.total,
            })
          : failed
            ? t("photos.retry")
            : t("place.submit")
      }
      sending={busy}
      enabled={
        failed !== undefined ||
        (name.trim().length > 0 && category !== null && picked !== null)
      }
      onSend={
        failed ? () => void uploadPhotos(failed.placeId, failed.photos) : send
      }
    >
      <Field
        testID="place-name"
        label={t("place.name")}
        error={errors.name}
        value={name}
        onChangeText={setName}
        maxLength={100}
        editable={failed === undefined}
      />
      <Field
        testID="place-description"
        label={t("place.description")}
        helper={t("place.descriptionHelper")}
        error={errors.description}
        value={description}
        onChangeText={setDescription}
        multiline
        maxLength={600}
        editable={failed === undefined}
      />
      <NativePicker
        label={t("place.category")}
        placeholder={tc("choose")}
        value={category}
        options={(categories.data ?? []).map((item) => ({
          value: item.id,
          label: item.name,
        }))}
        onChange={setCategory}
        error={errors.category}
        testID="place-category"
      />
      <LocationField
        point={picked}
        title={t("place.location")}
        required
        error={errors.location}
      />
      <Field
        label={t("place.address")}
        helper={tc("optional")}
        value={address}
        onChangeText={setAddress}
        maxLength={240}
        editable={failed === undefined}
      />

      {kind === "business" ? (
        <View style={styles.group}>
          <Text variant="title3">{t("place.businessContact")}</Text>
          <Field
            label={t("place.phone")}
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(text) => setPhone(formatPhoneInput(text))}
          />
          <Field
            label="WhatsApp"
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={whatsapp}
            onChangeText={(text) => setWhatsapp(formatPhoneInput(text))}
          />
          <Field
            label={t("place.hours")}
            helper={tc("optional")}
            value={hours}
            onChangeText={setHours}
            maxLength={240}
          />
        </View>
      ) : null}

      <PhotoStrip
        photos={photos}
        max={MAX_PHOTOS}
        onAdd={addPhoto}
        onRemove={(photo) =>
          setPhotos((current) =>
            current.filter((item) => item.requestId !== photo.requestId),
          )
        }
        disabled={busy || failed !== undefined}
      />

      {problem ? (
        <View style={styles.line} accessibilityLiveRegion="polite">
          <Icon as={CircleAlert} size={18} color="dangerInk" />
          <Text variant="callout" tone="danger" style={styles.flex}>
            {problem === "offline" ? tc("offline") : tc("errorTitle")}
          </Text>
        </View>
      ) : null}
      {failed ? (
        <Card style={styles.failed}>
          <Text variant="headline">
            {t("photos.failed", { count: failed.photos.length })}
          </Text>
          <Text variant="subhead" tone="secondary">
            {t("photos.failedBody")}
          </Text>
          <PillButton
            label={t("photos.finish")}
            kind="quiet"
            compact
            onPress={finish}
          />
        </Card>
      ) : null}
      <View style={styles.line}>
        <Icon as={Clock} size={16} color="textTertiary" />
        <Text variant="callout" tone="tertiary" style={styles.flex}>
          {t("reviewNote")}
        </Text>
      </View>
    </FormScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  flex: { flex: 1 },
  group: { gap: space.sm },
  line: { flexDirection: "row", alignItems: "center", gap: space.sm },
  failed: { gap: space.sm },
});
