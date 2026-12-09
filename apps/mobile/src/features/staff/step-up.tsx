import { useCallback } from "react";
import { useMe } from "@/features/auth/session";
import { api } from "@/lib/api";
import { authClient } from "@/lib/auth";
import { StepUpDismissed, staffCall } from "./staff-call";
import { stepUpIsFresh } from "./step-up-store";

export type StaffRole = "moderator" | "admin";

export function useStaffRole(): StaffRole | null {
  const { me } = useMe();
  if (me?.kind !== "member") return null;
  return me.staffRole === "none" ? null : me.staffRole;
}

export async function requireStepUp(): Promise<boolean> {
  const session = await authClient.getCookie();
  if (!session) return false;
  if (stepUpIsFresh(session)) return true;
  try {
    await staffCall(() => api.moderation.counts());
    return session === (await authClient.getCookie());
  } catch (error) {
    if (error instanceof StepUpDismissed) return false;
    throw error;
  }
}

export function useRequireStepUp(): () => Promise<boolean> {
  return useCallback(requireStepUp, []);
}
