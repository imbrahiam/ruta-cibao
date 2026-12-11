import type { PhotoAttribution } from "@ruta/contracts";
import { sql } from "drizzle-orm";
import { placePhotos, places } from "@/db/schema";
import { imageUrl } from "@/lib/storage";

/** Seeded images and published app photographs always take precedence. */
export const appThumbnailKey = sql<string | null>`coalesce(${places.imageUrl}, (
  select ${placePhotos.storageKey} from ${placePhotos}
  where ${placePhotos.placeId} = ${places.id} and ${placePhotos.status} = 'published'
  order by ${placePhotos.createdAt}, ${placePhotos.id} limit 1
))`;

/** The credit that goes with whichever object `appThumbnailKey` picked. */
export const appThumbnailCredit = sql<PhotoAttribution | null>`case
  when ${places.imageUrl} is not null then ${places.imageAttribution}
  else (
    select ${placePhotos.attribution} from ${placePhotos}
    where ${placePhotos.placeId} = ${places.id} and ${placePhotos.status} = 'published'
    order by ${placePhotos.createdAt}, ${placePhotos.id} limit 1
  )
end`;

export const thumbnailSelection = {
  appThumbnailKey,
  appThumbnailCredit,
  googlePlaceId: places.googlePlaceId,
};

export async function placeThumbnail(place: {
  id: string;
  appThumbnailKey: string | null;
  appThumbnailCredit?: PhotoAttribution | null;
  googlePlaceId: string | null;
}): Promise<{
  thumbnailUrl: string | null;
  thumbnailSource: "app" | "google" | null;
  thumbnailCredit: PhotoAttribution | null;
}> {
  if (place.appThumbnailKey) {
    const key = place.appThumbnailKey;
    return {
      thumbnailUrl: /^https?:\/\//.test(key)
        ? key
        : await imageUrl(key, { width: 480, height: 480 }),
      thumbnailSource: "app",
      thumbnailCredit: place.appThumbnailCredit ?? null,
    };
  }
  return place.googlePlaceId
    ? {
        thumbnailUrl: `/api/places/${place.id}/thumbnail`,
        thumbnailSource: "google",
        thumbnailCredit: {
          source: "google",
          author: "Google Maps",
          license: null,
          sourceUrl: null,
        },
      }
    : { thumbnailUrl: null, thumbnailSource: null, thumbnailCredit: null };
}
