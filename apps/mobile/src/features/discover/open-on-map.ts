import { appTargetHref } from "@ruta/shared/app-target";
import { router } from "expo-router";
import { acceptLink } from "@/lib/deep-links";

/**
 * Every card here ends on the map: the category page is cleared off the stack,
 * the Map tab comes forward and the pending link tells it what to open.
 */
function showOnMap(href: string) {
  acceptLink(href);
  if (router.canDismiss()) router.dismissAll();
  router.navigate("/");
}

export function openPlaceOnMap(slug: string) {
  showOnMap(appTargetHref({ kind: "place", ref: slug }));
}

export function openRouteOnMap(id: string) {
  showOnMap(appTargetHref({ kind: "route", ref: id }));
}
