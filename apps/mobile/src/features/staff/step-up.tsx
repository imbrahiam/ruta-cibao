import { useCallback } from "react";
import { useMe } from "@/features/auth/session";
import { api } from "@/lib/api";
import {
  markStepUpFresh,
  openStepUp,
  stepUpIsFresh,
  stepUpReason,
} from "./step-up-store";

export type StaffRole = "moderator" | "admin";

/** The signed-in person's staff role, or null for everyone else. */
export function useStaffRole(): StaffRole | null {
  const { me } = useMe();
  if (me?.kind !== "member") return null;
  return me.staffRole === "none" ? null : me.staffRole;
}

/**
 * Resolves true once this staff session holds the second factor (at once when
 * it already does), false when the person dismissed the prompt or has no
 * second factor set up. A cheap staff-only call tells whether the server still
 * holds a grant; any other failure (offline, a server error) resolves true so
 * the action itself reports what went wrong.
 */
export async function requireStepUp(): Promise<boolean> {
  if (stepUpIsFresh()) return true;
  try {
    await api.moderation.counts();
    markStepUpFresh();
    return true;
  } catch (error) {
    const reason = stepUpReason(error);
    if (reason === "stepUp") return openStepUp("ask");
    if (reason === "enroll") {
      await openStepUp("enroll");
      return false;
    }
    return true;
  }
}

/** `requireStepUp` for a component: call it before a staff action and stop on false. */
export function useRequireStepUp(): () => Promise<boolean> {
  return useCallback(() => requireStepUp(), []);
}
