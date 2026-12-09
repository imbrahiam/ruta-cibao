import { router, useLocalSearchParams } from "expo-router";
import { ScrollView } from "react-native";
import { useTranslations } from "use-intl";
import { PlaceReportForm } from "@/features/places/place-report-form";
import { SheetHeader } from "@/ui/sheet-header";
import { space, useTheme } from "@/ui/theme";

export default function ReportPlaceSheet() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  const t = useTranslations("place");
  const { colors } = useTheme();
  return (
    <ScrollView
      style={{ backgroundColor: colors.background }}
      contentContainerStyle={{ padding: space.md, gap: space.md }}
      keyboardShouldPersistTaps="handled"
    >
      <SheetHeader title={t("reportTitle")} />
      <PlaceReportForm placeId={placeId} onSent={() => router.back()} />
    </ScrollView>
  );
}
