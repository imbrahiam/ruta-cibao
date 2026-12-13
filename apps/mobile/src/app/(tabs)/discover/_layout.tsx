import { Stack } from "expo-router";
import { useTranslations } from "use-intl";
import { largeTitleOptions, usePopToRootOnTabPress } from "@/ui/navigation";
import { useTheme } from "@/ui/theme";

/**
 * Descubrir draws its own brand header, so its root has no system bar; its
 * title is what a category page's back button says. A category page is
 * pushed with the system large title and its back swipe.
 */
export default function DiscoverLayout() {
  const t = useTranslations("tabs");
  usePopToRootOnTabPress();
  const { colors } = useTheme();
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen name="index" options={{ title: t("discover") }} />
      <Stack.Screen
        name="[category]"
        options={{ headerShown: true, ...largeTitleOptions(colors.page) }}
      />
    </Stack>
  );
}
