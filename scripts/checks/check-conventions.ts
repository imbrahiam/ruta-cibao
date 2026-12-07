/**
 * Fails when a convention of the working agreement is broken.
 *
 * These used to be sentences in an instructions file. Each one is now decided
 * here or by Biome (`biome.json`: kebab-case file names, layer imports), so a
 * contributor learns the rule from the failure instead of from prose:
 *
 *   - every `@orpc/*` package is pinned to one exact 2.x version;
 *   - `/api/rpc` exports no GET handler (cross-site safety);
 *   - JSX carries no user-facing copy; it comes from the catalogue;
 *   - bun is the only package manager (one lockfile, `bun.lock`);
 *   - migrations are forward-only: one on the base branch is never edited;
 *   - every migration file is in the Drizzle journal, and the reverse.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import {
  exportsGet,
  hardcodedCopy,
  type Manifest,
  orpcPinProblems,
  rewrittenMigrations,
} from "./convention-rules";

const root = path.resolve(import.meta.dir, "../..");
const problems: string[] = [];

async function read(relative: string): Promise<string> {
  return readFile(path.join(root, relative), "utf8");
}

function git(...args: string[]): { ok: boolean; out: string } {
  const run = Bun.spawnSync(["git", ...args], {
    cwd: root,
    stdout: "pipe",
    stderr: "pipe",
  });
  return { ok: run.exitCode === 0, out: run.stdout.toString() };
}

const tracked = git("ls-files").out.split("\n").filter(Boolean);

// oRPC pin.
const manifests: Manifest[] = [];
for (const file of tracked.filter((name) => name.endsWith("package.json"))) {
  manifests.push({ file, ...JSON.parse(await read(file)) });
}
problems.push(...orpcPinProblems(manifests));

// The RPC surface refuses GET.
const rpcRoute = "apps/web/src/app/api/rpc/[[...rest]]/route.ts";
if (exportsGet(await read(rpcRoute))) {
  problems.push(
    `${rpcRoute} exports GET; a procedure reachable by GET is reachable cross-site`,
  );
}

// UI copy comes from packages/shared/messages/es.json.
// Vendored shadcn primitives still carry these; new copy anywhere fails.
const KNOWN_COPY = new Set([
  "apps/web/src/components/ui/breadcrumb.tsx breadcrumb",
  "apps/web/src/components/ui/breadcrumb.tsx More",
  "apps/web/src/components/ui/dialog.tsx Cerrar",
  "apps/web/src/components/ui/sheet.tsx Cerrar",
  "apps/web/src/components/ui/sidebar.tsx Sidebar",
  "apps/web/src/components/ui/sidebar.tsx Displays the mobile sidebar.",
  "apps/web/src/components/ui/sidebar.tsx Alternar menú",
]);
for (const file of tracked.filter((name) =>
  /^apps\/web\/src\/.*\.tsx$/.test(name),
)) {
  for (const { line, text } of hardcodedCopy(await read(file), file)) {
    if (KNOWN_COPY.has(`${file} ${text}`)) continue;
    problems.push(
      `${file}:${line} hardcodes "${text.slice(0, 60)}"; add it to packages/shared/messages/es.json and read it with next-intl`,
    );
  }
}

// One package manager.
for (const file of tracked) {
  if (/(^|\/)(package-lock\.json|yarn\.lock|pnpm-lock\.yaml)$/.test(file)) {
    problems.push(`${file} is a foreign lockfile; this repo installs with bun`);
  }
}

// Forward-only migrations, judged against the base branch when it is known.
const baseRef = process.env.GITHUB_BASE_REF
  ? `origin/${process.env.GITHUB_BASE_REF}`
  : "origin/main";
const base = git("merge-base", "HEAD", baseRef);
if (base.ok) {
  const diff = git(
    "diff",
    "--name-status",
    "-M",
    base.out.trim(),
    "--",
    "apps/web/drizzle",
  );
  for (const file of rewrittenMigrations(diff.out)) {
    problems.push(
      `${file} rewrites a migration that already exists on ${baseRef}; add a new one instead`,
    );
  }
} else {
  console.log(
    `(${baseRef} not available; skipped the applied-migration comparison)`,
  );
}

const journal = JSON.parse(
  await read("apps/web/drizzle/meta/_journal.json"),
) as {
  entries: Array<{ tag: string }>;
};
const journalTags = new Set(journal.entries.map((entry) => entry.tag));
const migrationFiles = tracked
  .filter((name) => /^apps\/web\/drizzle\/\d{4}_[^/]+\.sql$/.test(name))
  .map((name) => path.basename(name, ".sql"));
for (const tag of migrationFiles) {
  if (!journalTags.has(tag)) {
    problems.push(
      `apps/web/drizzle/${tag}.sql is not in meta/_journal.json, so it never runs; generate migrations with \`bun run db:generate\``,
    );
  }
}
for (const tag of journalTags) {
  if (!migrationFiles.includes(tag)) {
    problems.push(`meta/_journal.json lists ${tag}, which has no .sql file`);
  }
}

if (problems.length > 0) {
  console.error(`Convention check failed (${problems.length}):`);
  for (const problem of problems) console.error(`  ${problem}`);
  process.exit(1);
}

console.log(
  `Convention check passed (${manifests.length} manifests, ${migrationFiles.length} migrations).`,
);
