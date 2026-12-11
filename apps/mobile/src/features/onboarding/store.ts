import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";
import { type Progress, parseProgress, startStep } from "./progress";

export { LOCATION_STEP } from "./progress";

/**
 * What the person has already seen of the welcome, kept in the app's
 * documents. They go with the install, so a reinstall welcomes again.
 */
const file = new File(Paths.document, "onboarding.json");

/**
 * The progress this launch knows, read from the file once. Saves merge into
 * it, never into a fresh read of the file, so two saves in a row (the location
 * choice, then the welcome) both land.
 */
let progress: Progress | null = null;

function read(): Progress {
  if (progress) return progress;
  let text: string | null = null;
  try {
    if (file.exists) text = file.textSync();
  } catch {
    // expected: an unreadable file counts as a first run.
  }
  progress = parseProgress(text);
  return progress;
}

export function saveProgress(patch: Partial<Progress>): void {
  progress = { ...read(), ...patch };
  try {
    // Synchronous: `write` returns a promise in this version of
    // expo-file-system, and a save must be on disk before the app can close.
    file.writeSync(JSON.stringify(progress));
  } catch {
    // expected: without storage the welcome shows again next launch.
  }
}

/**
 * The step the welcome should open on, or null when there is nothing to show
 * (see `startStep`). The system is asked only when the answer depends on it.
 */
export async function welcomeStartStep(): Promise<number | null> {
  const saved = read();
  const depends = saved.welcomed && !saved.locationChoice;
  return startStep(saved, depends && (await locationUndecided()));
}

/** Whether the system has not yet been asked for the location. */
export async function locationUndecided(): Promise<boolean> {
  try {
    const status = await Location.getForegroundPermissionsAsync();
    return status.status === Location.PermissionStatus.UNDETERMINED;
  } catch {
    return false;
  }
}

/** Asks the system for the location while the app is in use, if it has not been asked. */
export async function askForLocation(): Promise<void> {
  if (await locationUndecided()) {
    await Location.requestForegroundPermissionsAsync();
  }
}
