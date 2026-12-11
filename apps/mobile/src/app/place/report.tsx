import { router, useLocalSearchParams } from "expo-router";
import { PlaceReportForm } from "@/features/places/place-report-form";

export default function ReportPlaceSheet() {
  const { placeId } = useLocalSearchParams<{ placeId: string }>();
  return <PlaceReportForm placeId={placeId} onSent={() => router.back()} />;
}
