import { router, Stack } from "expo-router";
import { UserRound } from "lucide-react-native";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ProfileForm } from "@/features/account/profile-form";
import { useMe } from "@/features/auth/session";
import { Skeleton, StateView } from "@/ui/states";
import { radius, space, useTheme } from "@/ui/theme";

export default function EditProfileScreen() {
  const t = useTranslations("account");
  const { colors } = useTheme();
  const { me, isPending } = useMe();
  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ title: t("editProfile") }} />
      {me?.kind === "member" ? (
        <ProfileForm
          initialName={me.displayName ?? ""}
          initialMunicipality={me.municipalityId}
          onDone={() => router.back()}
        />
      ) : isPending ? (
        <View style={styles.loading}>
          <Skeleton height={64} width={64} rounded={32} />
          <Skeleton height={52} rounded={radius.input} />
          <Skeleton height={52} rounded={radius.input} />
        </View>
      ) : (
        <StateView icon={UserRound} title={t("signedOutTitle")} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  loading: { gap: space.md, padding: space.gutter },
});
