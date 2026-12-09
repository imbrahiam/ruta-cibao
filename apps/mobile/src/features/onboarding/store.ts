import { File, Paths } from "expo-file-system";
import * as Location from "expo-location";

/**
 * What the person has already seen of the welcome, kept in the app's
 * documents. They go with the install, so a reinstall welcomes again.
 */
type Progress = { welcomed: boolean; locationChoice: boolean };

const file = new File(Paths.document, "onboarding.json");

export const LOCATION_STEP = 3;

function read(): Progress {
  try {
    if (file.exists) {
      const saved = JSON.parse(file.textSync());
      return {
        welcomed: saved?.welcomed === true,
        locationChoice: saved?.locationChoice === true,
      };
    }
  } catch {
    // expected: an unreadable file counts as a first run.
  }
  return { welcomed: false, locationChoice: false };
}

export function saveProgress(patch: Partial<Progress>): void {
  try {
    file.write(JSON.stringify({ ...read(), ...patch }));
  } catch {
    // expected: without storage the welcome shows again next launch.
  }
}

/**
 * The step the welcome should open on, or null when there is nothing to show:
 * the first step on a first run, and only the location step when the story
 * was seen but location was never decided and the system has not been asked.
 */
export async function welcomeStartStep(): Promise<number | null> {
  const progress = read();
  if (!progress.welcomed) return 0;
  if (progress.locationChoice) return null;
  try {
    const status = await Location.getForegroundPermissionsAsync();
    return status.status === Location.PermissionStatus.UNDETERMINED
      ? LOCATION_STEP
      : null;
  } catch {
    return null;
  }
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
