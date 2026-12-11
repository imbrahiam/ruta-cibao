import { Stack } from "expo-router";
import { useTranslations } from "use-intl";

/**
 * Consultas draws its own brand header, so the stack has no system bar; its
 * title is what a pushed page's back button says.
 */
export default function ConsultationsLayout() {
  const t = useTranslations("tabs");
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: t("consultations") }} />
    </Stack>
  );
}
