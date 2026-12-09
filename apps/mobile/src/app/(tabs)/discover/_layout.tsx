import { Stack } from "expo-router";
import { largeTitleOptions } from "@/ui/navigation";

/**
 * Descubrir draws its own brand header, so its root has no system bar. A
 * category page is pushed with the system large title and its back swipe.
 */
export default function DiscoverLayout() {
  return (
    <Stack screenOptions={{ headerShown: false }}>
      <Stack.Screen
        name="[category]"
        options={{ headerShown: true, ...largeTitleOptions() }}
      />
    </Stack>
  );
}
