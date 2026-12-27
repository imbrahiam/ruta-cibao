export type PushPermission = "granted" | "undetermined" | "denied";

type Answer = {
  granted: boolean;
  status: string;
  canAskAgain: boolean;
};

/**
 * What the phone's notification permission means for the person: allowed,
 * one tap away (the system prompt can still show), or only reachable in
 * Settings. Android reports a never-asked or once-refused permission as
 * denied while it can still be asked for; sending those people to Settings
 * would hide the one-tap prompt from them.
 */
export function pushPermission(
  answer: Answer,
  granted = answer.granted,
): PushPermission {
  if (granted) return "granted";
  return answer.status === "undetermined" || answer.canAskAgain
    ? "undetermined"
    : "denied";
}
