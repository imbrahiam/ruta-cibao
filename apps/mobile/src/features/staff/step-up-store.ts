import { ORPCError } from "@orpc/client";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";

type StepUpMode = "ask" | "enroll";
type StepUpReason = "stepUp" | "enroll" | null;
type Prompt = {
  mode: StepUpMode;
  session: string;
  waiters: Array<(passed: boolean) => void>;
};

export function stepUpReason(error: unknown): StepUpReason {
  if (!(error instanceof ORPCError) || error.code !== "FORBIDDEN") return null;
  const data = error.data as { reason?: unknown } | undefined;
  if (data?.reason === "staff_step_up_required") return "stepUp";
  if (data?.reason === "totp_enrollment_required") return "enroll";
  return null;
}

export class StepUpDismissed extends Error {
  constructor() {
    super("staff step-up dismissed");
    this.name = "StepUpDismissed";
  }
}

let grant: { session: string; until: number; verifiedAt: number } | undefined;
let prompt: Prompt | null = null;
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

export function stepUpIsFresh(session: string, since = 0): boolean {
  if (grant && (grant.session !== session || Date.now() >= grant.until))
    grant = undefined;
  return !!grant && grant.verifiedAt >= since;
}

export function markStepUpFresh(session: string, until: string) {
  const expiresAt = Date.parse(until);
  if (Number.isFinite(expiresAt))
    grant = { session, until: expiresAt - 15_000, verifiedAt: Date.now() };
}

export function forgetStepUp(session: string) {
  if (grant?.session === session) grant = undefined;
}

/** Concurrent refusals from a single session share one prompt. */
export function openStepUp(
  mode: StepUpMode,
  session: string,
): Promise<boolean> {
  return new Promise((resolve) => {
    if (prompt) {
      if (prompt.session === session) prompt.waiters.push(resolve);
      else resolve(false);
      return;
    }
    prompt = { mode, session, waiters: [resolve] };
    emit();
    router.push("/staff/step-up");
  });
}

export function settleStepUp(shown: Prompt, passed: boolean) {
  if (prompt !== shown) return;
  prompt = null;
  emit();
  for (const resolve of shown.waiters) resolve(passed);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function useStepUpPrompt(): Prompt | null {
  return useSyncExternalStore(
    subscribe,
    () => prompt,
    () => null,
  );
}
