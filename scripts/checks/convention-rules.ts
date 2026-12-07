/**
 * Rules from the working agreement that a machine can decide, kept as pure
 * functions so `apps/web/tests/convention-gate.test.ts` can prove each one
 * rejects the failure it exists for.
 */
import ts from "typescript";

export type Manifest = {
  file: string;
  dependencies?: Record<string, string>;
  devDependencies?: Record<string, string>;
};

/**
 * oRPC is on the v2 beta on purpose, and a v1 client cannot talk to a v2
 * server. Every `@orpc/*` dependency is pinned to one exact 2.x version, so the
 * packages move together or not at all.
 */
export function orpcPinProblems(manifests: Manifest[]): string[] {
  const problems: string[] = [];
  const versions = new Set<string>();
  for (const manifest of manifests) {
    for (const [name, version] of Object.entries({
      ...manifest.dependencies,
      ...manifest.devDependencies,
    })) {
      if (!name.startsWith("@orpc/")) continue;
      versions.add(version);
      if (!/^2\.\d+\.\d+(-[\w.]+)?$/.test(version)) {
        problems.push(
          `${manifest.file} pins ${name} to "${version}"; oRPC stays on an exact 2.x version`,
        );
      }
    }
  }
  if (versions.size > 1) {
    problems.push(
      `@orpc/* packages disagree (${[...versions].join(", ")}); upgrade them together`,
    );
  }
  return problems;
}

/** Whether a route module exports a GET handler (function, const or re-export). */
export function exportsGet(source: string): boolean {
  return (
    /export\s+(?:async\s+)?function\s+GET\b/.test(source) ||
    /export\s+(?:const|let|var)\s+GET\b/.test(source) ||
    /export\s*\{[^}]*\bGET\b[^}]*\}/.test(source)
  );
}

const READABLE = /\p{L}{2,}/u;
const COPY_ATTRIBUTES = new Set([
  "aria-label",
  "aria-description",
  "placeholder",
  "title",
  "alt",
]);

/**
 * Visible or announced text written straight into JSX instead of coming from
 * the catalogue (`packages/shared/messages/es.json`): JSX text with letters in
 * it, and string literals in copy attributes (`aria-label`, `placeholder`,
 * `title`, `alt`).
 */
export function hardcodedCopy(
  source: string,
  fileName = "file.tsx",
): Array<{ line: number; text: string }> {
  const file = ts.createSourceFile(
    fileName,
    source,
    ts.ScriptTarget.Latest,
    true,
    ts.ScriptKind.TSX,
  );
  const found: Array<{ line: number; text: string }> = [];
  const at = (node: ts.Node) =>
    file.getLineAndCharacterOfPosition(node.getStart(file)).line + 1;

  const visit = (node: ts.Node): void => {
    if (ts.isJsxText(node)) {
      const text = node.getText(file).trim();
      if (READABLE.test(text)) found.push({ line: at(node), text });
    } else if (
      ts.isJsxAttribute(node) &&
      COPY_ATTRIBUTES.has(node.name.getText(file)) &&
      node.initializer &&
      ts.isStringLiteral(node.initializer) &&
      READABLE.test(node.initializer.text)
    ) {
      found.push({ line: at(node), text: node.initializer.text });
    }
    ts.forEachChild(node, visit);
  };
  visit(file);
  return found;
}

/**
 * Migrations are forward-only: a migration that already exists on the base
 * branch is never edited, renamed or deleted. Takes `git diff --name-status`
 * output against the base and returns the offending paths.
 */
export function rewrittenMigrations(nameStatus: string): string[] {
  const offending: string[] = [];
  for (const line of nameStatus.split("\n")) {
    const [status, ...paths] = line.trim().split("\t");
    if (!status || status.startsWith("A")) continue;
    const original = paths[0] ?? "";
    if (/^apps\/web\/drizzle\/\d{4}_[^/]+\.sql$/.test(original)) {
      offending.push(`${original} (${status})`);
    }
  }
  return offending;
}
