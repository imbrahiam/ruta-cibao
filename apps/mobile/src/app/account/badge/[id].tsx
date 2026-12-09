import { useLocalSearchParams } from "expo-router";
import { BadgeSheet } from "@/features/reputation/badge-sheet";
import type { BadgeId } from "@/ui/reputation";

export default function BadgeRoute() {
  const { id } = useLocalSearchParams<{ id: BadgeId }>();
  return <BadgeSheet id={id} />;
}
