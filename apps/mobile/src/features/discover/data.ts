import { keepPreviousData, useQuery } from "@tanstack/react-query";
import { useMemo } from "react";
import { type ApiOutputs, api, orpc } from "@/lib/api";
import { API_ORIGIN } from "@/lib/config";
import { kindCovers, mergeCovers } from "./covers";

type BrowsedPlace = ApiOutputs["places"]["browse"]["items"][number];
export type DiscoverRoute = ApiOutputs["routes"]["browse"]["items"][number];
export type DiscoverCategory = ApiOutputs["places"]["categories"][number];

/** A place as the feed shows it: one picture address, already absolute. */
export type DiscoverPlace = {
  id: string;
  slug: string;
  name: string;
  imageUrl: string | null;
  categoryId: string;
  categoryName: string;
  categoryIcon: string;
  categoryColor: string;
  municipalityName: string;
};

export type ShelfId = "todo" | "eat" | "shop" | "stay" | "services";

type Shelf = {
  id: ShelfId;
  places: DiscoverPlace[];
  /** A picture per kind of place on the shelf, from one of its own places. */
  covers?: Record<string, string>;
};

/** Which kinds of place fill each shelf. Kinds with nothing published add nothing. */
const SHELF_KINDS: ReadonlyArray<readonly [ShelfId, readonly string[]]> = [
  ["todo", ["cultura", "parque", "balneario", "deporte", "religion"]],
  ["eat", ["comedor", "bar"]],
  ["shop", ["colmado", "farmacia", "ferreteria", "agro"]],
  ["stay", ["hospedaje"]],
  ["services", ["banco", "combustible", "salud", "taller", "transporte"]],
];

const SHELF_LIMIT = 12;
const KIND_LIMIT = 10;
const CATEGORY_LIMIT = 48;

function toPlace(item: BrowsedPlace): DiscoverPlace {
  const picture = item.thumbnailUrl ?? item.imageUrl;
  return {
    id: item.id,
    slug: item.slug,
    name: item.name,
    imageUrl: picture ? new URL(picture, `${API_ORIGIN}/`).href : null,
    categoryId: item.categoryId,
    categoryName: item.categoryName,
    categoryIcon: item.categoryIcon,
    categoryColor: item.categoryColor,
    municipalityName: item.municipalityName,
  };
}

/** One of each kind in turn, so a shelf is not ten of the same. */
function interleave<T>(lists: readonly (readonly T[])[]): T[] {
  const out: T[] = [];
  for (let index = 0; lists.some((list) => index < list.length); index++) {
    for (const list of lists) {
      const item = list[index];
      if (item !== undefined) out.push(item);
    }
  }
  return out;
}

/** Pictures lead: a card with a photo invites a visit more than a glyph does. */
function picturesFirst(places: DiscoverPlace[]): DiscoverPlace[] {
  return [
    ...places.filter((place) => place.imageUrl),
    ...places.filter((place) => !place.imageUrl),
  ];
}

async function browse(
  category: string,
  municipalityId: string | null,
  limit: number,
): Promise<DiscoverPlace[]> {
  const result = await api.places.browse({
    category,
    municipality: municipalityId ?? "",
    limit,
  });
  return result.items.map(toPlace);
}

type Shelves = {
  shelves: Shelf[];
  /** Some kinds failed to load and their shelves are thinner (or missing) for it. */
  partial: boolean;
};

/**
 * Every shelf in parallel. A kind that fails adds nothing, and the result says
 * so (`partial`); only when every request failed (no network) does the query
 * fail, so the screen can say so.
 */
async function loadShelves(municipalityId: string | null): Promise<Shelves> {
  let failures = 0;
  let requests = 0;
  let firstError: unknown;
  const shelves = await Promise.all(
    SHELF_KINDS.map(async ([id, kinds]) => {
      const found = await Promise.all(
        kinds.map(async (kind) => {
          requests++;
          try {
            return await browse(kind, municipalityId, KIND_LIMIT);
          } catch (error) {
            failures++;
            firstError ??= error;
            return [];
          }
        }),
      );
      return {
        id,
        places: picturesFirst(interleave(found)).slice(0, SHELF_LIMIT),
        covers: kindCovers(found.flat()),
      };
    }),
  );
  if (requests > 0 && failures === requests) throw firstError;
  return {
    shelves: shelves.filter((shelf) => shelf.places.length > 0),
    partial: failures > 0,
  };
}

/**
 * The feed: the town chips, the kinds of place, the eco routes and the
 * shelves. Routes are filtered here by town; places by the server. Everything
 * is cached, so coming back to the tab or to a town already seen is instant.
 */
export function useDiscoverFeed(municipalityId: string | null) {
  const towns = useQuery(orpc.municipalities.list.queryOptions());
  const categories = useQuery(orpc.places.categories.queryOptions());
  const routes = useQuery(
    orpc.routes.browse.queryOptions({ input: { limit: 100 } }),
  );
  const shelves = useQuery({
    queryKey: ["discover", "shelves", municipalityId ?? "all"],
    queryFn: () => loadShelves(municipalityId),
    // Switching town keeps the feed on screen until the new one arrives.
    placeholderData: keepPreviousData,
  });

  const allRoutes = routes.data?.items ?? [];
  const routeList = municipalityId
    ? allRoutes.filter((route) => route.municipalityId === municipalityId)
    : allRoutes;
  const shelfList = shelves.data?.shelves ?? [];
  const covers = useMemo(() => mergeCovers(shelfList), [shelfList]);
  // Offline with nothing cached a query waits (paused) instead of failing.
  const offline =
    (shelves.isPending && shelves.fetchStatus === "paused") ||
    (routes.isPending && routes.fetchStatus === "paused");
  // The kinds are part of the first screen: waiting for them keeps the tiles
  // from popping in later and pushing the shelves down.
  const loading =
    !offline &&
    (shelves.isPending ||
      routes.isPending ||
      (categories.isPending && categories.fetchStatus !== "paused"));
  const empty = routeList.length === 0 && shelfList.length === 0;

  return {
    towns: towns.data ?? [],
    categories: categories.data ?? [],
    routes: routeList,
    shelves: shelfList,
    /** A real photo for a kind of place: one of its own places in this town. */
    covers,
    loading,
    isEmpty: !loading && empty,
    /** Something showed, but a part of it failed to load. */
    partial:
      !loading &&
      !empty &&
      (Boolean(shelves.data?.partial) || shelves.isError || routes.isError),
    /** Nothing to show because the phone is offline and nothing was kept. */
    offline: offline && empty,
    /** Nothing to show and a call behind it failed: the feed itself is down. */
    error:
      !loading && empty
        ? (shelves.error ?? routes.error ?? categories.error)
        : null,
    refresh: async () => {
      await Promise.all([
        towns.refetch(),
        categories.refetch(),
        routes.refetch(),
        shelves.refetch(),
      ]);
    },
  };
}

/** Every place of one kind, pictures first. */
export function useCategoryPlaces(
  categoryId: string,
  municipalityId: string | null,
) {
  return useQuery({
    queryKey: ["discover", "category", categoryId, municipalityId ?? "all"],
    queryFn: async () =>
      picturesFirst(await browse(categoryId, municipalityId, CATEGORY_LIMIT)),
  });
}
