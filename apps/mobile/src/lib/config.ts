import Constants from "expo-constants";

/**
 * Build-time public configuration. Values are baked into the signed build of
 * each variant; none of them is a secret.
 */
/** Origin of the Ruta Cibao API. The simulator reaches the host as localhost. */
export const API_ORIGIN = (
  process.env.EXPO_PUBLIC_API_ORIGIN ?? "http://localhost:3000"
).replace(/\/$/, "");

/** The URL scheme of the running variant (`rutacibao`, `rutacibao-dev`, …). */
export const APP_SCHEME = String(Constants.expoConfig?.scheme ?? "rutacibao");

/** What the server lists in `trustedOrigins` for this build: `<scheme>://`. */
export const APP_ORIGIN = `${APP_SCHEME}://`;

export const APP_VARIANT = String(
  Constants.expoConfig?.extra?.variant ?? "development",
);

/**
 * Basemap provider. Google unless the build opts into Apple Maps (iOS only),
 * which needs no key: see `features/map/basemap.ts`.
 */
export const MAP_PROVIDER: "google" | "apple" =
  process.env.EXPO_PUBLIC_MAP_PROVIDER === "apple" ? "apple" : "google";

/** The public web origin people share links to. */
const PUBLIC_ORIGIN = "https://rutacibao.app";

/**
 * Where share links point. Production and demo builds share their own origin,
 * so a link from the demo opens the demo; a development build points at the
 * public site because `localhost` means nothing to the person receiving it.
 */
export const SHARE_ORIGIN =
  APP_VARIANT === "production" || APP_VARIANT === "preview"
    ? API_ORIGIN
    : PUBLIC_ORIGIN;

/** Hosts whose `/s/...` and `/contributions` links this build opens. */
export const LINK_HOSTS: readonly string[] = [
  new URL(API_ORIGIN).host,
  new URL(PUBLIC_ORIGIN).host,
];
