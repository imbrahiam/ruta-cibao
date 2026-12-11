/** The machine-readable reason an oRPC error carries in `data.reason`, if any. */
export function errorReason(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("data" in error)) return;
  const { data } = error;
  if (!data || typeof data !== "object" || !("reason" in data)) return;
  const { reason } = data;
  return typeof reason === "string" ? reason : undefined;
}
