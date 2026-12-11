import { formatPhoneInput } from "@ruta/shared/phone";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import { router, Stack, useLocalSearchParams } from "expo-router";
import { ChevronLeft, Send } from "lucide-react-native";
import { useMemo, useState } from "react";
import { StyleSheet, View } from "react-native";
import { KeyboardAwareScrollView } from "react-native-keyboard-controller";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { useTranslations } from "use-intl";
import { orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";
import { ACTION_BAR_SPACE, ActionBar, PillButton } from "@/ui/button";
import { Field } from "@/ui/field";
import { IconButton } from "@/ui/surfaces";
import { Text } from "@/ui/text";
import { metrics, space, useTheme } from "@/ui/theme";
import { useToast } from "@/ui/toast";

/** "This business is mine": evidence and the contact the owner wants shown. */
export default function ClaimBusinessScreen() {
  const { placeId, name } = useLocalSearchParams<{
    placeId: string;
    name: string;
  }>();
  const t = useTranslations("place");
  const tc = useTranslations("common");
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const toast = useToast();
  const queryClient = useQueryClient();
  const id = useMemo(() => requestId(), []);
  const [evidence, setEvidence] = useState("");
  const [phone, setPhone] = useState("");
  const [whatsapp, setWhatsapp] = useState("");
  const [hours, setHours] = useState("");

  const claim = useMutation(
    orpc.businesses.claim.mutationOptions({
      onSuccess: () => {
        queryClient.invalidateQueries({
          queryKey: orpc.businesses.claimState.key(),
        });
        toast.show({ title: t("claimSent"), body: t("claimSentBody") });
        router.back();
      },
      onError: () =>
        toast.show({
          title: tc("errorTitle"),
          body: tc("errorBody"),
          tone: "error",
        }),
    }),
  );

  const tooShort = evidence.trim().length < 20;

  return (
    <View style={[styles.screen, { backgroundColor: colors.page }]}>
      <Stack.Screen options={{ headerShown: false }} />
      <View
        style={{
          paddingTop: insets.top + space.sm,
          paddingLeft: insets.left + space.md,
        }}
      >
        <IconButton
          icon={ChevronLeft}
          label={tc("back")}
          variant="glass"
          onPress={() => router.back()}
        />
      </View>
      <KeyboardAwareScrollView
        bottomOffset={ACTION_BAR_SPACE}
        contentContainerStyle={{
          paddingLeft: insets.left,
          paddingRight: insets.right,
          paddingBottom: insets.bottom + ACTION_BAR_SPACE,
        }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.content}>
          <View style={styles.intro}>
            <Text variant="headline" accessibilityRole="header">
              {t("claimTitle")}
            </Text>
            {name ? <Text variant="heading">{name}</Text> : null}
            <Text variant="lead">{t("claimLede")}</Text>
          </View>
          <Field
            label={t("claimEvidence")}
            helper={t("claimEvidenceHelper")}
            value={evidence}
            onChangeText={setEvidence}
            multiline
            maxLength={600}
          />
          <Field
            label={t("claimPhone")}
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={phone}
            onChangeText={(text) => setPhone(formatPhoneInput(text))}
          />
          <Field
            label={t("whatsapp")}
            helper={tc("optional")}
            prefix="+1"
            keyboardType="phone-pad"
            value={whatsapp}
            onChangeText={(text) => setWhatsapp(formatPhoneInput(text))}
          />
          <Field
            label={t("hours")}
            helper={t("hoursHelper")}
            value={hours}
            onChangeText={setHours}
            maxLength={240}
          />
        </View>
      </KeyboardAwareScrollView>
      <ActionBar>
        <PillButton
          label={t("claimSubmit")}
          icon={Send}
          disabled={tooShort}
          loading={claim.isPending}
          onPress={() =>
            claim.mutate({
              requestId: id,
              placeId,
              evidence: evidence.trim(),
              contactPhone: phone,
              whatsapp,
              openingHours: hours.trim() || undefined,
            })
          }
        />
      </ActionBar>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1 },
  content: {
    width: "100%",
    maxWidth: metrics.form,
    alignSelf: "center",
    padding: space.gutter,
    gap: space.lg,
  },
  intro: { gap: space.sm },
});
