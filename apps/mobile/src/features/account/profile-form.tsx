import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { Camera, ImagePlus } from "lucide-react-native";
import { useMemo, useState } from "react";
import {
  ActionSheetIOS,
  Alert,
  Keyboard,
  Platform,
  StyleSheet,
  View,
} from "react-native";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { Button, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { NativePicker } from "@/ui/native-picker";
import { PersonAvatar } from "@/ui/people";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { space } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { type PhotoSource, useProfilePhoto } from "./profile-photo";

/** The photo row: the face, and one button that asks camera or library. */
function PhotoRow() {
  const t = useTranslations("profile");
  const tp = useTranslations("contribute.photos");
  const tc = useTranslations("common");
  const { me } = useMe();
  const { change, saving } = useProfilePhoto();
  const [failed, setFailed] = useState(false);

  const run = async (source: PhotoSource) => {
    setFailed(false);
    const result = await change(source);
    if (result === "failed") {
      haptic("error");
      setFailed(true);
    } else if (result === "saved") {
      haptic("success");
    }
  };

  const choose = () => {
    if (Platform.OS === "ios") {
      ActionSheetIOS.showActionSheetWithOptions(
        {
          title: t("changePhoto"),
          options: [tp("libraryShort"), tp("camera"), tc("cancel")],
          cancelButtonIndex: 2,
        },
        (index) => {
          if (index === 0) void run("library");
          if (index === 1) void run("camera");
        },
      );
      return;
    }
    Alert.alert(t("changePhoto"), undefined, [
      { text: tp("libraryShort"), onPress: () => void run("library") },
      { text: tp("camera"), onPress: () => void run("camera") },
      { text: tc("cancel"), style: "cancel" },
    ]);
  };

  return (
    <View style={styles.photo}>
      <PersonAvatar
        name={me?.kind === "member" ? me.displayName : null}
        image={me?.kind === "member" ? me.image : null}
        size={64}
      />
      <View style={styles.photoText}>
        <PillButton
          label={t("changePhoto")}
          icon={Platform.OS === "ios" ? ImagePlus : Camera}
          kind="tonal"
          compact
          fill={false}
          loading={saving}
          onPress={choose}
          testID="profile-photo"
        />
        {failed ? (
          <Text
            variant="callout"
            tone="danger"
            accessibilityLiveRegion="polite"
          >
            {t("photoFailed")}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

/**
 * Name and home municipality, and with `withPhoto` the profile photo. Used
 * after the first sign-in and from Account. The municipality is a choice, not
 * a verification.
 */
export function ProfileForm({
  initialName,
  initialMunicipality,
  onDone,
  secondary,
  withPhoto = false,
}: {
  initialName: string;
  initialMunicipality: string | null;
  onDone: () => void;
  secondary?: { label: string; onPress: () => void };
  withPhoto?: boolean;
}) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  const [name, setName] = useState(initialName);
  const [municipality, setMunicipality] = useState<string | null>(
    initialMunicipality,
  );
  const [error, setError] = useState<string | null>(null);

  const save = useMutation(
    orpc.me.updateProfile.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.me.get.key() });
        toast.show({ title: t("saved") });
        onDone();
      },
      onError: () => setError(tc("errorBody")),
    }),
  );

  const tooShort = name.trim().length < 2;
  // Editing an existing profile saves only what changed, as the native app does.
  const unchanged =
    name === initialName && municipality === initialMunicipality;

  return (
    <View style={styles.form}>
      {withPhoto ? <PhotoRow /> : null}
      <Field
        label={t("name")}
        helper={t("nameHelper")}
        error={error && name.trim().length < 2 ? t("nameError") : undefined}
        value={name}
        onChangeText={setName}
        maxLength={80}
        autoCapitalize="words"
        textContentType="name"
        autoComplete="name"
        testID="profile-name"
      />
      <View style={styles.group}>
        <NativePicker
          label={t("municipality")}
          placeholder={tc("choose")}
          value={municipality ?? "__none"}
          options={[
            { value: "__none", label: tc("notSelected") },
            ...(municipalities.data ?? []).map((item) => ({
              value: item.id,
              label: item.name,
            })),
          ]}
          onChange={(value) => {
            Keyboard.dismiss();
            setMunicipality(value === "__none" ? null : value);
          }}
          testID="profile-municipality"
        />
        <Text variant="footnote" tone="tertiary">
          {t("municipalityHelper")}
        </Text>
      </View>
      {error && name.trim().length >= 2 ? (
        <Text tone="danger">{error}</Text>
      ) : null}
      <Button
        label={tc("save")}
        loading={save.isPending}
        disabled={withPhoto && (tooShort || unchanged)}
        block
        testID="profile-save"
        onPress={() => {
          if (name.trim().length < 2) {
            setError(t("nameError"));
            return;
          }
          save.mutate({
            requestId: id,
            displayName: name.trim(),
            municipalityId: municipality,
          });
        }}
      />
      {secondary ? (
        <Button
          label={secondary.label}
          variant="tertiary"
          onPress={secondary.onPress}
        />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  form: { gap: space.lg },
  group: { gap: space.sm },
  photo: { flexDirection: "row", alignItems: "center", gap: space.md },
  photoText: { flex: 1, gap: space.sm, alignItems: "flex-start" },
});
