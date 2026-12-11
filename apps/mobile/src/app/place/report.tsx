import { router, Stack, useLocalSearchParams } from "expo-router";
import { PlaceReportForm } from "@/features/places/place-report-form";
import { radius } from "@/ui/theme";

export default function ReportPlaceSheet() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  return (
    <>
      <Stack.Screen options={{ sheetCornerRadius: radius.panel }} />
      <PlaceReportForm placeId={placeId} onSent={() => router.back()} />
    </>
  );
}
