import { ORPCError } from "@orpc/client";
import { api } from "@/lib/api";
import { requestId } from "@/lib/ids";

/** A photo ready to go: compressed on the phone, with its reservation id. */
export type CasePhoto = { uri: string; requestId: string };

const UPLOAD_TIMEOUT_MS = 60_000;

/**
 * Reserve, upload and attach one photo to a case. The same request id on a
 * retry returns the server's earlier reservation, so a photo that already
 * went up is not sent twice. A changed photo under an old id is a conflict:
 * it goes up under a new one.
 */
export async function uploadConsultationPhoto(
  consultationId: string,
  photo: CasePhoto,
): Promise<void> {
  const body = await (await fetch(photo.uri)).blob();
  let reservation: Awaited<ReturnType<typeof api.consultations.photoUpload>>;
  try {
    reservation = await api.consultations.photoUpload({
      requestId: photo.requestId,
      consultationId,
      contentType: "image/jpeg",
      sizeBytes: body.size,
    });
  } catch (error) {
    if (error instanceof ORPCError && error.code === "CONFLICT") {
      return uploadConsultationPhoto(consultationId, {
        ...photo,
        requestId: requestId(),
      });
    }
    throw error;
  }
  if (reservation.status !== "upload" || !reservation.uploadUrl) return;

  // The signed address is another host: no session, its own deadline.
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), UPLOAD_TIMEOUT_MS);
  try {
    const response = await fetch(reservation.uploadUrl, {
      method: "PUT",
      headers: { "content-type": "image/jpeg" },
      body,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`upload failed: ${response.status}`);
  } finally {
    clearTimeout(timer);
  }

  await api.consultations.attachPhoto({
    consultationId,
    storageKey: reservation.storageKey,
  });
}
