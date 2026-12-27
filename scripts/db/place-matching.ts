/**
 * How the place imports tell two records of one place apart from two places:
 * the distance between them and a comparable form of their names.
 *
 * Its own module because each import is also a program: importing one from the
 * other would run both once they are bundled for the server image.
 */

export function haversineMeters(
  lon1: number,
  lat1: number,
  lon2: number,
  lat2: number,
): number {
  const R = 6371000;
  const dLat = ((lat2 - lat1) * Math.PI) / 180;
  const dLon = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos((lat1 * Math.PI) / 180) *
      Math.cos((lat2 * Math.PI) / 180) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

export function slugify(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 48);
}

/** A name in comparable form, whole: `slugify` cuts at 48 characters. */
export function nameKey(value: string): string {
  return value
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

const STOP_WORDS = new Set(["de", "del", "la", "el", "los", "las", "y", "d"]);

/** A name's meaningful words, folded: no articles, no single letters. */
export function nameWords(value: string): string[] {
  return nameKey(value)
    .split("-")
    .filter((word) => word.length > 1 && !STOP_WORDS.has(word));
}

/**
 * Words that say what kind of place it is, or which chain, not which one:
 * "Colmado", "Farmacia Carol" and "Banco Popular" each name many doors.
 */
const GENERIC_WORDS = new Set([
  "banca",
  "banco",
  "bar",
  "bomba",
  "cafeteria",
  "car",
  "centro",
  "clinica",
  "colegio",
  "colmado",
  "comedor",
  "don",
  "dona",
  "estacion",
  "farmacia",
  "ferreteria",
  "gasolinera",
  "hotel",
  "iglesia",
  "lavadero",
  "liceo",
  "mercado",
  "panaderia",
  "parque",
  "restaurante",
  "salon",
  "supermercado",
  "taller",
  "tienda",
  "wash",
  // Chains with branches in the province.
  "banreservas",
  "reservas",
  "popular",
  "bhd",
  "leon",
  "carol",
  "loteka",
  "leidsa",
  "texaco",
  "shell",
  "sunix",
  "claro",
  "altice",
]);

/**
 * Whether a name can tell one place from another of its kind nearby: at
 * least two meaningful words, one of which is not a kind or a chain.
 * "Colmado", "Banreservas" and "Farmacia Carol" are not; "Colmado Don Juan"
 * and "Presa de Monción" are.
 */
export function distinctiveName(value: string): boolean {
  const words = nameWords(value);
  return words.length >= 2 && words.some((word) => !GENERIC_WORDS.has(word));
}

/**
 * Two records that are one place a walk apart: the same whole name, and a
 * name distinctive enough that two doors of one kind or chain are not merged.
 */
export function sameDistinctName(a: string, b: string): boolean {
  return nameKey(a) === nameKey(b) && distinctiveName(a);
}
