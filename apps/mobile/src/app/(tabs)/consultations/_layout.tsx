import { Stack } from "expo-router";

/** Consultas draws its own brand header, so the stack has no system bar. */
export default function ConsultationsLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
