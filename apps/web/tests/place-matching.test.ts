import { describe, expect, test } from "bun:test";
import {
  distinctiveName,
  nameKey,
  sameDistinctName,
} from "../../../scripts/db/place-matching";

describe("distinctiveName", () => {
  test("a kind or a chain alone names many doors", () => {
    expect(distinctiveName("Colmado")).toBe(false);
    expect(distinctiveName("Farmacia")).toBe(false);
    expect(distinctiveName("Banreservas")).toBe(false);
    expect(distinctiveName("Banca")).toBe(false);
    expect(distinctiveName("Farmacia Carol")).toBe(false);
    expect(distinctiveName("Banco Popular")).toBe(false);
  });

  test("a kind with a name of its own is one place", () => {
    expect(distinctiveName("Colmado Don Juan")).toBe(true);
    expect(distinctiveName("Presa de Monción")).toBe(true);
    expect(distinctiveName("Farmacia Los Ángeles")).toBe(true);
  });
});

describe("sameDistinctName", () => {
  test("the same distinctive name, accents and case folded", () => {
    expect(sameDistinctName("Presa de Monción", "presa de moncion")).toBe(true);
  });

  test("two colmados a walk apart are two places", () => {
    expect(sameDistinctName("Colmado", "Colmado")).toBe(false);
  });

  test("long names are compared whole, not by a 48-letter prefix", () => {
    const base = "Centro Educativo Profesor Juan Bosch de Villa Los Almácigos";
    expect(nameKey(base).length).toBeGreaterThan(48);
    expect(sameDistinctName(base, `${base} Norte`)).toBe(false);
  });
});
