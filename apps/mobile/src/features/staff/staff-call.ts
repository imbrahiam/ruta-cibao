import { openStepUp, StepUpDismissed, stepUpReason } from "./step-up-store";

export { StepUpDismissed };

/**
 * Runs a staff call. A refusal for the second factor opens the verification
 * sheet and, once passed, replays the call exactly once; a dismissed sheet
 * drops it with `StepUpDismissed` so the caller can put things back quietly.
 */
export async function staffCall<T>(run: () => Promise<T>): Promise<T> {
  try {
    return await run();
  } catch (error) {
    const reason = stepUpReason(error);
    if (!reason) throw error;
    if (reason === "enroll") {
      await openStepUp("enroll");
      throw new StepUpDismissed();
    }
    if (!(await openStepUp("ask"))) throw new StepUpDismissed();
    return run();
  }
}
