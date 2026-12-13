import { router, Stack } from "expo-router";
import { StyleSheet, View } from "react-native";
import { useTranslations } from "use-intl";
import { ProfileForm } from "@/features/account/profile-form";
import { useMe } from "@/features/auth/session";
import { Reveal, Skeleton, StateView } from "@/ui/states";
import { metrics, radius, space, useTheme } from "@/ui/theme";

export default function EditProfileScreen() {
  const t = useTranslations("account");
  const { colors } = useTheme();
  const { me, isPending } = useMe();
  return (
    <View style={[styles.page, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ title: t("editProfile") }} />
      {me?.kind === "member" ? (
        <Reveal style={styles.page}>
          <ProfileForm
            initialName={me.displayName ?? ""}
            initialMunicipality={me.municipalityId}
            onDone={() => router.back()}
          />
        </Reveal>
      ) : isPending ? (
        <View style={styles.loading}>
          <View style={styles.photo}>
            <Skeleton height={64} width={64} rounded={32} />
            <Skeleton height={40} width={170} rounded={radius.pill} />
          </View>
          <Skeleton height={52} rounded={radius.input} />
          <Skeleton height={52} rounded={radius.input} />
        </View>
      ) : (
        <StateView
          icon="user"
          title={t("signedOutTitle")}
          body={t("signedOutBody")}
          prominent
          action={{
            label: t("signIn"),
            icon: "logIn",
            onPress: () => router.push("/sign-in"),
          }}
        />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  page: { flex: 1 },
  loading: {
    gap: space.lg,
    padding: space.gutter,
    width: "100%",
    maxWidth: metrics.readable,
    alignSelf: "center",
  },
  photo: { flexDirection: "row", alignItems: "center", gap: space.md },
});
