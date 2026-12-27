import { router, useLocalSearchParams } from "expo-router";
import { useEffect } from "react";
import { View } from "react-native";
import { acceptLink } from "@/lib/deep-links";
import { openTarget } from "@/lib/targets";
import { useTheme } from "@/ui/theme";

/**
 * Shared links (`rutacibao://s/place/…`, `https://…/s/place/…`) land here and
 * leave at once. The route enters and leaves without animation (root layout),
 * so all that can show for a frame is the page colour: no slide, no content.
 */
export default function SharedTarget() {
  const { kind, ref } = useLocalSearchParams<{ kind: string; ref: string }>();
  const { colors } = useTheme();

  useEffect(() => {
    const href = `/s/${kind}/${encodeURIComponent(ref)}`;
    if (
      (kind === "place" || kind === "route" || kind === "traffic") &&
      acceptLink(href)
    ) {
      if (router.canDismiss()) router.dismissTo("/");
      else router.replace("/");
    } else if (!openTarget(href, { replace: true })) {
      router.replace("/");
    }
  }, [kind, ref]);

  return <View style={{ flex: 1, backgroundColor: colors.page }} />;
}
