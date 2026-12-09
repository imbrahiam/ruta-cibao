import { redirectSystemLink } from "@/lib/deep-links";

/** Every link the system opens goes through the pending-link store first. */
export function redirectSystemPath({
  path,
}: {
  path: string;
  initial: boolean;
}) {
  return redirectSystemLink(path);
}
