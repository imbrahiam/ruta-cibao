/**
 * Android builds for a local machine, on Windows, macOS and Linux.
 *
 *   bun run android:dev   emulator + development client + Metro
 *   bun run android:apk   installable release APK of the preview variant
 *
 * See docs/MOBILE.md for the options.
 */
import { copyFile, mkdir, readdir, writeFile } from "node:fs/promises";
import { homedir } from "node:os";
import path from "node:path";
import { parseArgs } from "node:util";

const PROJECT = path.join(import.meta.dirname, "..");
const NATIVE = path.join(PROJECT, "android");
const WINDOWS = process.platform === "win32";

const AVD = "ruta_pixel";
const EMULATOR_PORT = 5582;
const SERIAL = `emulator-${EMULATOR_PORT}`;
const EMULATOR_ABI = process.arch === "arm64" ? "arm64-v8a" : "x86_64";

const METRO_PORT = 8082;
/** `bun run demo` at the repo root serves the API and the photos here. */
const LOCAL_ORIGIN = "http://localhost:3300";
const LOCAL_STORAGE_PORT = 3302;
const DEMO_ORIGIN = "https://demo.rutacibao.app";

const DEV_PACKAGE = "do.rutacibao.app.dev";
const DEV_SCHEME = "rutacibao-dev";

const SDK =
  process.env.ANDROID_HOME ??
  process.env.ANDROID_SDK_ROOT ??
  path.join(
    homedir(),
    WINDOWS
      ? "AppData/Local/Android/Sdk"
      : process.platform === "darwin"
        ? "Library/Android/sdk"
        : "Android/Sdk",
  );
const EXE = WINDOWS ? ".exe" : "";
const BAT = WINDOWS ? ".bat" : "";
const ADB = path.join(SDK, `platform-tools/adb${EXE}`);

type Environment = Record<string, string | undefined>;

async function run(
  command: string[],
  options: { cwd?: string; env?: Environment; stdin?: Blob } = {},
): Promise<void> {
  const child = Bun.spawn(command, {
    cwd: options.cwd ?? PROJECT,
    env: options.env ?? process.env,
    stdin: options.stdin ?? "ignore",
    stdout: "inherit",
    stderr: "inherit",
  });
  const code = await child.exited;
  if (code !== 0) throw new Error(`${command.join(" ")} exited with ${code}`);
}

/** Always names our emulator: another project may be running its own. */
async function adb(...args: string[]): Promise<string> {
  const child = Bun.spawn([ADB, "-s", SERIAL, ...args], {
    stdout: "pipe",
    stderr: "pipe",
  });
  const [out, error, code] = await Promise.all([
    new Response(child.stdout).text(),
    new Response(child.stderr).text(),
    child.exited,
  ]);
  if (code !== 0) throw new Error(`adb ${args.join(" ")}: ${error || out}`);
  return out.trim();
}

async function waitFor(
  what: string,
  seconds: number,
  ready: () => Promise<boolean>,
): Promise<void> {
  const deadline = Date.now() + seconds * 1000;
  while (Date.now() < deadline) {
    if (await ready().catch(() => false)) return;
    await Bun.sleep(1000);
  }
  throw new Error(`${what} was not ready after ${seconds} seconds.`);
}

/**
 * Object paths of the native modules pass Windows' 260 characters. The ninja
 * that comes with CMake 3.22, Gradle's default, stops there; the one from
 * CMake 3.31 on does not.
 */
async function windowsCmake(): Promise<string> {
  const root = path.join(SDK, "cmake");
  const installed = await readdir(root).catch((): string[] => []);
  const usable = installed
    .filter((version) => Bun.semver.satisfies(version, ">=3.31.0"))
    .sort(Bun.semver.order)
    .at(-1);
  if (usable) return path.join(root, usable);
  throw new Error(
    'Windows builds need CMake 3.31 or later. Run sdkmanager "cmake;3.31.6".',
  );
}

/**
 * Local builds are signed with this machine's debug keystore. Gradle does not
 * create it for a signing configuration the project declares, as Expo's does.
 */
async function ensureDebugKeystore(): Promise<void> {
  const file = path.join(homedir(), ".android/debug.keystore");
  if (await Bun.file(file).exists()) return;
  await mkdir(path.dirname(file), { recursive: true });
  const keytool = process.env.JAVA_HOME
    ? path.join(process.env.JAVA_HOME, `bin/keytool${EXE}`)
    : "keytool";
  await run([
    keytool,
    "-genkeypair",
    ...["-keystore", file, "-storepass", "android", "-keypass", "android"],
    ...[
      "-alias",
      "androiddebugkey",
      "-dname",
      "CN=Android Debug,O=Android,C=US",
    ],
    ...["-keyalg", "RSA", "-keysize", "2048", "-validity", "10950"],
  ]);
}

function buildEnvironment(variant: string, origin: string): Environment {
  if (!process.env.GOOGLE_MAPS_MOBILE_API_KEY) {
    console.warn(
      "GOOGLE_MAPS_MOBILE_API_KEY is not set: this build shows a blank basemap.",
    );
  }
  return {
    ...process.env,
    ANDROID_HOME: SDK,
    APP_VARIANT: variant,
    EXPO_NO_DOTENV: "1",
    EXPO_PUBLIC_API_ORIGIN: origin,
    GOOGLE_MAPS_MOBILE_API_KEY:
      process.env.GOOGLE_MAPS_MOBILE_API_KEY || "missing-local-key",
  };
}

async function gradle(
  task: string,
  abis: string,
  env: Environment,
): Promise<void> {
  await ensureDebugKeystore();
  // A clean native project: values of the previous variant never leak into this one.
  await run(
    [
      process.execPath,
      "x",
      "expo",
      "prebuild",
      "--platform",
      "android",
      "--no-install",
      "--clean",
    ],
    { env: { ...env, CI: "1" } },
  );
  if (WINDOWS) {
    const cmake = (await windowsCmake()).replaceAll("\\", "/");
    await writeFile(
      path.join(NATIVE, "local.properties"),
      `cmake.dir=${cmake.replace(":", "\\:")}\n`,
    );
  }
  await run(
    [
      path.join(NATIVE, `gradlew${BAT}`),
      task,
      `-PreactNativeArchitectures=${abis}`,
      `-PreactNativeDevServerPort=${METRO_PORT}`,
      "--console=plain",
    ],
    { cwd: NATIVE, env },
  );
}

export async function systemImage(sdk: string, abi: string): Promise<string> {
  for (const tag of ["google_apis", "google_apis_playstore"]) {
    const parts = ["system-images", "android-36", tag, abi];
    if (await Bun.file(path.join(sdk, ...parts, "system.img")).exists())
      return parts.join(";");
  }
  throw new Error(
    `Install an Android 36 Google APIs or Google Play system image for ${abi}.`,
  );
}

export function checkAvd(response: string): void {
  // Windows adb answers "ruta_pixel\r\r\nOK": the name keeps a stray return.
  const name = response.split("\n")[0]?.trim();
  if (name !== AVD) throw new Error(`${SERIAL} is ${name}, expected ${AVD}.`);
}

async function startEmulator(headless: boolean): Promise<void> {
  const booted = async () =>
    (await adb("shell", "getprop", "sys.boot_completed")) === "1";
  if (await booted().catch(() => false)) return;

  const emulator = path.join(SDK, `emulator/emulator${EXE}`);
  const avds = await Bun.$`${emulator} -list-avds`.text();
  if (!avds.split("\n").some((line) => line.trim() === AVD)) {
    await run(
      [
        path.join(SDK, `cmdline-tools/latest/bin/avdmanager${BAT}`),
        "create",
        "avd",
        "--name",
        AVD,
        "--package",
        await systemImage(SDK, EMULATOR_ABI),
        "--device",
        "pixel_9",
      ],
      { stdin: new Blob(["no\n"]) },
    );
  }
  Bun.spawn(
    [
      emulator,
      "-avd",
      AVD,
      "-port",
      String(EMULATOR_PORT),
      "-cores",
      "4",
      "-memory",
      "4096",
      "-change-locale",
      "es-DO",
      "-timezone",
      "America/Santo_Domingo",
      "-no-audio",
      "-no-snapshot",
      ...(headless ? ["-no-window"] : []),
    ],
    {
      stdin: "ignore",
      stdout: "ignore",
      stderr: "ignore",
      detached: true,
    },
  ).unref();
  await waitFor("The emulator", 240, booted);
}

async function dev(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      origin: { type: "string", default: LOCAL_ORIGIN },
      headless: { type: "boolean", default: false },
      "build-only": { type: "boolean", default: false },
    },
  });
  const env = buildEnvironment("development", values.origin);
  const build = () => gradle(":app:assembleDebug", EMULATOR_ABI, env);
  // The emulator needs its own share of the processor, so a rebuild goes first.
  if (values["build-only"]) await build();
  await startEmulator(values.headless);

  checkAvd(await adb("emu", "avd", "name"));
  const packages = await adb("shell", "pm", "list", "packages", DEV_PACKAGE);
  const installed = packages.split(/\r?\n/).includes(`package:${DEV_PACKAGE}`);
  if (!installed && !values["build-only"]) await build();
  if (!installed || values["build-only"]) {
    await adb(
      "install",
      "-r",
      path.join(NATIVE, "app/build/outputs/apk/debug/app-debug.apk"),
    );
    console.log(`Installed ${DEV_PACKAGE} on ${SERIAL}.`);
  }
  if (values["build-only"]) return;

  // The phone's localhost is the emulator itself; send these ports to this machine.
  const { hostname, port } = new URL(values.origin);
  const ports = [METRO_PORT];
  if (hostname === "localhost") ports.push(Number(port), LOCAL_STORAGE_PORT);
  for (const each of ports) await adb("reverse", `tcp:${each}`, `tcp:${each}`);

  const metro = Bun.spawn(
    [
      process.execPath,
      "x",
      "expo",
      "start",
      "--dev-client",
      "--localhost",
      "--port",
      String(METRO_PORT),
    ],
    {
      cwd: PROJECT,
      env,
      stdin: "inherit",
      stdout: "inherit",
      stderr: "inherit",
    },
  );
  const url = `http://localhost:${METRO_PORT}`;
  try {
    await Promise.race([
      waitFor("Metro", 120, async () => (await fetch(`${url}/status`)).ok),
      metro.exited.then((code) => {
        throw new Error(`Metro exited with ${code}.`);
      }),
    ]);
    await adb(
      "shell",
      "am",
      "start",
      "-a",
      "android.intent.action.VIEW",
      "-d",
      `${DEV_SCHEME}://expo-development-client/?url=${encodeURIComponent(url)}`,
      DEV_PACKAGE,
    );
  } catch (error) {
    metro.kill();
    throw error;
  }
  process.exitCode = await metro.exited;
}

async function apk(args: string[]): Promise<void> {
  const { values } = parseArgs({
    args,
    options: {
      origin: { type: "string", default: DEMO_ORIGIN },
      out: { type: "string", default: path.join(PROJECT, "build") },
    },
  });
  const { hostname } = new URL(values.origin);
  // The template signs release builds with this machine's own debug keystore.
  await gradle(
    ":app:assembleRelease",
    "arm64-v8a,x86_64",
    buildEnvironment("preview", values.origin),
  );
  await mkdir(values.out, { recursive: true });
  const file = path.resolve(values.out, `ruta-cibao-preview-${hostname}.apk`);
  await copyFile(
    path.join(NATIVE, "app/build/outputs/apk/release/app-release.apk"),
    file,
  );
  const megabytes = (Bun.file(file).size / 1024 / 1024).toFixed(1);
  console.log(`${file} (${megabytes} MB) uses ${values.origin}`);
}

if (import.meta.main) {
  const [task, ...rest] = process.argv.slice(2);
  if (task === "dev") await dev(rest);
  else if (task === "apk") await apk(rest);
  else throw new Error("Usage: bun scripts/android.ts <dev | apk> [options]");
}
