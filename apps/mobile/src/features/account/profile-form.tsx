import {
  Host as ComposeHost,
  Text as ComposeText,
  DropdownMenu,
  DropdownMenuItem,
  RNHostView,
} from "@expo/ui/jetpack-compose";
import { Host, Label, Menu, Button as NativeButton } from "@expo/ui/swift-ui";
import { buttonStyle, controlSize } from "@expo/ui/swift-ui/modifiers";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Keyboard, Platform, StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { useMe } from "@/features/auth/session";
import { useDiscardGuard } from "@/features/contributions/form-screen";
import { describeProblem } from "@/features/offline/transport";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { NativePicker } from "@/ui/native-picker";
import { PersonAvatar } from "@/ui/people";
import { haptic } from "@/ui/pressable";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";
import { type PhotoSource, useProfilePhoto } from "./profile-photo";

/**
 * "Cambiar foto" as a button that opens an anchored system menu (camera or
 * gallery), not a sheet at the bottom of the screen.
 */
function PhotoMenu({
  label,
  camera,
  library,
  saving,
  onPick,
}: {
  label: string;
  camera: string;
  library: string;
  saving: boolean;
  onPick: (source: PhotoSource) => void;
}) {
  const { colors, scheme } = useTheme();
  // Compose's menu is controlled: the button opens it, a pick or a tap outside closes it.
  const [open, setOpen] = useState(false);
  const pick = (source: PhotoSource) => {
    setOpen(false);
    onPick(source);
  };
  if (Platform.OS === "ios") {
    return (
      <Host matchContents colorScheme={scheme} seedColor={colors.accentInk}>
        <Menu
          label={<Label title={label} systemImage="photo.badge.plus" />}
          testID="profile-photo"
          modifiers={[buttonStyle("bordered"), controlSize("large")]}
        >
          <NativeButton
            label={camera}
            systemImage="camera"
            onPress={() => onPick("camera")}
          />
          <NativeButton
            label={library}
            systemImage="photo.on.rectangle"
            onPress={() => onPick("library")}
          />
        </Menu>
      </Host>
    );
  }
  return (
    <ComposeHost
      matchContents
      colorScheme={scheme}
      seedColor={colors.accentInk}
    >
      <DropdownMenu expanded={open} onDismissRequest={() => setOpen(false)}>
        <DropdownMenu.Trigger>
          <RNHostView matchContents>
            <PillButton
              testID="profile-photo"
              label={label}
              icon="camera"
              kind="tonal"
              compact
              fill={false}
              loading={saving}
              onPress={() => setOpen(true)}
            />
          </RNHostView>
        </DropdownMenu.Trigger>
        <DropdownMenu.Items>
          <DropdownMenuItem onClick={() => pick("camera")}>
            <DropdownMenuItem.Text>
              <ComposeText>{camera}</ComposeText>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
          <DropdownMenuItem onClick={() => pick("library")}>
            <DropdownMenuItem.Text>
              <ComposeText>{library}</ComposeText>
            </DropdownMenuItem.Text>
          </DropdownMenuItem>
        </DropdownMenu.Items>
      </DropdownMenu>
    </ComposeHost>
  );
}

/** The photo row: the face, and one button that asks camera or library. */
function PhotoRow() {
  const t = useTranslations("profile");
  const tp = useTranslations("contribute.photos");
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

  return (
    <View style={styles.photo}>
      <PersonAvatar
        name={me?.kind === "member" ? me.displayName : null}
        image={me?.kind === "member" ? me.image : null}
        size={64}
      />
      <View style={styles.photoText}>
        <PhotoMenu
          label={t("changePhoto")}
          camera={tp("camera")}
          library={tp("library")}
          saving={saving}
          onPick={(source) => void run(source)}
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
 * Edit the photo, display name and home municipality.
 */
export function ProfileForm({
  initialName,
  initialMunicipality,
  onDone,
}: {
  initialName: string;
  initialMunicipality: string | null;
  onDone: () => void;
}) {
  const t = useTranslations("profile");
  const tc = useTranslations("common");
  const { bottom } = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const [id] = useState(requestId);
  const municipalities = useQuery(orpc.municipalities.list.queryOptions());
  const [name, setName] = useState(initialName);
  const [municipality, setMunicipality] = useState<string | null>(
    initialMunicipality,
  );
  const [error, setError] = useState<string | null>(null);
  // Editing an existing profile saves only what changed, as the native app does.
  const unchanged =
    name === initialName && municipality === initialMunicipality;

  const save = useMutation(
    orpc.me.updateProfile.mutationOptions({
      // Offline the default would park the save, spinner and all, until the
      // signal returns: it must fail now and say so.
      networkMode: "always",
      onSuccess: () => {
        queryClient.invalidateQueries({ queryKey: orpc.me.get.key() });
        toast.show({ title: t("saved") });
        guard.release();
        onDone();
      },
      onError: async (caught) =>
        setError(tc((await describeProblem(caught)).body)),
    }),
  );

  // Leaving with a changed name or town asks first; a save leaves freely.
  const guard = useDiscardGuard(
    !unchanged && !save.isPending,
    () => undefined,
    { kept: false },
  );

  const displayName = name.trim();
  const tooShort = displayName.length < 2;

  return (
    <View style={styles.page}>
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        keyboardShouldPersistTaps="handled"
        contentInsetAdjustmentBehavior="automatic"
        contentContainerStyle={[
          styles.form,
          { paddingBottom: ACTION_BAR_SPACE + bottom },
        ]}
      >
        <PhotoRow />
        <Field
          label={t("name")}
          helper={t("nameHelper")}
          error={error && tooShort ? t("nameError") : undefined}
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
          <Text variant="callout" tone="secondary">
            {t("municipalityHelper")}
          </Text>
        </View>
        {error && !tooShort ? (
          <Text tone="danger" accessibilityLiveRegion="polite">
            {error}
          </Text>
        ) : null}
      </KeyboardAwareScrollView>
      <ActionBar>
        <PillButton
          label={tc("save")}
          icon="check"
          loading={save.isPending}
          disabled={tooShort || unchanged}
          testID="profile-save"
          onPress={() => {
            if (tooShort) {
              setError(t("nameError"));
              return;
            }
            save.mutate({
              requestId: id,
              displayName,
              municipalityId: municipality,
            });
          }}
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  form: {
    gap: space.lg,
    padding: space.gutter,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
  },
  group: { gap: space.sm },
  photo: { flexDirection: "row", alignItems: "center", gap: space.md },
  photoText: { flex: 1, gap: space.sm, alignItems: "flex-start" },
});
