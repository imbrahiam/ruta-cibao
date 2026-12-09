import { Compass } from "lucide-react-native";
import { View } from "react-native";
import { useTranslations } from "use-intl";
import { BrandHeader } from "@/ui/brand-header";
import { StateView } from "@/ui/states";
import { useTheme } from "@/ui/theme";

/** Placeholder: the Descubrir feed (shelves, routes, category pages) replaces the empty state. */
export default function DiscoverScreen() {
  const t = useTranslations("discover");
  const { colors } = useTheme();
  return (
    <View style={{ flex: 1, backgroundColor: colors.background }}>
      <BrandHeader title={t("title")} />
      <StateView icon={Compass} title={t("empty")} body={t("emptyBody")} />
    </View>
  );
}
