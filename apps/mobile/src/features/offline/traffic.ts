import type { ApiOutputs } from "@ruta/contracts";
import { offlineCategories } from "./store";

/** Snapshot v1 already includes every active category kind, including traffic. */
export async function offlineTrafficCategories(): Promise<
  ApiOutputs["traffic"]["categories"]
> {
  return (await offlineCategories()).filter((item) => item.kind === "traffic");
}
