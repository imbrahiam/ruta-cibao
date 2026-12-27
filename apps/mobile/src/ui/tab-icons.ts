import type { ImageSourcePropType } from "react-native";
import type { IconName } from "./icon-names";

/** The tabs' icons, drawn as images only on Android (see `tab-icons.android.ts`). */
export type TabIconName = Extract<
  IconName,
  "map" | "compass" | "messages" | "stack"
>;
export type TabIconSource = {
  default: ImageSourcePropType;
  selected: ImageSourcePropType;
};

export function useTabIconSource(_name: TabIconName): TabIconSource | null {
  return null;
}
