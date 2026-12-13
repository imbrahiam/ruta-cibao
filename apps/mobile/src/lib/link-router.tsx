import { appTargetHref } from "@ruta/shared/app-target";
import { useRootNavigationState } from "expo-router";
import { useEffect } from "react";
import { consumeLink, usePendingLink } from "@/lib/deep-links";
import { openTarget, revealMap } from "@/lib/targets";

/**
 * Shows the pending link once the navigator exists, so a link that opened the
 * app cold waits for the tabs to mount. A place, trail or road report is left
 * pending for the map, which opens it when it comes forward. Mount once,
 * inside the root layout.
 */
export function LinkRouter() {
  const link = usePendingLink();
  const navigation = useRootNavigationState();

  useEffect(() => {
    if (!link || !navigation?.key) return;
    const { kind } = link.target;
    if (kind === "place" || kind === "route" || kind === "traffic") {
      // The map reads the pending link itself and consumes it once shown:
      // handing it over again from here would open the same thing twice.
      revealMap();
      return;
    }
    consumeLink(link.id);
    openTarget(appTargetHref(link.target));
  }, [link, navigation?.key]);

  return null;
}
