import type { IconName } from "@/ui/icon";
import { PIN_TONES } from "@/ui/theme";
import type { ShelfId } from "./data";

/** Each Descubrir section's glyph and colour, shared by the feed and its skeleton so titles never jump. */
export const SECTION_LOOK = {
  categories: { icon: "layoutGrid", tone: PIN_TONES.slate },
  routes: { icon: "trail", tone: PIN_TONES.trail },
} as const satisfies Record<string, { icon: IconName; tone: string }>;

export const SHELF_LOOK: Record<ShelfId, { icon: IconName; tone: string }> = {
  todo: { icon: "binoculars", tone: PIN_TONES.ochre },
  eat: { icon: "utensils", tone: PIN_TONES.clay },
  shop: { icon: "shoppingBasket", tone: PIN_TONES.moss },
  stay: { icon: "bedDouble", tone: PIN_TONES.sky },
  services: { icon: "wrench", tone: PIN_TONES.slate },
};
