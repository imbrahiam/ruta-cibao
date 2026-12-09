import { type AppTarget, appTargetHref } from "@ruta/shared/app-target";
import { SHARE_ORIGIN } from "./config";

/**
 * The public web page for something in the app, `https://<origin>/s/<kind>/<slug>`
 * (percent-encoded). Native shares this page, never plain text.
 */
export function shareUrl(target: AppTarget): string {
  return `${SHARE_ORIGIN}${appTargetHref(target)}`;
}
