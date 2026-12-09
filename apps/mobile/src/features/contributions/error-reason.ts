/** The machine-readable reason an oRPC error carries in `data.reason`, if any. */
export function errorReason(error: unknown): string | undefined {
  if (!error || typeof error !== "object" || !("data" in error)) return;
  const data = (error as { data: unknown }).data;
  if (!data || typeof data !== "object" || !("reason" in data)) return;
  const reason = (data as { reason: unknown }).reason;
  return typeof reason === "string" ? reason : undefined;
}
