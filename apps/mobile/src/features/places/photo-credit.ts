import type { PhotoAttribution } from "@ruta/contracts";
import { useTranslations } from "use-intl";

/** What a place carries about who took its photos; every field optional. */
type Credited = {
  imageUrl?: string | null;
  imageAttribution?: PhotoAttribution | null;
  thumbnailUrl?: string | null;
  thumbnailSource?: "app" | "google" | null;
  thumbnailCredit?: PhotoAttribution | null;
  /** The older Google credit, a bare author name. */
  thumbnailAttribution?: string | null;
  photoAttributions?: Record<string, PhotoAttribution>;
};

/**
 * Who to credit for one of a place's photos, by the stored URL it was shown
 * from. Neighbours' own photos need no credit and get none.
 */
export function photoCreditOf(
  place: Credited | null | undefined,
  url: string,
): PhotoAttribution | null {
  if (!place) return null;
  const listed = place.photoAttributions?.[url];
  if (listed) return listed;
  if (url === place.imageUrl && place.imageAttribution)
    return place.imageAttribution;
  if (url === place.thumbnailUrl) {
    if (place.thumbnailCredit) return place.thumbnailCredit;
    if (place.thumbnailSource === "google")
      return {
        source: "google",
        author: place.thumbnailAttribution ?? "",
        license: null,
        sourceUrl: null,
      };
  }
  return null;
}

/**
 * A credit as one short line: "Foto: {author}, {license}", or the author
 * alone for Google. The photo viewer keeps the full credit and its source.
 */
export function useCreditLine() {
  const t = useTranslations("place");
  return (credit: PhotoAttribution | null): string | null => {
    if (!credit) return null;
    const author = credit.author.trim();
    if (credit.source === "commons")
      return t("creditShort", { author, license: credit.license ?? "none" });
    return author
      ? t("creditShort", { author, license: "none" })
      : t("credit.googleAnonymous");
  };
}
