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

**Android emulator (Windows, macOS or Linux)**

Start the local demo stack with `bun run demo` at the repo root (API on port
3300, photos on 3302). Then:

```bash
cd apps/mobile
bun run android:dev
```

The command creates and starts the `ruta_pixel` emulator (Pixel 9, Spanish,
Santo Domingo time) as `emulator-5582`, builds and installs the development
client if it is missing, forwards the API, storage and Metro ports with
`adb reverse`, starts Metro on port 8082 and opens the app. Run it again to
continue: the client is only built once.

| Option | Use |
| --- | --- |
| `--build-only` | Rebuild and install the client, then exit. Use it after changing native dependencies or config plugins. |
| `--headless` | Start the emulator without a window. |
| `--origin <url>` | Another API, `http://localhost:3300` by default. |

It needs JDK 21 and an Android SDK in `ANDROID_HOME` or Android Studio's
default folder, with these packages:

```bash
sdkmanager platform-tools emulator "platforms;android-37.0" "build-tools;37.0.0" "ndk;27.1.12297006" "cmake;3.31.6" "system-images;android-36;google_apis;x86_64"
```

On an Apple silicon Mac, use the `arm64-v8a` system image. Both Google APIs
and Google Play images work.

`adb` commands for this emulator always take `-s emulator-5582`, because
another project may be running its own emulator on the same machine.

### Long paths on Windows

React Native's native modules produce object files with paths over 260
characters, and a git worktree adds more. The `ninja` bundled with CMake 3.22,
Gradle's default, fails on them. The Android commands above write the newest
installed CMake (3.31 or later, whose `ninja` accepts long paths) to the
generated `android/local.properties`. Windows must have long paths enabled
(`LongPathsEnabled`, which Git for Windows and Python also offer to turn on).

Don't build from a `subst` drive: React Native's codegen stops with "this and
base files have different roots", because Node resolves modules to the real
path. A junction gives Node the same two paths.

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

## Local Android demo APK

```bash
cd apps/mobile
bun run android:apk
bun run android:apk --origin http://localhost:3300
```

For a local preview, forward both ports on the running emulator after each boot:

```bash
adb -s emulator-5582 reverse tcp:3300 tcp:3300
adb -s emulator-5582 reverse tcp:3302 tcp:3302
```

The first APK command makes the APK for people, against
`https://demo.rutacibao.app`. The second is for testing on the emulator with
the local demo stack. Both build the preview variant, which installs beside the
production app, for `arm64-v8a` and `x86_64`, and write it to
`apps/mobile/build/` (or `--out <folder>`).

The APK is signed with this machine's own Android debug keystore, so one built
elsewhere does not update it: uninstall first. Set
`GOOGLE_MAPS_MOBILE_API_KEY` before building; without it the app works but
the basemap is blank. Only a build whose origin is `http://localhost` may use
plain HTTP, and only to `localhost`.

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
