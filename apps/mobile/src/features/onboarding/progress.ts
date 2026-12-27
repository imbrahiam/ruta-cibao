/** What the person has already seen of the welcome. */
export type Progress = { welcomed: boolean; locationChoice: boolean };

/** The welcome has two pages: the province, then the location pre-prompt. */
export const LOCATION_STEP = 1;

export const FIRST_RUN: Progress = { welcomed: false, locationChoice: false };

/** Reads the saved file's text; anything unreadable counts as a first run. */
export function parseProgress(text: string | null): Progress {
  if (!text) return FIRST_RUN;
  try {
    const saved = JSON.parse(text);
    return {
      welcomed: saved?.welcomed === true,
      locationChoice: saved?.locationChoice === true,
    };
  } catch {
    return FIRST_RUN;
  }
}

/**
 * The step the welcome opens on, or null for none: the first step on a first
 * run, and only the location step when the story was seen but location was
 * never decided and the system has not been asked.
 */
export function startStep(
  progress: Progress,
  locationUndecided: boolean,
): number | null {
  if (!progress.welcomed) return 0;
  if (progress.locationChoice) return null;
  return locationUndecided ? LOCATION_STEP : null;
}
