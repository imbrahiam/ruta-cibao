import { authClient } from "@/lib/auth";
import {
  forgetStepUp,
  openStepUp,
  StepUpDismissed,
  stepUpIsFresh,
  stepUpReason,
} from "./step-up-store";

export { StepUpDismissed };

/** A second-factor refusal parks the call and replays it once after verification. */
export async function staffCall<T>(run: () => Promise<T>): Promise<T> {
  const session = await authClient.getCookie();
  const startedAt = Date.now();
  const runForSession = async () => {
    if (session !== (await authClient.getCookie())) throw new StepUpDismissed();
    const result = await run();
    if (session !== (await authClient.getCookie())) throw new StepUpDismissed();
    return result;
  };
  try {
    return await runForSession();
  } catch (error) {
    const reason = stepUpReason(error);
    if (!reason) throw error;
    if (!session || session !== (await authClient.getCookie()))
      throw new StepUpDismissed();
    if (reason === "stepUp" && stepUpIsFresh(session, startedAt))
      return runForSession();
    forgetStepUp(session);
    const passed = await openStepUp(
      reason === "enroll" ? "enroll" : "ask",
      session,
    );
    if (!passed) throw new StepUpDismissed();
    return runForSession();
  }
}
