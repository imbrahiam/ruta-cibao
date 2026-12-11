# Mobile app

`apps/mobile` is the resident app for iOS and Android. It uses Expo SDK 58.1,
React Native 0.88 and Expo Router. The map uses `react-native-maps` with React
views for markers. Google Maps is the default on both platforms, with Apple
Maps available on iOS.

The app calls the typed oRPC API from `@ruta/contracts`. Better Auth keeps the
session cookie in Expo SecureStore. Session requests send an `Origin` header
in the form `<scheme>://`, which the server checks against its trusted origins.
The offline snapshot and contribution outbox use SQLCipher via `expo-sqlite`.
The app retries queued contributions with their original request IDs.
`expo-notifications` obtains device tokens for direct APNs and FCM delivery
through the API.

## Words we use

One word per thing, in every screen, toast and notification. Strings live in
`packages/shared/messages/es.json`; reuse the existing key instead of writing a
new phrase.

| Thing | Word |
| --- | --- |
| Where updates about your contributions and cases arrive (the bell) | Notificaciones |
| A traffic or road-condition post | Reporte de la vía; the action is Reportar la vía |
| Consultation statuses | Recibida, En revisión, Respondida, Resuelta, No procede |
| Moderation of your contribution | Esperando revisión |
| Contributions still in progress | En curso |
| Supporting a consultation | Apoyar, Apoyada |
| The municipality's answer | Respuesta del ayuntamiento |
| A traffic post that is no longer shown | Vencido (status); "Se quita a las {time}" for its end |
| Business owner claims | Dueños de negocio |
| Text length | letras, never "caracteres" |
| New items in the inbox | Nuevas |
| A neighbour's reply on a post | Comentar |
| The municipality's reply to a consultation | Responder |
| Re-checking a staff session | Confirma que eres tú |
| Where place data comes from | Datos de lugares |
| Map credit | Mapas de Apple on iOS, Google Maps elsewhere (never Mapbox) |

## Variants

The bundle ID on iOS and package ID on Android match for each variant.
[App configuration](../apps/mobile/app.config.ts) · [EAS profiles](../apps/mobile/eas.json)

| Variant | Bundle ID / package ID | URL scheme | EAS profile |
| --- | --- | --- | --- |
| Development (dev) | `do.rutacibao.app.dev` | `rutacibao-dev` | `development` |
| Preview | `do.rutacibao.app.preview` | `rutacibao-preview` | `demo`, `demo-simulator` |
| Production | `do.rutacibao.app` | `rutacibao` | `production` |

Local builds default to development. The EAS demo profiles target
`https://demo.rutacibao.app`. The production profile targets
`https://rutacibao.app` and increments build numbers through EAS.

## Run locally

Install dependencies with `bun install` at the repo root and start the API
as described in the [README](../README.md#run-it-locally). Install Xcode with
an iOS simulator runtime, or Android Studio with a Google Play emulator image.
Set the relevant configuration below before running either platform command.

**iOS simulator**

```bash
cd apps/mobile
bun ios
```

**Android emulator**

```bash
cd apps/mobile
bun android
```

The iOS simulator reaches the local API at `http://localhost:3000`. For an
Android Studio emulator, use `http://10.0.2.2:3000` as the API origin. Once the
development client is installed, run `bun start` from the mobile workspace
to restart Metro. Rebuild after changing native dependencies or config
plugins.

## Build configuration

Set these in your shell for local builds or in the build environment for CI
and EAS.

| Name | Purpose |
| --- | --- |
| `APP_VARIANT` | Selects the app identity and scheme. EAS profiles set it. |
| `EXPO_PUBLIC_API_ORIGIN` | API base origin. Production builds require HTTPS. |
| `GOOGLE_MAPS_MOBILE_API_KEY` | Required when using Google Maps. Restrict the key to the app identities and Maps SDK for the platform. |
| `EXPO_PUBLIC_MAP_PROVIDER` | Selects the basemap. Use Google on Android and Google or Apple on iOS. |
| `GOOGLE_SERVICES_JSON` | Path to the Firebase config file covering the Android package IDs you build. Android device push needs this file. |
| `APPLE_TEAM_ID` | Apple signing team for iOS. |
| `APPLE_PERSONAL_TEAM` | Enables the personal-team build option, which removes push and associated-domain entitlements for local device signing. |
| `EXPO_PUBLIC_EAS_PROJECT_ID` | EAS project ID when supplied by the build environment. |

For native push, configure the matching APNs or FCM provider on the server.
See [Deployment](DEPLOYMENT.md) and [Operations](OPERATIONS.md#mobile-builds-and-push).

## EAS builds

Run from the Expo workspace after linking it to an EAS project and setting up
signing credentials for the profile you use.

```bash
cd apps/mobile
bunx eas-cli build --platform ios --profile demo-simulator
bunx eas-cli build --platform ios --profile demo
bunx eas-cli build --platform ios --profile production
bunx eas-cli build --platform android --profile production
```

Use the simulator artifact on iOS Simulator or install a signed internal demo
build on a registered iPhone. The production Android EAS profile builds the
store artifact. Use the GitHub workflow below for the APK linked from the site.

## Android APK release

The [Android workflow](../.github/workflows/android.yml) runs on
`android-v*` tags or manually with a **production** or **demo** target. It runs
Expo prebuild, uses Gradle to assemble and sign the release APK, and uploads it
to a fixed GitHub release.

- **Production** uses the origin in `NEXT_PUBLIC_APP_URL` and publishes
  `ruta-cibao.apk` to `android-latest`.
- **Demo** targets `https://demo.rutacibao.app` and publishes
  `ruta-cibao-demo.apk` to `android-demo`. It shares the production package
  ID and signing key, so it replaces a production installation.

The workflow reads `ANDROID_GOOGLE_MAPS_KEY`, `GOOGLE_SERVICES_JSON`,
`ANDROID_KEYSTORE_B64` and `ANDROID_KEYSTORE_PASSWORD` from GitHub Actions
secrets. In GitHub, the Firebase secret contains the JSON. The workflow writes
it to a temporary file and passes the path to Expo.

## Maestro

The [Maestro flows](../apps/mobile/e2e/flows) target `do.rutacibao.app.dev`.
Use a development client connected to a development API so Better Auth trusts
the dev scheme. Start the phone sign-in flow signed out after completing
onboarding. Provide the test account's phone and OTP in `PHONE` and `CODE`.

For the photo flow, start signed in with no pending place suggestion and seed
the iOS simulator photo library with a fixture. Its photo picker step uses an
iOS coordinate.

```bash
maestro test -e PHONE="${PHONE}" -e CODE="${CODE}" apps/mobile/e2e/flows/sign-in-phone.yaml
maestro test -e NAME="Mirador de prueba" apps/mobile/e2e/flows/submit-place-photo.yaml
```
