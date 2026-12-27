import { ORPCError } from "@orpc/client";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { api } from "@/lib/api";
import { requestId } from "@/lib/ids";

/** Longest edge sent to the server; enough for a full-width detail photo. */
const MAX_EDGE = 1600;
const JPEG_QUALITY = 0.8;

/**
 * A photo chosen for a contribution, already compressed on the phone. The
 * request id is fixed when the photo is chosen, so retrying an upload after a
 * lost connection reuses the server's reservation instead of making a second.
 */
export type LocalPhoto = {
  uri: string;
  width: number;
  height: number;
  requestId: string;
};

type PickResult =
  | { status: "picked"; photo: LocalPhoto }
  | { status: "cancelled" }
  | { status: "denied" };

/**
 * Asks for the camera only at the moment of use, then shrinks the image (and
 * drops its EXIF, location included) before it leaves the phone. The library
 * uses the system photo picker, which runs out of process and needs no
 * permission, so choosing from it never shows a prompt.
 */
export async function pickPhoto(
  source: "camera" | "library",
): Promise<PickResult> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return { status: "denied" };
  }

  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 1,
    exif: false,
  };
  const result =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = result.canceled ? null : result.assets[0];
  if (!asset) return { status: "cancelled" };
  return { status: "picked", photo: await prepare(asset) };
}

/**
 * A photo taken or chosen just before Android closed the app behind the
 * camera: the picker keeps its answer, and a form that opens again picks it
 * up. Null everywhere else, and when there is nothing waiting.
 */
export async function recoverPendingPhoto(): Promise<LocalPhoto | null> {
  try {
    const result = await ImagePicker.getPendingResultAsync();
    if (!result || !("canceled" in result) || result.canceled) return null;
    const asset = result.assets[0];
    return asset ? await prepare(asset) : null;
  } catch {
    // expected: an unreadable pending result is the same as none.
    return null;
  }
}

/** Shrinks the image and drops its EXIF before it leaves the phone. */
async function prepare(
  asset: ImagePicker.ImagePickerAsset,
): Promise<LocalPhoto> {
  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_EDGE) {
    context.resize(
      asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE },
    );
  }
  const image = await context.renderAsync();
  const saved = await image.saveAsync({
    format: SaveFormat.JPEG,
    compress: JPEG_QUALITY,
  });
  return {
    uri: saved.uri,
    width: saved.width,
    height: saved.height,
    requestId: requestId(),
  };
}

/**
 * Reserve, upload and attach one photo to a place. Safe to call again with the
 * same photo after a failure: the reservation is keyed by its request id, and
 * a photo the server already attached comes back without a second upload.
 */
export async function uploadPlacePhoto(
  placeId: string,
  photo: LocalPhoto,
): Promise<"pending" | "published"> {
  const body = await (await fetch(photo.uri)).blob();
  let reservation: Awaited<ReturnType<typeof api.places.photoUpload>>;
  try {
    reservation = await api.places.photoUpload({
      requestId: photo.requestId,
      placeId,
      contentType: "image/jpeg",
      sizeBytes: body.size,
    });
  } catch (error) {
    // Same request id, different bytes: this photo was replaced on the phone
    // after an earlier attempt. Treat it as a new photo.
    if (error instanceof ORPCError && error.code === "CONFLICT") {
      photo.requestId = requestId();
      return uploadPlacePhoto(placeId, photo);
    }
    throw error;
  }
  if (reservation.status !== "upload") return reservation.status;

  const response = await fetch(reservation.uploadUrl, {
    method: "PUT",
    headers: { "content-type": "image/jpeg" },
    body,
  });
  if (!response.ok) throw new Error(`upload failed: ${response.status}`);

  const attached = await api.places.attachPhoto({
    placeId,
    storageKey: reservation.storageKey,
  });
  return attached.status;
}

/**
 * Reserve and upload one photo for a place suggestion that does not exist
 * yet, and return the key the suggestion carries. The suggestion's own
 * request id ties the photo to it; the server attaches every key with the
 * place in one step. Safe to repeat: the same request ids return the same
 * reservation.
 */
export async function uploadSuggestionPhoto(
  suggestionId: string,
  photo: LocalPhoto,
): Promise<string> {
  const body = await (await fetch(photo.uri)).blob();
  let reservation: Awaited<ReturnType<typeof api.places.suggestionPhotoUpload>>;
  try {
    reservation = await api.places.suggestionPhotoUpload({
      requestId: photo.requestId,
      suggestionId,
      contentType: "image/jpeg",
      sizeBytes: body.size,
    });
  } catch (error) {
    // Same request id, different bytes: the photo was replaced on the phone.
    if (error instanceof ORPCError && error.code === "CONFLICT") {
      photo.requestId = requestId();
      return uploadSuggestionPhoto(suggestionId, photo);
    }
    throw error;
  }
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
