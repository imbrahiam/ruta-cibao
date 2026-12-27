import { describe, expect, test } from "bun:test";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative } from "node:path";
import messages from "@ruta/shared/messages/es.json";

// What the type checker does not follow in the interface's words. A key that
// is not in the catalogue is printed raw on the page: the "not available" share
// page showed "share.download" on its second button (2026-12-27).

const SRC = join(import.meta.dir, "..", "src");
const UI_ROOTS = [join(SRC, "app"), join(SRC, "components")];

function sources(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sources(path);
    return /\.tsx?$/.test(entry.name) ? [path] : [];
  });
}

const files = UI_ROOTS.flatMap(sources).map((path) => ({
  name: relative(SRC, path).replaceAll("\\", "/"),
  text: readFileSync(path, "utf8"),
}));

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

describe("interface copy", () => {
  test("every literal message key is in the Spanish catalogue", () => {
    const missing: string[] = [];
    for (const { name, text } of files) {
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
          if (!found) missing.push(`${name}: ${[...namespaces][0]}.${key}`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  test("no words are joined with a separator dot", () => {
    const joined = files
      .filter(({ text }) => withoutComments(text).includes("·"))
      .map(({ name }) => name);
    expect(joined).toEqual([]);
  });

  test("the web's own copy types no separator dot either", () => {
    const own = [messages.landing, messages.share, messages.admin];
    const joined: string[] = [];
    const walk = (node: unknown, path: string) => {
      if (typeof node === "string") {
        if (node.includes(" · ")) joined.push(path);
      } else if (typeof node === "object" && node !== null) {
        for (const [key, value] of Object.entries(node))
          walk(value, `${path}.${key}`);
      }
    };
    own.forEach((node, index) => {
      walk(node, ["landing", "share", "admin"][index] as string);
    });
    expect(joined).toEqual([]);
  });

  test("no numbering is padded with a zero", () => {
    // "01", "02" as text between tags, or built as `0{index + 1}`.
    const padded = files
      .filter(({ text }) => {
        const code = withoutComments(text);
        return />\s*0\d\s*</.test(code) || />\s*0\{/.test(code);
      })
      .map(({ name }) => name);
    expect(padded).toEqual([]);
  });
});
