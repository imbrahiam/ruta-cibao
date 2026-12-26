import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { BRAND_COLORS } from "@ruta/shared/brand";
import es from "@ruta/shared/messages/es.json" with { type: "json" };
import type { ConfigContext, ExpoConfig } from "expo/config";
import {
  AndroidConfig,
  type ConfigPlugin,
  withDangerousMod,
  withEntitlementsPlist,
  withFinalizedMod,
  withXcodeProject,
} from "expo/config-plugins";

/**
 * One codebase, three installable variants that can live side by side on a
 * phone: a development client, the internal preview, and the store build.
 * Each has its own identifier and URL scheme. Development and production
 * keep their existing identifiers and schemes so builds with matching
 * signing credentials can update existing installs.
 */
const VARIANTS = {
  development: {
    name: "Ruta Cibao (dev)",
    identifier: "do.rutacibao.app.dev",
    scheme: "rutacibao-dev",
  },
  preview: {
    name: "Ruta Cibao (preview)",
    identifier: "do.rutacibao.app.preview",
    scheme: "rutacibao-preview",
  },
  production: {
    name: "Ruta Cibao",
    identifier: "do.rutacibao.app",
    scheme: "rutacibao",
  },
} as const;

type Variant = keyof typeof VARIANTS;

function variant(): Variant {
  const value = process.env.APP_VARIANT ?? "development";
  if (value in VARIANTS) return value as Variant;
  throw new Error(`APP_VARIANT must be one of ${Object.keys(VARIANTS)}`);
}

/** Permission prompts are user-facing text, so they come from the catalogue. */
const permissions = es.permissions;

/** What the app collects, and whether it is linked to the account (App Store privacy). */
const COLLECTED_DATA: [kind: string, linked: boolean][] = [
  ["PhoneNumber", true],
  ["EmailAddress", true],
  ["Name", true],
  ["PreciseLocation", false],
  ["PhotosorVideos", true],
  ["OtherUserContent", true],
];

/**
 * R8 rules for release builds. WorkManager (pulled in by expo-background-task
 * and react-native-maps) creates its Room database by reflection; without
 * these the minified APK crashes on launch with
 * `NoSuchMethodException: WorkDatabase_Impl.<init>`.
 */
const ANDROID_KEEP_RULES = `
-keep class androidx.work.impl.** { *; }
-keep class * extends androidx.room.RoomDatabase { <init>(); }
-keepclassmembers class * extends androidx.work.ListenableWorker { public <init>(...); }
-keep class androidx.work.WorkerParameters
-dontwarn androidx.room.paging.**
`;

/** Capabilities a free (personal) Apple team cannot sign. */
const withoutPersonalTeamEntitlements: ConfigPlugin = (config) =>
  withEntitlementsPlist(config, (mod) => {
    delete mod.modResults["aps-environment"];
    delete mod.modResults["com.apple.developer.associated-domains"];
    return mod;
  });

// Expo uses android.package for both values. "do" is a Java keyword, so use
// the original native namespace while keeping the installed application ID.
// System alerts, action sheets and share sheets take the app's accent: pine in
// light, mint in dark, instead of iOS blue.
const ACCENT_DARK = "#8ED5BA";
const withAccentColor: ConfigPlugin = (config) => {
  const rgb = (hex: string) => ({
    red: `0x${hex.slice(1, 3)}`,
    green: `0x${hex.slice(3, 5)}`,
    blue: `0x${hex.slice(5, 7)}`,
    alpha: "1.000",
  });
  const withAsset = withDangerousMod(config, [
    "ios",
    async (mod) => {
      const dir = join(
        mod.modRequest.platformProjectRoot,
        mod.modRequest.projectName ?? "",
        "Images.xcassets",
        "AccentColor.colorset",
      );
      await mkdir(dir, { recursive: true });
      await writeFile(
        join(dir, "Contents.json"),
        JSON.stringify(
          {
            colors: [
              {
                idiom: "universal",
                color: {
                  "color-space": "srgb",
                  components: rgb(BRAND_COLORS.pine),
                },
              },
              {
                idiom: "universal",
                appearances: [{ appearance: "luminosity", value: "dark" }],
                color: { "color-space": "srgb", components: rgb(ACCENT_DARK) },
              },
            ],
            info: { author: "xcode", version: 1 },
          },
          null,
          2,
        ),
      );
      return mod;
    },
  ]);
  return withXcodeProject(withAsset, (mod) => {
    const configurations = mod.modResults.pbxXCBuildConfigurationSection();
    for (const entry of Object.values(configurations)) {
      const settings = (entry as { buildSettings?: Record<string, string> })
        .buildSettings;
      if (settings?.PRODUCT_NAME)
        settings.ASSETCATALOG_COMPILER_GLOBAL_ACCENT_COLOR_NAME = "AccentColor";
    }
    return mod;
  });
};

const withAndroidNamespace: ConfigPlugin = (config) =>
  withFinalizedMod(config, [
    "android",
    async (mod) => {
      const { projectRoot } = mod.modRequest;
      const namespace = "rutacibao.android";
      const gradle = AndroidConfig.Paths.getAppBuildGradleFilePath(projectRoot);
      const manifestPath =
        await AndroidConfig.Paths.getAndroidManifestAsync(projectRoot);
      const manifest =
        await AndroidConfig.Manifest.readAndroidManifestAsync(manifestPath);
      const app = AndroidConfig.Manifest.getMainApplicationOrThrow(manifest);
      const activity =
        AndroidConfig.Manifest.getRunnableActivity(manifest) ??
        AndroidConfig.Manifest.getMainActivityOrThrow(manifest);
      app.$["android:name"] = `${namespace}.MainApplication`;
      activity.$["android:name"] = `${namespace}.MainActivity`;
      await Promise.all([
        AndroidConfig.Package.renamePackageOnDisk(
          { android: { package: namespace } },
          projectRoot,
        ),
        writeFile(
          gradle,
          (await readFile(gradle, "utf8"))
            .replace(/^(\s*namespace\s+).+$/m, `$1'${namespace}'`)
            // Keep AGP's local debug keystore so native dev installs can upgrade.
            .replace(/^[ \t]*storeFile file\('debug\.keystore'\)\r?\n/m, ""),
        ),
        AndroidConfig.Manifest.writeAndroidManifestAsync(
          manifestPath,
          manifest,
        ),
      ]);
      return mod;
    },
  ]);

/** Whether a build talks to an API on this machine (through `adb reverse`). */
export function usesLocalhost(origin: string | undefined): boolean {
  if (!origin || !URL.canParse(origin)) return false;
  const { protocol, hostname } = new URL(origin);
  return protocol === "http:" && hostname === "localhost";
}

/**
 * Android blocks plain HTTP in release builds. A release build made to test
 * against a local API may use it, for localhost only. The files live in the
 * release source set, and any other origin removes them, so a public build
 * made from the same native project never keeps the exception.
 */
export async function writeReleaseCleartextRule(
  platformRoot: string,
  origin: string | undefined,
): Promise<void> {
  const release = join(platformRoot, "app/src/release");
  const manifest = join(release, "AndroidManifest.xml");
  const rule = join(release, "res/xml/network_security_config.xml");
  if (!usesLocalhost(origin)) {
    await Promise.all([
      rm(manifest, { force: true }),
      rm(rule, { force: true }),
    ]);
    return;
  }
  await mkdir(join(release, "res/xml"), { recursive: true });
  await Promise.all([
    writeFile(
      manifest,
      `<manifest xmlns:android="http://schemas.android.com/apk/res/android">
  <application android:networkSecurityConfig="@xml/network_security_config"/>
</manifest>
`,
    ),
    writeFile(
      rule,
      `<?xml version="1.0" encoding="utf-8"?>
<network-security-config>
  <domain-config cleartextTrafficPermitted="true">
    <domain includeSubdomains="false">localhost</domain>
  </domain-config>
</network-security-config>
`,
    ),
  ]);
}

const withReleaseCleartextRule: ConfigPlugin = (config) =>
  withDangerousMod(config, [
    "android",
    async (mod) => {
      await writeReleaseCleartextRule(
        mod.modRequest.platformProjectRoot,
        process.env.EXPO_PUBLIC_API_ORIGIN,
      );
      return mod;
    },
  ]);

/**
 * The host whose `/s/...` and `/contributions` links open the app: the build's
 * own API origin when it is public https. A development build points at
 * localhost and claims no web links.
 */
function linkHost(variantName: Variant): string | null {
  if (variantName === "development") return null;
  try {
    const url = new URL(
      process.env.EXPO_PUBLIC_API_ORIGIN ?? "https://rutacibao.app",
    );
    return url.protocol === "https:" ? url.host : null;
  } catch {
    return null;
  }
}

export default ({ config }: ConfigContext): ExpoConfig => {
  const variantName = variant();
  const current = VARIANTS[variantName];
  const host = linkHost(variantName);
  const provider =
    process.env.EXPO_PUBLIC_MAP_PROVIDER === "apple" ? "apple" : "google";

  // A build that points at localhost, or draws a keyless Google map, installs
  // and signs without complaint and is useless in the field. Fail the build
  // instead, where the person who can fix it is already looking.
  if (current === VARIANTS.production) {
    const origin = process.env.EXPO_PUBLIC_API_ORIGIN;
    if (!origin?.startsWith("https://")) {
      throw new Error(
        "Production builds require EXPO_PUBLIC_API_ORIGIN set to the public https origin.",
      );
    }
  }
  if (
    provider === "apple" &&
    current.identifier === VARIANTS.production.identifier
  ) {
    // Apple Maps is iOS-only; an Android build with it would render nothing.
    if (process.env.EXPO_OS === "android") {
      throw new Error("EXPO_PUBLIC_MAP_PROVIDER=apple is iOS-only.");
    }
  }
  if (provider === "google" && !process.env.GOOGLE_MAPS_MOBILE_API_KEY) {
    throw new Error(
      "Google Maps needs GOOGLE_MAPS_MOBILE_API_KEY at build time, or set EXPO_PUBLIC_MAP_PROVIDER=apple on iOS.",
    );
  }

  const expo: ExpoConfig = {
    ...config,
    name: current.name,
    slug: "ruta-cibao",
    primaryColor: BRAND_COLORS.pine,
    version: "0.1.0",
    orientation: "portrait",
    icon: "./assets/images/icon.png",
    scheme: current.scheme,
    userInterfaceStyle: "automatic",
    backgroundColor: "#FAFAF7",
    ios: {
      bundleIdentifier: current.identifier,
      // The signing team for local device builds; EAS supplies its own.
      ...(process.env.APPLE_TEAM_ID
        ? { appleTeamId: process.env.APPLE_TEAM_ID }
        : {}),
      supportsTablet: false,
      config: { usesNonExemptEncryption: false },
      // Universal links need the web to serve `/.well-known/apple-app-site-association`.
      ...(host ? { associatedDomains: [`applinks:${host}`] } : {}),
      privacyManifests: {
        NSPrivacyTracking: false,
        NSPrivacyTrackingDomains: [],
        NSPrivacyAccessedAPITypes: [
          {
            NSPrivacyAccessedAPIType:
              "NSPrivacyAccessedAPICategoryUserDefaults",
            NSPrivacyAccessedAPITypeReasons: ["CA92.1"],
          },
        ],
        NSPrivacyCollectedDataTypes: COLLECTED_DATA.map(([kind, linked]) => ({
          NSPrivacyCollectedDataType: `NSPrivacyCollectedDataType${kind}`,
          NSPrivacyCollectedDataTypeLinked: linked,
          NSPrivacyCollectedDataTypeTracking: false,
          NSPrivacyCollectedDataTypePurposes: [
            "NSPrivacyCollectedDataTypePurposeAppFunctionality",
          ],
        })),
      },
      infoPlist: {
        CFBundleDevelopmentRegion: "es",
        // `remote-notification` wakes the app for pushes; `processing` lets
        // the outbox send while the app is closed.
        UIBackgroundModes: ["remote-notification", "processing"],
        NSAppTransportSecurity: { NSAllowsLocalNetworking: true },
        CADisableMinimumFrameDurationOnPhone: true,
        NSLocationWhenInUseUsageDescription: permissions.location,
        NSCameraUsageDescription: permissions.camera,
        NSPhotoLibraryUsageDescription: permissions.photos,
        NSContactsUsageDescription: permissions.contacts,
      },
    },
    android: {
      package: current.identifier,
      adaptiveIcon: {
        backgroundColor: BRAND_COLORS.pine,
        foregroundImage: "./assets/images/android-icon-foreground.png",
        monochromeImage: "./assets/images/android-icon-monochrome.png",
      },
      // So a restored backup never brings a session back to another phone.
      allowBackup: false,
      // Firebase config for FCM, from an env path (an EAS file variable); the
      // real file is never committed. Without it the build installs fine and
      // push is simply unavailable. One file lists every variant's package.
      ...(process.env.GOOGLE_SERVICES_JSON
        ? { googleServicesFile: process.env.GOOGLE_SERVICES_JSON }
        : {}),
      permissions: [
        "android.permission.INTERNET",
        "android.permission.ACCESS_NETWORK_STATE",
        "android.permission.POST_NOTIFICATIONS",
        "android.permission.ACCESS_COARSE_LOCATION",
        "android.permission.ACCESS_FINE_LOCATION",
        "android.permission.READ_CONTACTS",
        "android.permission.CAMERA",
      ],
      // The app only reads contacts, to pick people to invite.
      blockedPermissions: ["android.permission.WRITE_CONTACTS"],
      // Verified app links need the web to serve `/.well-known/assetlinks.json`.
      ...(host
        ? {
            intentFilters: [
              {
                action: "VIEW",
                autoVerify: true,
                data: [
                  { scheme: "https", host, pathPrefix: "/s/" },
                  { scheme: "https", host, path: "/contributions" },
                ],
                category: ["BROWSABLE", "DEFAULT"],
              },
            ],
          }
        : {}),
      predictiveBackGestureEnabled: true,
    },
    plugins: [
      "expo-router",
      "expo-localization",
      "expo-secure-store",
      ["expo-sqlite", { useSQLCipher: true }],
      [
        "react-native-maps",
        {
          // Client-visible by design; restrict it to the app bundle ids and the
          // Maps SDKs in Google Cloud.
          iosGoogleMapsApiKey: process.env.GOOGLE_MAPS_MOBILE_API_KEY,
          androidGoogleMapsApiKey: process.env.GOOGLE_MAPS_MOBILE_API_KEY,
        },
      ],
      ["expo-location", { locationWhenInUsePermission: permissions.location }],
      [
        "expo-image-picker",
        {
          photosPermission: permissions.photos,
          cameraPermission: permissions.camera,
          microphonePermission: false,
        },
      ],
      ["expo-contacts", { contactsPermission: permissions.contacts }],
      [
        "expo-notifications",
        {
          color: BRAND_COLORS.pine,
          // The channel the server's FCM payload names (`channel_id`).
          defaultChannel: "notifications",
          enableBackgroundRemoteNotifications: true,
          // Development builds register with the APNs sandbox.
          mode: variantName === "development" ? "development" : "production",
        },
      ],
      "expo-background-task",
      [
        "expo-build-properties",
        {
          ios: { deploymentTarget: "16.4" },
          android: { extraProguardRules: ANDROID_KEEP_RULES },
        },
      ],
      [
        "expo-splash-screen",
        {
          image: "./assets/images/splash-icon.png",
          imageWidth: 96,
          backgroundColor: BRAND_COLORS.pine,
          dark: {
            image: "./assets/images/splash-icon.png",
            backgroundColor: BRAND_COLORS.pine,
          },
        },
      ],
    ],
    experiments: {
      typedRoutes: true,
      reactCompiler: true,
    },
    extra: {
      ...config.extra,
      variant: variant(),
      eas: {
        ...config.extra?.eas,
        ...(process.env.EXPO_PUBLIC_EAS_PROJECT_ID
          ? { projectId: process.env.EXPO_PUBLIC_EAS_PROJECT_ID }
          : {}),
      },
    },
  };
  // A free (personal) Apple team cannot sign the Push Notifications or
  // Associated Domains capabilities, so a local device build on one drops
  // them; push and universal links stay unavailable on that build.
  const nativeConfig = withAccentColor(
    withReleaseCleartextRule(withAndroidNamespace(expo)),
  );
  return process.env.APPLE_PERSONAL_TEAM === "1"
    ? withoutPersonalTeamEntitlements(nativeConfig)
    : nativeConfig;
};
