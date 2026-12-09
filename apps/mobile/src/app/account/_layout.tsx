import { router, Stack } from "expo-router";
import { X } from "lucide-react-native";
import { useTranslations } from "use-intl";
import { largeTitleOptions } from "@/ui/navigation";
import { IconButton } from "@/ui/surfaces";

/**
 * Your account lives behind the avatar in every tab's header, not in a tab:
 * a sheet with its own stack. The root page closes the sheet; the pages
 * pushed from it have the system back.
 */
export default function AccountLayout() {
  const t = useTranslations("tabs");
  const tc = useTranslations("common");
  return (
    <Stack screenOptions={largeTitleOptions()}>
      <Stack.Screen
        name="index"
        options={{
          title: t("account"),
          headerRight: () => (
            <IconButton
              icon={X}
              label={tc("close")}
              variant="glass"
              onPress={() => router.back()}
            />
          ),
        }}
      />
    </Stack>
  );
}
