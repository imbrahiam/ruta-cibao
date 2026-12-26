/**
 * The environment of the local demo (`scripts/ops/demo.ts`).
 *
 * It lives in `.env.demo`, built from `.env.example` the first time. Every
 * variable the example names is set for the child processes, empty included,
 * so nothing from a developer's own `.env` (which Bun loads by itself) can
 * reach the demo.
 */
import { randomBytes, randomInt } from "node:crypto";

export const DEMO_ENV_FILE = ".env.demo";

const LOOPBACK = new Set(["localhost", "127.0.0.1", "[::1]"]);

/** The demo sends nothing: no SMS, email, push or paid map call. */
const PROVIDER_KEYS = [
  "TWILIO_ACCOUNT_SID",
  "TWILIO_AUTH_TOKEN",
  "TWILIO_VERIFY_SERVICE_SID",
  "RESEND_API_KEY",
  "APNS_KEY_ID",
  "APNS_TEAM_ID",
  "APNS_PRIVATE_KEY",
  "APNS_TOPIC",
  "FCM_PROJECT_ID",
  "FCM_CLIENT_EMAIL",
  "FCM_PRIVATE_KEY",
  "GOOGLE_MAPS_SERVER_API_KEY",
] as const;

export type Env = Record<string, string>;

/** `KEY=value` lines; comments and blank lines are skipped. */
export function parseEnv(text: string): Env {
  const values: Env = {};
  for (const line of text.split(/\r?\n/)) {
    const match = /^([A-Z][A-Z0-9_]*)=(.*)$/.exec(line.trim());
    if (match?.[1] !== undefined) values[match[1]] = match[2] ?? "";
  }
  return values;
}

const WEB = "http://localhost:3300";

/** The first `.env.demo`: `.env.example` with local ports and throwaway secrets. */
export function newDemoEnvFile(example: string): string {
  const phones = Array.from(
    { length: 30 },
    (_, index) => `+1809555${String(101 + index).padStart(4, "0")}`,
  );
  const overrides: Env = {
    APP_URL: WEB,
    NEXT_PUBLIC_APP_URL: WEB,
    BETTER_AUTH_URL: WEB,
    DATABASE_URL: "postgresql://ruta:ruta@localhost:3301/ruta_cibao",
    POSTGRES_PORT: "3301",
    STORAGE_PORT: "3302",
    S3_ENDPOINT: "http://localhost:3302",
    BETTER_AUTH_SECRET: randomBytes(32).toString("base64"),
    APP_ENCRYPTION_KEY: randomBytes(32).toString("hex"),
    LOCAL_DEMO_OTP: String(randomInt(1_000_000)).padStart(6, "0"),
    LOCAL_DEMO_PHONES: phones.join(","),
    APNS_ENVIRONMENT: "sandbox",
  };
  const body = example
    .replace(/\r\n/g, "\n")
    .split("\n")
    .slice(1)
    .map((line) => {
      const key = /^([A-Z][A-Z0-9_]*)=/.exec(line)?.[1];
      return key && key in overrides ? `${key}=${overrides[key]}` : line;
    })
    .join("\n");
  return `# Local demo only, written by \`bun run demo\`. Throwaway secrets; not tracked.\n${body}`;
}

/** What the demo's processes run with: the file over the example's defaults. */
export function demoEnv(example: string, file: string): Env {
  const env: Env = { ...parseEnv(example), ...parseEnv(file) };
  for (const key of PROVIDER_KEYS) env[key] = "";
  assertLocal(env);
  return env;
}

/** Refuses anything that is not on this machine: the demo writes invented data. */
export function assertLocal(env: Record<string, unknown>): void {
  for (const name of ["APP_URL", "DATABASE_URL", "S3_ENDPOINT"]) {
    let url: URL;
    try {
      url = new URL(String(env[name] ?? ""));
    } catch {
      throw new Error(
        `${name} is missing or not a URL; the demo will not run.`,
      );
    }
    // Postgres URLs can name another host in the query string.
    const redirected = ["host", "hostaddr"].some((key) =>
      url.searchParams.has(key),
    );
    if (!LOOPBACK.has(url.hostname) || redirected) {
      throw new Error(
        `${name} does not point at this machine; the demo only runs against local services.`,
      );
    }
  }
}

/** Read an existing demo or use the exact settings written on the first run. */
export async function loadDemoEnv(
  example: string,
  filename: string,
): Promise<Env> {
  const file = Bun.file(filename);
  if (await file.exists()) return demoEnv(example, await file.text());
  const settings = newDemoEnvFile(example);
  await Bun.write(filename, settings);
  return demoEnv(example, settings);
}
