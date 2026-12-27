import type { ApiClient } from "@ruta/contracts/client";
import { Directory, File, Paths } from "expo-file-system";

/**
 * Photos belonging to a queued place or consultation. The bytes are copied into
 * the app's document folder when the entry is queued, because the picker's
 * cache copy can be cleared by the system before the phone is back online.
 * Only the file name is stored: the document folder's path changes between
 * app updates on iOS.
 */
export type OutboxPhoto = {
  /** Reservation id; fixed when queued so a retry reuses the server's slot. */
  requestId: string;
  file: string;
};

export type PhotoInput = { uri: string; requestId: string };

const folder = (entryId: string) =>
  new Directory(Paths.document, "outbox-photos", entryId);

const fileOf = (entryId: string, name: string) =>
  new File(Paths.document, "outbox-photos", entryId, name);

/** Copies the picked photos next to the entry and returns what to store. */
export async function persistPhotos(
  entryId: string,
  photos: readonly PhotoInput[],
): Promise<OutboxPhoto[]> {
  if (photos.length === 0) return [];
  folder(entryId).create({ intermediates: true, idempotent: true });
  const saved: OutboxPhoto[] = [];
  for (const photo of photos) {
    const name = `${photo.requestId}.jpg`;
    await new File(photo.uri).copy(fileOf(entryId, name), {
      overwrite: true,
    });
    saved.push({ requestId: photo.requestId, file: name });
  }
  return saved;
}

/** Deletes one delivered photo, or the whole entry's folder. */
export function discardPhotos(entryId: string, photo?: OutboxPhoto): void {
  try {
    if (photo) fileOf(entryId, photo.file).delete();
    else folder(entryId).delete();
  } catch {
    // expected: the file or folder is already gone.
  }
}

/**
 * Reserve and upload one photo of a queued place suggestion, before the
 * suggestion itself is sent, and return the key it carries. The entry's
 * request id is the suggestion's, so a retry returns the same reservation.
 */
export async function uploadQueuedSuggestionPhoto(
  client: ApiClient,
  entryId: string,
  photo: OutboxPhoto,
): Promise<string> {
  const body = await (await fetch(fileOf(entryId, photo.file).uri)).blob();
  const reservation = await client.places.suggestionPhotoUpload({
    requestId: photo.requestId,
    suggestionId: entryId,
    contentType: "image/jpeg",
    sizeBytes: body.size,
  });
  if (reservation.status === "upload") {
    const response = await fetch(reservation.uploadUrl, {
      method: "PUT",
      headers: { "content-type": "image/jpeg" },
      body,
    });
    if (!response.ok) throw new Error(`upload failed: ${response.status}`);
  }
  return reservation.storageKey;
}

/**
 * Reserve, upload and attach one photo to the place or case the entry
 * created. The same request id on a retry returns the server's earlier
 * reservation, so a photo that already went up is not sent twice.
 */
export async function uploadQueuedPhoto(
  client: ApiClient,
  kind: "place" | "consultation",
  entryId: string,
  createdId: string,
  photo: OutboxPhoto,
): Promise<void> {
  const body = await (await fetch(fileOf(entryId, photo.file).uri)).blob();
  const reservation =
    kind === "place"
      ? await client.places.photoUpload({
          requestId: photo.requestId,
          placeId: createdId,
          contentType: "image/jpeg",
          sizeBytes: body.size,
        })
      : await client.consultations.photoUpload({
          requestId: photo.requestId,
          consultationId: createdId,
          contentType: "image/jpeg",
          sizeBytes: body.size,
        });
  if (reservation.status !== "upload" || !reservation.uploadUrl) return;

  const response = await fetch(reservation.uploadUrl, {
    method: "PUT",
    headers: { "content-type": "image/jpeg" },
    body,
  });
  if (!response.ok) throw new Error(`upload failed: ${response.status}`);

  if (kind === "place") {
    await client.places.attachPhoto({
      placeId: createdId,
      storageKey: reservation.storageKey,
    });
  } else {
    await client.consultations.attachPhoto({
      consultationId: createdId,
      storageKey: reservation.storageKey,
    });
  }
}
