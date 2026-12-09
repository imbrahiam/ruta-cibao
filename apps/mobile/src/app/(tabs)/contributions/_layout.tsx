import { Stack } from "expo-router";

/** Aportes draws its own brand header, so the stack has no system bar. */
export default function ContributionsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
