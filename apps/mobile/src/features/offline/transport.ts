import * as Network from "expo-network";
import { isNetworkError } from "./fallback";

/** Which side a failed request blames; `null` when the server did answer. */
export type Problem = "offline" | "serverDown" | null;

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

/**
 * The `common` keys that say what went wrong, by the side to blame: "Revisa
 * tu conexión" only for a phone that is offline, Ruta Cibao for a server that
 * did not answer, and a plain failure on our side for everything else.
 */
export function problemCopy(problem: Problem): {
  title: "offline" | "serverDown" | "errorTitle";
  body: "offlineBody" | "serverDownBody" | "errorBody";
} {
  if (problem === "offline") return { title: "offline", body: "offlineBody" };
  if (problem === "serverDown") {
    return { title: "serverDown", body: "serverDownBody" };
  }
  return { title: "errorTitle", body: "errorBody" };
}

/** `problemCopy` for a caught error: use it for every failure toast. */
export async function describeProblem(
  error: unknown,
): Promise<ReturnType<typeof problemCopy>> {
  return problemCopy(await transportProblem(error));
}
