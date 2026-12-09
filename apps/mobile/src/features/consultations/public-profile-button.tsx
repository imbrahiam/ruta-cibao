import { router } from "expo-router";
import type { ReactNode } from "react";
import { useTranslations } from "use-intl";
import { PressableScale } from "@/ui/pressable";

/**
 * An author's face or name opens their public profile sheet, which shows the
 * avatar and name only. Disabled when there is no name to show.
 */
export function PublicProfileButton({
  id,
  name,
  image,
  children,
}: {
  /** Any stable id of what the person wrote (a case or a comment). */
  id: string;
  name: string | null | undefined;
  image?: string | null;
  children: ReactNode;
}) {
  const t = useTranslations("account");
  const label = (name ?? "").trim();
  return (
    <PressableScale
      disabled={!label}
      haptic="selection"
      accessibilityRole="button"
      accessibilityLabel={label ? `${t("profile")}, ${label}` : t("profile")}
      onPress={() =>
        router.push({
          pathname: "/person/[id]",
          params: { id, name: label, ...(image ? { image } : {}) },
        })
      }
    >
      {children}
    </PressableScale>
  );
}
