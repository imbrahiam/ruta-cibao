import { File, Paths } from "expo-file-system";
import { type AppearanceChoice, applyAppearance } from "@/ui/theme";

/**
 * Whether the person follows the system or forces light or dark, kept in the
 * app's documents so it survives restarts. `applyAppearance` overrides the
 * app's colour scheme and re-renders everything that reads the theme.
 */
const file = new File(Paths.document, "appearance.json");

function isChoice(value: unknown): value is AppearanceChoice {
  return value === "system" || value === "light" || value === "dark";
}

/** Reads the saved choice and applies it; call once before the first render. */
export async function loadAppearance(): Promise<void> {
  let choice: AppearanceChoice = "system";
  try {
    if (file.exists) {
      const saved = JSON.parse(await file.text())?.appearance;
      if (isChoice(saved)) choice = saved;
    }
  } catch {
    // expected: an unreadable file falls back to following the system.
  }
  applyAppearance(choice);
}

export function setAppearance(choice: AppearanceChoice): void {
  applyAppearance(choice);
  try {
    file.writeSync(JSON.stringify({ appearance: choice }));
  } catch {
    // expected: the switch applies for this session without persisting.
  }
}
