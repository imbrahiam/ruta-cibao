import type { StyleProp, ViewStyle } from "react-native";
import { useFormatter, useTranslations } from "use-intl";
import { Notice } from "@/ui/states";

/**
 * The screen is showing the copy kept on the phone, not a fresh answer. The
 * timestamp belongs to the snapshot, not the failed request.
 */
export function SavedCopyNotice({
  date,
  fill,
  floating,
  style,
}: {
  date?: string;
  /** `paper3` on a sheet. */
  fill?: "card" | "paper3" | "none";
  /** Over the map. */
  floating?: boolean;
  style?: StyleProp<ViewStyle>;
}) {
  const t = useTranslations("offline");
  const format = useFormatter();
  if (!date) return null;
  return (
    <Notice
      icon="cloudOff"
      tone="offline"
      body={t("savedCopyNotice", {
        date: format.dateTime(new Date(date), { dateStyle: "medium" }),
      })}
      fill={fill}
      floating={floating}
      live="polite"
      style={style}
    />
  );
}
