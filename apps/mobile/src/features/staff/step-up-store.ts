import { ORPCError } from "@orpc/client";
import { router } from "expo-router";
import { useSyncExternalStore } from "react";

/** What the server says in `data.reason` when a staff call needs the second factor. */
const STEP_UP_REQUIRED = "staff_step_up_required";
const ENROLLMENT_REQUIRED = "totp_enrollment_required";

export type StepUpMode = "ask" | "enroll";

export type StepUpReason = "stepUp" | "enroll" | null;

/** The reason the server refused a staff call, when it is one of the two step-up refusals. */
export function stepUpReason(error: unknown): StepUpReason {
  if (!(error instanceof ORPCError)) return null;
  if (error.code !== "FORBIDDEN" && error.status !== 403) return null;
  const data = error.data as { reason?: unknown } | undefined;
  if (data?.reason === STEP_UP_REQUIRED) return "stepUp";
  if (data?.reason === ENROLLMENT_REQUIRED) return "enroll";
  return null;
}

/** A staff action held back by the second factor that was then dismissed. */
export class StepUpDismissed extends Error {
  constructor() {
    super("staff step-up dismissed");
    this.name = "StepUpDismissed";
  }
}

let freshUntil = 0;
let mode: StepUpMode | null = null;
let waiters: Array<(passed: boolean) => void> = [];
const listeners = new Set<() => void>();

function emit() {
  for (const listener of listeners) listener();
}

/** Whether this session passed the second factor recently enough to skip a probe. */
export function stepUpIsFresh(): boolean {
  return Date.now() < freshUntil;
}

export function markStepUpFresh(until?: string) {
  const grant = until ? Date.parse(until) : Number.NaN;
  // Leave a margin, so a grant about to lapse is not trusted.
  freshUntil = Number.isFinite(grant)
    ? grant - 15_000
    : Date.now() + 2 * 60_000;
}

export function forgetStepUp() {
  freshUntil = 0;
}

/**
 * Opens the verification sheet and resolves when it ends: true once the code
 * was accepted, false when it was dismissed (or there is nothing to verify
 * with on the phone). Callers asking while it is already up share the answer.
 */
export function openStepUp(next: StepUpMode): Promise<boolean> {
  return new Promise((resolve) => {
    waiters.push(resolve);
    if (mode) return;
    mode = next;
    emit();
    router.push("/staff/step-up");
  });
}

/** The sheet is done: every waiting action gets the answer, once. */
export function settleStepUp(passed: boolean) {
  if (!mode && waiters.length === 0) return;
  const pending = waiters;
  waiters = [];
  mode = null;
  emit();
  for (const resolve of pending) resolve(passed);
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Which prompt the sheet shows; null while nothing is being asked. */
export function useStepUpMode(): StepUpMode | null {
  return useSyncExternalStore(
    subscribe,
    () => mode,
    () => null,
  );
}
