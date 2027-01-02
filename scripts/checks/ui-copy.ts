import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import messages from "../../packages/shared/messages/es.json";

/**
 * What the type checker does not follow in the interface's words. A key that is
 * not in the catalogue is printed raw on the page: the "not available" share
 * page showed "share.download" on its second button (2026-12-27).
 */

const SRC = join(import.meta.dir, "../../apps/web/src");
const UI_ROOTS = [join(SRC, "app"), join(SRC, "components")];

type Problem = { where: string; message: string };

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

function resolves(path: string): boolean {
  let node: unknown = messages;
  for (const part of path.split(".")) {
    if (typeof node !== "object" || node === null || !(part in node))
      return false;
    node = (node as Record<string, unknown>)[part];
  }
  return node !== undefined;
}

/** Comments may quote what the code must not contain. */
function withoutComments(text: string): string {
  return text
    .replace(/\/\*[\s\S]*?\*\//g, "")
    .replace(/(^|[^:"'`])\/\/.*$/gm, "$1");
}

/** Literal message keys in `text` that the Spanish catalogue does not have. */
function missingKeys(text: string): string[] {
  // `const t = getT("share")`, `const q = useTranslations("admin.queue")`.
  const translators = new Map<string, Set<string>>();
  for (const [, variable, namespace] of text.matchAll(
    /const (\w+) = (?:getT|useTranslations)\(\s*"([\w.]+)"\s*\)/g,
  )) {
    if (!variable || !namespace) continue;
    const namespaces = translators.get(variable) ?? new Set<string>();
    namespaces.add(namespace);
    translators.set(variable, namespaces);
  }
  const missing: string[] = [];
  for (const [variable, namespaces] of translators) {
    // A name bound twice in one file (two components, two namespaces) is
    // fine when the key is in either: scope is not followed here.
    for (const [, key] of text.matchAll(
      new RegExp(
        `(?<![\\w.])${variable}(?:\\.rich|\\.markup)?\\(\\s*"([\\w.]+)"`,
        "g",
      ),
    )) {
      if (!key) continue;
      const found = [...namespaces].some((namespace) =>
        resolves(`${namespace}.${key}`),
      );
      if (!found) missing.push(`${[...namespaces][0]}.${key}`);
    }
  }
  return missing;
}

function joinedCopy(node: unknown, path: string): string[] {
  if (typeof node === "string") return node.includes(" · ") ? [path] : [];
  if (typeof node !== "object" || node === null) return [];
  return Object.entries(node).flatMap(([key, value]) =>
    joinedCopy(value, `${path}.${key}`),
  );
}

export function uiCopyProblems(): Problem[] {
  const problems: Problem[] = [];
  for (const path of UI_ROOTS.flatMap(sources)) {
    const where = `apps/web/src/${relative(SRC, path).replaceAll("\\", "/")}`;
    const text = readFileSync(path, "utf8");
    const code = withoutComments(text);
    for (const key of missingKeys(text))
      problems.push({
        where,
        message: `shows "${key}", which es.json does not have`,
      });
    if (code.includes("·"))
      problems.push({ where, message: "joins words with a separator dot" });
    // "01", "02" as text between tags, or built as `0{index + 1}`.
    if (/>\s*0\d\s*</.test(code) || />\s*0\{/.test(code))
      problems.push({ where, message: "pads a number with a zero" });
  }
  for (const section of ["landing", "share", "admin"] as const)
    for (const key of joinedCopy(messages[section], section))
      problems.push({
        where: "packages/shared/messages/es.json",
        message: `joins words with a separator dot in ${key}`,
      });
  return problems;
}
