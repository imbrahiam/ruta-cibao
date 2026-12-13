type Pictured = { categoryId: string; imageUrl: string | null };

/** A picture per kind of place: the first photo found among its own places. */
export function kindCovers(
  places: readonly Pictured[],
): Record<string, string> {
  const covers: Record<string, string> = {};
  for (const place of places) {
    if (place.imageUrl) covers[place.categoryId] ??= place.imageUrl;
  }
  return covers;
}

/**
 * Every shelf's pictures as one lookup by kind. A shelf kept from before
 * pictures were recorded has none and adds nothing.
 */
export function mergeCovers(
  shelves: readonly { covers?: Record<string, string> }[],
): ReadonlyMap<string, string> {
  const byKind = new Map<string, string>();
  for (const shelf of shelves) {
    for (const [kind, picture] of Object.entries(shelf.covers ?? {})) {
      if (!byKind.has(kind)) byKind.set(kind, picture);
    }
  }
  return byKind;
}
