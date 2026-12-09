import { Stack } from "expo-router";

/** Descubrir draws its own brand header, so the stack has no system bar. */
export default function DiscoverLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
