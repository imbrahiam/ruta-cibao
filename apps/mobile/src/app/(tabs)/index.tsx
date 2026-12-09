import { Stack } from "expo-router";
import { MapScreen } from "@/features/map/map-screen";

export default function MapTab() {
  return (
    <>
      <Stack.Screen options={{ headerShown: false }} />
      <MapScreen />
    </>
  );
}
