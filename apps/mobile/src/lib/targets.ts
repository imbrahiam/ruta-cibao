import { parseAppTarget } from "@ruta/shared/app-target";
import { type Href, router } from "expo-router";
import { focusOnMap } from "@/features/map/focus";

/** "Mis aportes", on the Aportes tab. */
const CONTRIBUTIONS = "/contributions" as Href;

/** Whether the app has a screen for a canonical link (`/s/place/…`). */
export function canOpenTarget(href: string | null | undefined): boolean {
  if (!href) return false;
  const target = parseAppTarget(href);
  return target !== null;
}

/**
 * Brings the map tab forward. From a link screen on the root stack: drop it
 * and reveal the tabs underneath (or the tabs alone, if the link opened the
 * app cold and nothing is beneath). From inside the tabs: switch to the map
 * tab. A pushed screen (Notificaciones, a link screen) is popped rather than
 * stacking a second copy of the tabs on top of it.
 */
export function revealMap({ replace = false }: { replace?: boolean } = {}) {
  if (router.canDismiss()) router.dismissTo("/");
  else if (replace) router.replace("/");
  else router.navigate("/");
}

/**
 * Opens a canonical link (`/s/place/presa-de-moncion`) where it lives in the
 * app. Places, trails and traffic reports open as sheets on the map, so the
 * map tab is brought forward with the thing selected. Returns false
 * when the app has nowhere to show it.
 */
export function openTarget(
  href: string | null | undefined,
  { replace = false }: { replace?: boolean } = {},
): boolean {
  if (!href) return false;
  const target = parseAppTarget(href);
  if (!target) return false;

  let route: Href;
  switch (target.kind) {
    case "place":
    case "route":
    case "traffic":
      focusOnMap(target.kind, target.ref);
      revealMap({ replace });
      return true;
    case "report":
      route = { pathname: "/staff/report/[id]", params: { id: target.ref } };
      break;
    case "consultation":
      route = `/consultation/${target.ref}`;
      break;
    case "contributions":
      // "Mis aportes" on the Aportes tab, where a review's outcome lives.
      // Pop back to the tabs (from Notificaciones or a link screen) rather
      // than stacking another copy; a cold link has nothing beneath it.
      if (replace && !router.canDismiss()) router.replace(CONTRIBUTIONS);
      else router.dismissTo(CONTRIBUTIONS);
      return true;
  }
  if (replace) router.replace(route);
  else router.push(route);
  return true;
}
