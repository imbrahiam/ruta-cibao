import { describe, expect, test } from "bun:test";
import {
  exportsGet,
  hardcodedCopy,
  orpcPinProblems,
  rewrittenMigrations,
} from "../../../scripts/checks/convention-rules";

/**
 * The convention gate replaces sentences in the working agreement. These prove
 * each rule rejects the failure the sentence used to warn about.
 */
describe("convention gate rules", () => {
  test("oRPC must stay on one exact 2.x version", () => {
    expect(
      orpcPinProblems([
        {
          file: "a/package.json",
          dependencies: {
            "@orpc/server": "2.0.0-beta.32",
            "@orpc/client": "2.0.0-beta.32",
          },
        },
      ]),
    ).toEqual([]);

    expect(
      orpcPinProblems([
        { file: "a/package.json", dependencies: { "@orpc/server": "^1.9.0" } },
      ]),
    ).toHaveLength(1);

    expect(
      orpcPinProblems([
        {
          file: "a/package.json",
          dependencies: { "@orpc/server": "2.0.0-beta.32" },
        },
        {
          file: "b/package.json",
          devDependencies: { "@orpc/client": "2.0.0-beta.33" },
        },
      ]).some((problem) => problem.includes("disagree")),
    ).toBe(true);
  });

  test("a GET export is found in every form", () => {
    expect(exportsGet("export const POST = handle;")).toBe(false);
    expect(exportsGet("export const GET = handle;")).toBe(true);
    expect(exportsGet("export async function GET() {}")).toBe(true);
    expect(exportsGet("export { handle as GET, handle as POST };")).toBe(true);
  });

  test("JSX copy is reported, and catalogue lookups are not", () => {
    const source = `
      export function Card({ t }) {
        return (
          <section aria-label="Lugares cercanos">
            <h2>{t("places.title")}</h2>
            <p>
              Sin resultados
            </p>
            <input placeholder={t("search.placeholder")} />
            <span className="sr-only">·</span>
          </section>
        );
      }
    `;
    expect(hardcodedCopy(source).map(({ text }) => text)).toEqual([
      "Lugares cercanos",
      "Sin resultados",
    ]);
  });

  test("a new migration passes, an edited or renamed one does not", () => {
    const diff = [
      "A\tapps/web/drizzle/0004_new.sql",
      "M\tapps/web/drizzle/0001_consultation-photo-uploads.sql",
      "R095\tapps/web/drizzle/0002_member-invites.sql\tapps/web/drizzle/0002_invites.sql",
      "M\tapps/web/drizzle/meta/_journal.json",
    ].join("\n");
    expect(rewrittenMigrations(diff)).toEqual([
      "apps/web/drizzle/0001_consultation-photo-uploads.sql (M)",
      "apps/web/drizzle/0002_member-invites.sql (R095)",
    ]);
  });
});
