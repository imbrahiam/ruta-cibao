import { usePreventRemove } from "expo-router";
import { useEffect, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { ProfileForm } from "@/features/account/profile-form";
import { closeSignIn, useMe } from "@/features/auth/session";
import { Text } from "@/ui/text";
import { space, useTheme } from "@/ui/theme";

/**
 * The blocking name step: a member with a blank display name cannot go on
 * until they save one. There is no skip and no swipe-to-dismiss; the way out
 * is saving, or losing the session.
 */
export default function ProfileStep() {
  const t = useTranslations("signIn");
  const tp = useTranslations("profile");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { me, isPending } = useMe();
  const [saved, setSaved] = useState(false);

  useEffect(() => {
    if (saved) closeSignIn();
  }, [saved]);

  // Signed out underneath us (expired session, sign-out): nothing to name.
  useEffect(() => {
    if (!isPending && me?.kind !== "member") closeSignIn();
  }, [isPending, me]);

  return (
    <KeyboardAwareScrollView
      bottomOffset={24}
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={[
        styles.content,
        { paddingTop: insets.top + space.xxl },
      ]}
      keyboardShouldPersistTaps="handled"
    >
      <BlockBack blocked={!saved} />
      <View style={styles.heading}>
        <Text variant="largeTitle" accessibilityRole="header">
          {t("nameTitle")}
        </Text>
        <Text variant="callout" tone="secondary">
          {tp("welcomeLede")}
        </Text>
      </View>
      <ProfileForm
        initialName=""
        initialMunicipality={me?.municipalityId ?? null}
        onDone={() => setSaved(true)}
      />
    </KeyboardAwareScrollView>
  );
}

function BlockBack({ blocked }: { blocked: boolean }) {
  usePreventRemove(blocked, () => undefined);
  return null;
}

const styles = StyleSheet.create({
  content: {
    paddingHorizontal: space.lg,
    gap: space.xl,
    paddingBottom: space.xxl,
  },
  heading: { gap: space.sm },
});
