import { appTargetHref } from "@ruta/shared/app-target";
import { useRootNavigationState } from "expo-router";
import { useEffect } from "react";
import { consumeLink, usePendingLink } from "@/lib/deep-links";
import { openTarget } from "@/lib/targets";

/**
 * Shows the pending link once the navigator exists, so a link that opened the
 * app cold waits for the tabs to mount. Mount once, inside the root layout.
 */
export function LinkRouter() {
  const link = usePendingLink();
  const navigation = useRootNavigationState();

  useEffect(() => {
    if (!link || !navigation?.key) return;
    consumeLink(link.id);
    openTarget(appTargetHref(link.target));
  }, [link, navigation?.key]);

  return null;
}
