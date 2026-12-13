import { StyleSheet, View } from "react-native";
import { ModelSlot } from "@/ui/category-model";
import { useCoverPhoto } from "@/ui/cover-photo";
import type { DiscoverPlace } from "./data";

/**
 * A place's picture filling its parent: its photo, and under it (while it
 * loads, when it fails, or when the place has none) its kind's model on the
 * kind's soft wash. A row's small slot; a card draws its own (`PlaceCard`).
 */
export function PlacePicture({ place }: { place: DiscoverPlace }) {
  const photo = useCoverPhoto(place.imageUrl);
  return (
    <View style={StyleSheet.absoluteFill}>
      <ModelSlot icon={place.categoryIcon} color={place.categoryColor} />
      {photo}
    </View>
  );
}
