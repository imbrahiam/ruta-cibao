import { Navigation } from "lucide-react-native";
import { Alert, Linking, Platform } from "react-native";
import { useTranslations } from "use-intl";
import { PillButton } from "@/ui/button";
import { useToast } from "@/ui/toast";

export function useExternalDirections() {
  const t = useTranslations();
  const toast = useToast();

  return (point: { lat: number; lng: number }, name: string, title: string) => {
    const coordinates = `${point.lat},${point.lng}`;
    const google = `https://www.google.com/maps/dir/?api=1&destination=${coordinates}`;
    const failed = () =>
      toast.show({
        title: t("common.errorTitle"),
        body: t("directions.handoffFailed"),
        tone: "error",
      });
    const openGoogle = () => Linking.openURL(google).catch(failed);

    if (Platform.OS === "ios") {
      Alert.alert(title, undefined, [
        {
          text: t("directions.openMaps"),
          onPress: () =>
            void Linking.openURL(
              `https://maps.apple.com/?daddr=${coordinates}`,
            ).catch(failed),
        },
        { text: t("place.openGoogleMaps"), onPress: () => void openGoogle() },
        { text: t("common.cancel"), style: "cancel" },
      ]);
      return;
    }
    const query = encodeURIComponent(`${coordinates}(${name})`);
    void Linking.openURL(`geo:${coordinates}?q=${query}`).catch(openGoogle);
  };
}

export function ExternalDirectionsButton({
  point,
  name,
  label,
}: {
  point: { lat: number; lng: number };
  name: string;
  label: string;
}) {
  const open = useExternalDirections();
  return (
    <PillButton
      label={label}
      icon={Navigation}
      onPress={() => open(point, name, label)}
    />
  );
}
