import { ORPCError } from "@orpc/client";
import type { OpenConsultationInput } from "@ruta/contracts";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { router, Stack } from "expo-router";
import { MapPin } from "lucide-react-native";
import { useEffect, useMemo, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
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
import { Button } from "@/ui/button";
import { Field } from "@/ui/field";
import { Icon } from "@/ui/icon";
import { NativePicker } from "@/ui/native-picker";
import { StateView } from "@/ui/states";
import { Card } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

const MAX_PHOTOS = 4;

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
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const categories = useQuery(orpc.consultations.categories.queryOptions());
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  const picked = usePickedLocation();

  const [category, setCategory] = useState<string | null>(null);
  const [municipality, setMunicipality] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [submitted, setSubmitted] = useState(false);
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
          body: tp("photos.deniedBody"),
          tone: "info",
        });
      } else if (result.status === "picked") {
        setPhotos((current) => [...current, result.photo].slice(0, MAX_PHOTOS));
      }
    } catch {
      toast.show({ title: tp("photos.readError"), tone: "error" });
    }
  };

  const errors = {
    category: submitted && !category ? t("errors.category") : undefined,
    municipality:
      submitted && !municipality ? t("errors.municipality") : undefined,
    title: submitted && title.trim().length < 8 ? t("errors.title") : undefined,
    body: submitted && body.trim().length < 40 ? t("errors.body") : undefined,
  };

  const submit = () => {
    setSubmitted(true);
    setServerError(null);
    if (
      !category ||
      !municipality ||
      title.trim().length < 8 ||
      body.trim().length < 40
    )
      return;
    open.mutate({
      requestId: id,
      categoryId: category,
      municipalityId: municipality,
      title: title.trim(),
      body: body.trim(),
      location: picked ? { lng: picked.lng, lat: picked.lat } : undefined,
    });
  };

  if (queued) {
    return (
      <View style={[styles.sent, { backgroundColor: colors.background }]}>
        <Stack.Screen options={{ title: t("newTitle") }} />
        <StateView
          title={to("queuedToast")}
          body={to("queuedToastBody")}
          action={{ label: tc("done"), onPress: () => router.back() }}
          prominent
        />
      </View>
    );
  }

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={styles.content}
      keyboardShouldPersistTaps="handled"
    >
      <Stack.Screen
        options={{
          title: t("newTitle"),
        }}
      />
      {Platform.OS === "ios" ? (
        <Stack.Toolbar placement="left">
          <Stack.Toolbar.Button
            accessibilityLabel={tc("cancel")}
            onPress={() => router.back()}
          >
            {tc("cancel")}
          </Stack.Toolbar.Button>
        </Stack.Toolbar>
      ) : null}
      <Text tone="secondary">{t("newLede")}</Text>

      <NativePicker
        label={t("category")}
        placeholder={tc("choose")}
        value={category}
        options={(categories.data ?? []).map((item) => ({
          value: item.id,
          label: item.name,
        }))}
        onChange={setCategory}
        error={errors.category}
        testID="consultation-category"
      />
      <NativePicker
        label={t("municipality")}
        placeholder={tc("choose")}
        value={municipality}
        options={(municipalities.data ?? []).map((item) => ({
          value: item.id,
          label: item.name,
        }))}
        onChange={setMunicipality}
        error={errors.municipality}
        testID="consultation-municipality"
      />

      <Field
        label={t("titleLabel")}
        helper={t("titleHelper")}
        error={errors.title}
        value={title}
        onChangeText={setTitle}
        maxLength={120}
        testID="consultation-title"
      />
      <Field
        label={t("bodyLabel")}
        helper={t("bodyHelper", { count: body.trim().length })}
        error={errors.body}
        value={body}
        onChangeText={setBody}
        multiline
        maxLength={2000}
        testID="consultation-body"
      />

      <PhotoStrip
        photos={photos}
        max={MAX_PHOTOS}
        onAdd={(source) => void addPhoto(source)}
        onRemove={(photo) =>
          setPhotos((current) =>
            current.filter((item) => item.requestId !== photo.requestId),
          )
        }
        disabled={open.isPending}
      />

      <Card style={styles.location}>
        <Icon
          as={MapPin}
          size={20}
          color={picked ? "accent" : "textTertiary"}
        />
        <View style={styles.flex}>
          <Text variant="headline">{t("location")}</Text>
          <Text variant="footnote" tone="tertiary">
            {picked
              ? t("locationSet", {
                  place: picked.municipalityName ?? t("pinned"),
                })
              : t("locationOptional")}
          </Text>
        </View>
        <Button
          label={picked ? t("changeLocation") : t("addLocation")}
          variant="secondary"
          size="sm"
          onPress={() =>
            router.push({
              pathname: "/pick-location",
              params: picked
                ? { lng: String(picked.lng), lat: String(picked.lat) }
                : {},
            })
          }
        />
      </Card>

      {serverError ? (
        <Text tone="danger" accessibilityLiveRegion="assertive">
          {serverError}
        </Text>
      ) : null}

      <Button
        label={open.isError ? tc("retry") : t("submit")}
        loading={open.isPending}
        onPress={submit}
        block
        testID="consultation-submit"
      />
      <Text variant="footnote" tone="tertiary" align="center">
        {t("publicNote")}
      </Text>
    </KeyboardAwareScrollView>
  );
}

const styles = StyleSheet.create({
  content: { padding: space.md, gap: space.lg, paddingBottom: space.xxl },
  flex: { flex: 1 },
  sent: { flex: 1, justifyContent: "center" },
  location: { flexDirection: "row", alignItems: "center", gap: space.md - 4 },
});
