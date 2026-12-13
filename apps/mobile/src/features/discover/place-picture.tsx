import { StyleSheet, View } from "react-native";
import { PhotoFallback, useCoverPhoto } from "@/ui/cover-photo";
import { categoryIcon } from "@/ui/icon";
import type { DiscoverPlace } from "./data";

/**
 * A place's picture filling its parent: its photo, shimmering while it
 * loads, or (when the place has none, or it failed) its category's symbol on
 * a quiet neutral surface. A row's small slot; a card draws its own
 * (`PlaceCard`).
 */
export function PlacePicture({ place }: { place: DiscoverPlace }) {
  const photo = useCoverPhoto(place.imageUrl, { shimmer: true });
  return (
    <View style={StyleSheet.absoluteFill}>
      {photo ?? (
        <PhotoFallback
          icon={categoryIcon(place.categoryIcon)}
          color={place.categoryColor}
        />
      )}
    </View>
  );
}
