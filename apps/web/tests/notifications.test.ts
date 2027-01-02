import { describe, expect, test } from "bun:test";
import messages from "@ruta/shared/messages/es.json";
import { keyParam, renderNotification } from "@ruta/shared/open-keys";

function lookup(key: string): string | undefined {
  const found = key
    .split(".")
    .reduce<unknown>(
      (node, part) =>
        node && typeof node === "object"
          ? (node as Record<string, unknown>)[part]
          : undefined,
      messages,
    );

  return typeof found === "string" ? found : undefined;
}

/** Stands in for next-intl: resolves a full path or renders the key itself. */
function translator(key: string, values?: Record<string, string | number>) {
  const template = lookup(key);
  if (template === undefined) return key;

  return template.replace(/\{(\w+)\}/g, (whole, name: string) =>
    values && name in values ? String(values[name]) : whole,
  );
}

describe("the notification catalogue", () => {
  test("every state a consultation reply can leave a case in has a name", () => {
    for (const status of ["in_review", "answered", "resolved", "rejected"]) {
      expect(lookup(`consultations.status.${status}`)).toBeDefined();
    }
  });
});

describe("renderNotification", () => {
  test("fills a stored parameter into the sentence", () => {
    expect(
      renderNotification(translator, "notifications.placeApproved", {
        name: "Balneario La Peña",
      }),
    ).toBe("Aprobaron el lugar que subiste: Balneario La Peña");
  });

  test("resolves a parameter that is itself a catalogue key", () => {
    // The state's name is vocabulary, not data, so the row stores a key for it.
    expect(
      renderNotification(
        translator,
        "notifications.consultationStatusChanged",
        {
          title: "El agua no llega",
          status: keyParam("consultations.status.resolved"),
        },
      ),
    ).toBe("Tu consulta «El agua no llega» pasó a resuelta");
  });

  test("leaves an ordinary parameter alone even when it reads like a key", () => {
    // A place really can be called this, and translating its name would be a
    // worse failure than the one the prefix exists to avoid.
    expect(
      renderNotification(translator, "notifications.placeApproved", {
        name: "consultations.status.open",
      }),
    ).toBe("Aprobaron el lugar que subiste: consultations.status.open");
  });

  test("a missing key renders as the key, loudly rather than as nothing", () => {
    expect(renderNotification(translator, "notifications.nope")).toBe(
      "notifications.nope",
    );
  });
});
