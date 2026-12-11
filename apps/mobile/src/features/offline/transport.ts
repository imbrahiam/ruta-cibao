import * as Network from "expo-network";
import { isNetworkError } from "./fallback";

/**
 * Why a request got no answer, so the copy blames the right side: `offline`
 * only when the phone reports no internet, `serverDown` when it has a
 * connection (or cannot tell) and Ruta Cibao did not answer. `null` when the
 * error is a server answer, not a transport failure.
 */
export async function transportProblem(
  error: unknown,
): Promise<"offline" | "serverDown" | null> {
  if (!isNetworkError(error)) return null;
  // expected: an unreadable network state says nothing about the phone.
  const network = await Network.getNetworkStateAsync().catch(() => null);
  return network?.isInternetReachable === false ? "offline" : "serverDown";
}
