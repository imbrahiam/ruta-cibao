/**
 * Notices the moment the server answers again after it stopped answering, so
 * what failed meanwhile (the map's places, a list) loads again on its own
 * instead of waiting for a Reintentar. A saved offline copy is not an answer.
 */
export function createServerRecovery(
  isUnreachable: (error: unknown) => boolean,
) {
  let down = false;
  return {
    failed(error: unknown) {
      if (isUnreachable(error)) down = true;
    },
    /** Whether this success is the first answer since the server went down. */
    answered(data: unknown): boolean {
      if (!down || isSavedCopy(data)) return false;
      down = false;
      return true;
    },
  };
}

function isSavedCopy(data: unknown): boolean {
  return typeof data === "object" && data !== null && "savedCopyAt" in data;
}
