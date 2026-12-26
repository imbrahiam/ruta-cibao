/**
 * The whole contest demo on this machine, on Windows or macOS.
 *
 *   bun run demo              database, storage, all data, web and worker
 *   bun run demo:seed         again before presenting: live traffic reports
 *   bun run demo:stop         stop it (`--volumes` also erases its data)
 *
 * Needs Bun, Node 24, Docker and `bun install`. Local services only: the
 * settings are in `.env.demo` (created on the first run) and `demo-env.ts`
 * refuses any other host. Web and worker keep running in the background, with
 * their logs and process ids under `.tooling/demo/`. Re-running is safe.
 */
import { spawn } from "node:child_process";
import { closeSync, mkdirSync, openSync } from "node:fs";
import { rm } from "node:fs/promises";
import { connect } from "node:net";
import path from "node:path";
import {
  assertLocal,
  DEMO_ENV_FILE,
  demoEnv,
  type Env,
  newDemoEnvFile,
  parseEnv,
} from "./demo-env";

const root = path.resolve(import.meta.dir, "../..");
const web = path.join(root, "apps/web");
const state = path.join(root, ".tooling/demo");
const windows = process.platform === "win32";
const PROJECT = "ruta-demo";

async function loadEnv(): Promise<Env> {
  const example = await Bun.file(path.join(root, ".env.example")).text();
  const file = Bun.file(path.join(root, DEMO_ENV_FILE));
  if (!(await file.exists())) {
    await Bun.write(file, newDemoEnvFile(example));
    console.log(`wrote ${DEMO_ENV_FILE}`);
  }
  const env = demoEnv(example, await file.text());
  assertLocal({
    ...env,
    DATABASE_URL: process.env.DATABASE_URL ?? env.DATABASE_URL,
    S3_ENDPOINT: process.env.S3_ENDPOINT ?? env.S3_ENDPOINT,
  });
  return env;
}

/** The example's variables replace whatever this process inherited. */
function childEnv(env: Env): Record<string, string | undefined> {
  return { ...process.env, ...env };
}

function run(env: Env, command: string[], cwd = root): void {
  const { exitCode } = Bun.spawnSync(command, {
    cwd,
    env: childEnv(env),
    stdio: ["ignore", "inherit", "inherit"],
  });
  if (exitCode !== 0) {
    throw new Error(`failed (${exitCode}): ${command.join(" ")}`);
  }
}

function step(env: Env, script: string, ...args: string[]): void {
  console.log(`\n== ${path.basename(script)} ${args.join(" ")}`);
  run(env, [process.execPath, "run", path.join(root, script), ...args]);
}

function compose(env: Env, ...args: string[]): void {
  run(env, [
    "docker",
    "compose",
    "-p",
    PROJECT,
    "--env-file",
    DEMO_ENV_FILE,
    "-f",
    "infra/docker-compose.yml",
    ...args,
  ]);
}

// -- web and worker ---------------------------------------------------------

type Service = "web" | "worker";

const pidFile = (name: Service) => path.join(state, `${name}.pid`);
const logFile = (name: Service) => path.join(state, `${name}.log`);

function commandLine(pid: number): string {
  const command = windows
    ? [
        "powershell",
        "-NoProfile",
        "-Command",
        `(Get-CimInstance Win32_Process -Filter 'ProcessId=${pid}').CommandLine`,
      ]
    : ["ps", "-p", String(pid), "-o", "command="];
  return Bun.spawnSync(command).stdout.toString();
}

/** The recorded process, only if it is still one this checkout started. */
async function runningPid(name: Service): Promise<number | null> {
  const file = Bun.file(pidFile(name));
  if (!(await file.exists())) return null;
  const pid = Number(await file.text());
  if (!Number.isInteger(pid) || pid <= 0) return null;
  const normalize = (text: string) => text.replaceAll("\\", "/").toLowerCase();
  const script =
    name === "web"
      ? "node_modules/next/dist/bin/next"
      : "scripts/ops/worker.ts";
  return normalize(commandLine(pid)).includes(
    normalize(path.join(root, script)),
  )
    ? pid
    : null;
}

function portTaken(port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host: "127.0.0.1" });
    socket.once("connect", () => {
      socket.destroy();
      resolve(true);
    });
    socket.once("error", () => resolve(false));
  });
}

async function start(
  env: Env,
  name: Service,
  command: string[],
  cwd: string,
): Promise<void> {
  const existing = await runningPid(name);
  if (existing) {
    console.log(`${name} already running (pid ${existing})`);
    return;
  }
  const port = Number(new URL(env.APP_URL ?? "").port);
  if (name === "web" && (await portTaken(port))) {
    throw new Error(
      `port ${port} is in use by something this checkout did not start`,
    );
  }
  const [program = "", ...args] = command;
  const log = openSync(logFile(name), "w");
  const child = spawn(program, args, {
    cwd,
    env: childEnv(env),
    detached: true,
    windowsHide: true,
    stdio: ["ignore", log, log],
  });
  child.unref();
  closeSync(log);
  if (!child.pid) throw new Error(`could not start ${name}`);
  await Bun.write(pidFile(name), String(child.pid));
  console.log(`${name} started (pid ${child.pid}), log ${logFile(name)}`);
}

async function waitForWeb(origin: string): Promise<void> {
  const deadline = Date.now() + 240_000;
  while (Date.now() < deadline) {
    try {
      const response = await fetch(`${origin}/api/ready`, {
        signal: AbortSignal.timeout(60_000),
      });
      if (response.ok) return;
    } catch {
      // expected: the server is still compiling
    }
    await Bun.sleep(2_000);
  }
  throw new Error(`the web server did not become ready; see ${logFile("web")}`);
}

async function startServices(env: Env): Promise<void> {
  mkdirSync(state, { recursive: true });
  const node = Bun.which("node");
  if (!node) throw new Error("Node 24 is required on PATH");
  const url = new URL(env.APP_URL ?? "");
  const next = path.join(root, "node_modules/next/dist/bin/next");
  await start(
    env,
    "web",
    [node, next, "dev", "-p", url.port, "-H", "127.0.0.1"],
    web,
  );
  await start(
    env,
    "worker",
    [process.execPath, "run", path.join(root, "scripts/ops/worker.ts")],
    root,
  );
  await waitForWeb(url.origin);
}

async function stopServices(): Promise<void> {
  for (const name of ["web", "worker"] as const) {
    const pid = await runningPid(name);
    if (pid) {
      if (windows) Bun.spawnSync(["taskkill", "/pid", `${pid}`, "/t", "/f"]);
      else process.kill(-pid, "SIGTERM");
      console.log(`${name} stopped (pid ${pid})`);
    }
    await rm(pidFile(name), { force: true });
  }
}

// -- commands ---------------------------------------------------------------

function seedDemo(env: Env): void {
  step(env, "scripts/db/seed-demo.ts", "--rebuild-reports");
}

function setUp(env: Env): void {
  compose(env, "up", "-d", "--wait", "postgres", "storage");
  console.log("\n== migrations");
  run(env, [process.execPath, "run", "src/db/migrate.ts"], web);
  step(
    {
      ...env,
      AWS_ACCESS_KEY_ID: env.S3_ACCESS_KEY_ID ?? "",
      AWS_SECRET_ACCESS_KEY: env.S3_SECRET_ACCESS_KEY ?? "",
      AWS_DEFAULT_REGION: env.S3_REGION ?? "",
      AWS_ENDPOINT_URL: env.S3_ENDPOINT ?? "",
      CORS_ORIGIN: env.STORAGE_CORS_ORIGIN ?? "*",
    },
    "scripts/ops/init-storage.ts",
  );
  step(env, "scripts/db/seed.ts");
  step(env, "scripts/db/import-boundaries.ts");
  step(env, "scripts/db/import-osm-content.ts");
  step(env, "scripts/db/import-overture-places.ts");
  step(env, "scripts/db/import-roads.ts");
  // Publish routes as the seeded admin before building the weekly figures.
  const staff = Bun.spawnSync(
    [process.execPath, "run", "scripts/db/seed-demo.ts", "--people-only"],
    { cwd: root, env: childEnv(env), stderr: "inherit" },
  );
  const staffId = staff.stdout.toString().trim();
  if (staff.exitCode !== 0 || !staffId) throw new Error("no demo admin found");
  step(
    env,
    "scripts/db/import-landmark-routes.ts",
    `--staff-user-id=${staffId}`,
  );
  step(env, "scripts/db/import-osm-route.ts", `--staff-user-id=${staffId}`);
  seedDemo(env);
}

async function finish(env: Env): Promise<void> {
  await startServices(env);
  step(env, "scripts/ops/demo-data.ts");
  const { port } = new URL(env.APP_URL ?? "");
  const storage = new URL(env.S3_ENDPOINT ?? "").port;
  console.log(`
demo ready
  web and API   ${env.APP_URL}   (API reference /api/docs, staff desk /admin)
  sign in       +18095550101 (admin) to +18095550130, code = LOCAL_DEMO_OTP in ${path.join(root, DEMO_ENV_FILE)}
  Android       adb reverse tcp:${port} tcp:${port}
                adb reverse tcp:${storage} tcp:${storage}
                app built with EXPO_PUBLIC_API_ORIGIN=${env.APP_URL}
  before presenting   bun run demo:seed
  stop                bun run demo:stop`);
}

async function main(): Promise<void> {
  const [command = "up", ...flags] = process.argv.slice(2);
  if (command === "stop") {
    await stopServices();
    const example = await Bun.file(path.join(root, ".env.example")).text();
    const file = Bun.file(path.join(root, DEMO_ENV_FILE));
    if (!(await file.exists())) return;
    // Stopping needs no loopback check: it only addresses this Compose project.
    const env = { ...parseEnv(example), ...parseEnv(await file.text()) };
    compose(env, ...(flags.includes("--volumes") ? ["down", "-v"] : ["stop"]));
    return;
  }
  if (command !== "up" && command !== "seed") {
    throw new Error(`unknown command ${command}; use up, seed or stop`);
  }
  const env = await loadEnv();
  if (command === "up") {
    setUp(env);
  } else {
    compose(env, "up", "-d", "--wait", "postgres", "storage");
    seedDemo(env);
  }
  await finish(env);
}

main().catch((error: unknown) => {
  console.error(error instanceof Error ? error.message : error);
  process.exit(1);
});
