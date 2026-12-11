import { createHash } from "node:crypto";
import { MAX_PHOTO_BYTES, type PhotoAttribution } from "@ruta/contracts";
import { and, asc, eq, gt, isNull, lte, or, sql } from "drizzle-orm";
import type { Db, DbTransaction } from "@/db";
import { ecoRoutes, photoUploads, placePhotos, places } from "@/db/schema";
import { recordAudit } from "@/lib/audit";
import { env } from "@/lib/env";
import { normalizePhoto } from "@/lib/image";
import { errorDetails, logError } from "@/lib/log";
import { consumeRateLimit } from "@/lib/rate-limit";
import {
  createUploadUrl,
  deleteObject,
  getObjectBytes,
  imageUrl,
  putObject,
  statObject,
} from "@/lib/storage";
import {
  assertModerates,
  hasStaffAuthority,
  requireModerator,
} from "@/modules/access/permissions";
import type { MemberViewer, Viewer } from "@/modules/access/viewer";
import { scheduleOfflineSnapshotRebuild } from "@/modules/offline/snapshot";
import { notBlockedAuthor } from "@/modules/safety/blocks";
import { issuePhotoKey, keyIssuedTo } from "./photo-key";

/**
 * Photographs of a place, taken by whoever was standing in front of it.
 *
 * The client uploads to a signed temporary key. Attachment fully decodes and
 * normalizes the image, strips metadata, and writes a separate canonical key.
 * Reservations bound upload volume and allow abandoned objects to be removed.
 * Replaying the upload URL cannot change an accepted photograph.
 */
export const ALLOWED_PHOTO_TYPES = [
  "image/jpeg",
  "image/png",
  "image/webp",
] as const;

/** How many published photos a place shows, and how many it accepts. */
export const MAX_PHOTOS_PER_PLACE = 8;

export class PhotoError extends Error {
  constructor(
    readonly reason:
      | "not_found"
      | "unsupported_type"
      | "too_many"
      | "invalid"
      | "conflict",
  ) {
    super(reason);
    this.name = "PhotoError";
  }
}

const EXTENSIONS: Record<string, string> = {
  "image/jpeg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
};

/**
 * Where a photo of this place is allowed to be written.
 *
 * Keyed by place and a fresh id rather than by anything the client sends: a
 * presigned URL is a capability, and one whose path a client could influence is
 * a capability to overwrite somebody else's photo.
 */
function photoKey(
  placeId: string,
  userId: string,
  contentType: string,
): string {
  return issuePhotoKey(
    env.BETTER_AUTH_SECRET,
    placeId,
    userId,
    EXTENSIONS[contentType] ?? "bin",
  );
}

type PhotoUploadResult =
  | { status: "upload"; storageKey: string; uploadUrl: string }
  | { status: "pending" | "published"; storageKey: string; uploadUrl: null };

type PhotoTarget =
  | { kind: "place"; id: string }
  | { kind: "suggestion"; id: string }
  | { kind: "route"; id: string };

export async function requestPhotoUpload(
  db: Db,
  viewer: MemberViewer,
  input: { requestId: string; contentType: string; sizeBytes: number } & (
    | { placeId: string }
    | { suggestionId: string }
    | { routeId: string }
  ),
): Promise<PhotoUploadResult> {
  const target: PhotoTarget =
    "placeId" in input
      ? { kind: "place", id: input.placeId }
      : "suggestionId" in input
        ? { kind: "suggestion", id: input.suggestionId }
        : { kind: "route", id: input.routeId };
  if (target.kind === "route") {
    await checkPhotoTarget(db, viewer, target);
  }
  const requestHash = createHash("sha256")
    .update(
      JSON.stringify({
        // Retain the original hash for reservations created before this rollout.
        ...(target.kind === "place" ? { placeId: target.id } : { target }),
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
      }),
    )
    .digest("hex");

  return db.transaction(async (tx): Promise<PhotoUploadResult> => {
    // Serialize every reservation for this owner, including different request
    // UUIDs, so concurrent requests cannot exceed the active-upload allowance.
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtext(${`photo-upload:${viewer.userId}`}))`,
    );
    const [existing] = await tx
      .select()
      .from(photoUploads)
      .where(
        and(
          eq(photoUploads.userId, viewer.userId),
          eq(photoUploads.requestId, input.requestId),
        ),
      )
      .limit(1)
      .for("update");
    if (existing) {
      if (existing.requestHash !== requestHash)
        throw new PhotoError("conflict");
      if (
        !keyIssuedTo(
          env.BETTER_AUTH_SECRET,
          existing.storageKey,
          target.id,
          viewer.userId,
        )
      ) {
        throw new PhotoError("invalid");
      }
      // Recover an accepted upload even after expiry or a visibility change.
      // Never issue another PUT capability for a finalized reservation.
      if (existing.finalKey) {
        if (!existing.status) throw new PhotoError("invalid");
        return {
          status: existing.status,
          storageKey: existing.storageKey,
          uploadUrl: null,
        };
      }
    }
    if (!ALLOWED_PHOTO_TYPES.includes(input.contentType as never)) {
      throw new PhotoError("unsupported_type");
    }
    if (input.sizeBytes > MAX_PHOTO_BYTES || input.sizeBytes <= 0) {
      throw new PhotoError("invalid");
    }
    if (target.kind === "place") {
      await checkPhotoTarget(tx, viewer, target);
    }
    if (!existing) {
      const allowance = await consumeRateLimit(
        viewer.userId,
        { scope: "photo-upload", limit: 12, windowMs: 3_600_000 },
        tx,
      );
      if (!allowance.allowed) throw new PhotoError("too_many");
    }
    const now = new Date();
    if (!existing || existing.expiresAt <= now) {
      const [active] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(photoUploads)
        .where(
          and(
            eq(photoUploads.userId, viewer.userId),
            isNull(photoUploads.finalKey),
            gt(photoUploads.expiresAt, now),
          ),
        );
      if ((active?.count ?? 0) >= 3) throw new PhotoError("too_many");
    }
    // A lapsed reservation may be mid-sweep: the cleanup deletes its objects
    // after letting go of the row, so reusing the key would let it delete
    // the upload (or accepted photo) that follows. A renewal gets a new key.
    const lapsed =
      existing &&
      (existing.temporaryDeletedAt !== null || existing.expiresAt <= now);
    const storageKey =
      existing && !lapsed
        ? existing.storageKey
        : photoKey(target.id, viewer.userId, input.contentType);
    // Keep the persisted window stable on fresh retries. Renew before a new
    // five-minute upload capability could outlive its reservation.
    const renew =
      existing &&
      (existing.temporaryDeletedAt !== null ||
        existing.expiresAt.getTime() <= now.getTime() + 5 * 60_000);
    const expiresAt = new Date(now.getTime() + 24 * 3_600_000);
    if (!existing) {
      await tx.insert(photoUploads).values({
        storageKey,
        requestId: input.requestId,
        requestHash,
        userId: viewer.userId,
        placeId: target.kind === "place" ? target.id : null,
        suggestionId: target.kind === "suggestion" ? target.id : null,
        routeId: target.kind === "route" ? target.id : null,
        contentType: input.contentType,
        sizeBytes: input.sizeBytes,
        expiresAt,
      });
    } else if (renew) {
      await tx
        .update(photoUploads)
        .set({ storageKey, expiresAt, temporaryDeletedAt: null })
        .where(eq(photoUploads.storageKey, existing.storageKey));
    }
    if (!existing || renew) {
      await recordAudit(
        {
          actorUserId: viewer.userId,
          action: existing
            ? "place_photo.upload_renewed"
            : "place_photo.upload_reserved",
          subjectType: target.kind === "route" ? "route" : "place",
          subjectId: target.id,
        },
        tx,
      );
    }
    const uploadUrl = await createUploadUrl(
      storageKey,
      input.contentType,
      input.sizeBytes,
    );
    return { status: "upload", uploadUrl, storageKey };
  });
}

async function checkPhotoTarget(
  db: Db | DbTransaction,
  viewer: MemberViewer,
  target: Exclude<PhotoTarget, { kind: "suggestion" }>,
): Promise<void> {
  if (target.kind === "route") {
    const moderator = requireModerator(viewer);
    const [route] = await db
      .select({ municipalityId: ecoRoutes.municipalityId })
      .from(ecoRoutes)
      .where(
        and(
          eq(ecoRoutes.id, target.id),
          or(
            eq(ecoRoutes.status, "pending"),
            eq(ecoRoutes.status, "published"),
          ),
        ),
      );
    if (!route) throw new PhotoError("not_found");
    assertModerates(moderator, route.municipalityId);
    return;
  }
  const [place] = await db
    .select({ id: places.id })
    .from(places)
    .where(visiblePlace(viewer.userId, target.id))
    .limit(1)
    .for("update");
  if (!place) throw new PhotoError("not_found");
}

/** Called within the transaction that writes the suggestion or route image. */
export async function finalizeReservedPhoto(
  tx: DbTransaction,
  viewer: MemberViewer,
  target: { suggestionId: string } | { routeId: string },
  storageKey: string,
  status: "pending" | "published",
): Promise<string> {
  const id = "suggestionId" in target ? target.suggestionId : target.routeId;
  if (!keyIssuedTo(env.BETTER_AUTH_SECRET, storageKey, id, viewer.userId)) {
    throw new PhotoError("invalid");
  }

  const [upload] = await tx
    .select()
    .from(photoUploads)
    .where(
      and(
        eq(photoUploads.storageKey, storageKey),
        eq(photoUploads.userId, viewer.userId),
        "suggestionId" in target
          ? eq(photoUploads.suggestionId, target.suggestionId)
          : eq(photoUploads.routeId, target.routeId),
      ),
    )
    .for("update");
  if (!upload || upload.finalKey || upload.expiresAt <= new Date()) {
    throw new PhotoError("invalid");
  }
  const normalized = await normalizeReservedPhoto(storageKey, upload);
  const finalKey = canonicalPhotoKey(id, storageKey);
  await putObject(finalKey, normalized, "image/webp");
  await tx
    .update(photoUploads)
    .set({ finalKey, status })
    .where(eq(photoUploads.storageKey, storageKey));
  return finalKey;
}

async function normalizeReservedPhoto(
  key: string,
  reservation: { sizeBytes: number; contentType: string },
): Promise<Uint8Array> {
  const stat = await statObject(key);
  if (
    !stat ||
    stat.size !== reservation.sizeBytes ||
    stat.size > MAX_PHOTO_BYTES ||
    stat.contentType !== reservation.contentType
  ) {
    throw new PhotoError("invalid");
  }
  const bytes = await getObjectBytes(key);
  if (bytes.byteLength !== reservation.sizeBytes)
    throw new PhotoError("invalid");
  try {
    return await normalizePhoto(bytes);
  } catch {
    throw new PhotoError("unsupported_type");
  }
}

/** The place a photo may be attached to, as this viewer is allowed to see it. */
function visiblePlace(userId: string, placeId: string) {
  return and(
    eq(places.id, placeId),
    or(
      eq(places.status, "published"),
      and(eq(places.status, "pending"), eq(places.createdByUserId, userId)),
    ),
  );
}

function reservationOwnedBy(
  storageKey: string,
  userId: string,
  placeId: string,
) {
  return and(
    eq(photoUploads.storageKey, storageKey),
    eq(photoUploads.userId, userId),
    eq(photoUploads.placeId, placeId),
  );
}

/**
 * Recording a photo that has finished uploading.
 *
 * Only staff with authority over the place's municipality publish directly.
 * Every other photograph waits for moderation, including an author's upload
 * to their own pending place. Contact verification is not publication authority.
 *
 * Reading, decoding and re-encoding the image happen outside any transaction.
 * That work takes as long as the photo is large, and holding a reservation and
 * a place row locked across it would stall every other upload while the pool
 * — ten connections — does the waiting. The cheap preflight gives an invalid
 * request a fast answer; the short transaction at the end re-checks everything
 * that could have changed and is the only place a decision is written.
 */
export async function attachPhoto(
  db: Db,
  viewer: MemberViewer,
  input: { placeId: string; storageKey: string },
): Promise<{ status: "published" | "pending" }> {
  // The key has to be one this server issued for this place *to this
  // person*; anything else is a client naming an object it does not own.
  if (
    !keyIssuedTo(
      env.BETTER_AUTH_SECRET,
      input.storageKey,
      input.placeId,
      viewer.userId,
    )
  ) {
    throw new PhotoError("invalid");
  }

  const owned = reservationOwnedBy(
    input.storageKey,
    viewer.userId,
    input.placeId,
  );
  // Preflight, unlocked. It exists to refuse bad input before downloading and
  // decoding gigabytes or writing an object; correctness comes from the
  // transaction below, which repeats every check under a row lock.
  const [reservation] = await db
    .select({
      finalKey: photoUploads.finalKey,
      status: photoUploads.status,
      expiresAt: photoUploads.expiresAt,
      contentType: photoUploads.contentType,
      sizeBytes: photoUploads.sizeBytes,
    })
    .from(photoUploads)
    .innerJoin(places, eq(places.id, photoUploads.placeId))
    .where(and(owned, visiblePlace(viewer.userId, input.placeId)))
    .limit(1);
  if (!reservation) {
    const [exists] = await db
      .select({ storageKey: photoUploads.storageKey })
      .from(photoUploads)
      .where(owned)
      .limit(1);
    throw new PhotoError(exists ? "not_found" : "invalid");
  }
  // Keep acknowledgement recovery independent of expiry and place visibility,
  // but only after the temporary key and reservation owner have been checked.
  if (reservation.finalKey) {
    if (!reservation.status) throw new PhotoError("invalid");
    return { status: reservation.status };
  }
  if (reservation.expiresAt <= new Date()) throw new PhotoError("invalid");

  const normalized = await normalizeReservedPhoto(
    input.storageKey,
    reservation,
  );
  // Publish a server-written object. Reusing the presigned PUT can only
  // change the temporary upload, never an already accepted photograph. The
  // key is derived from the temporary key, so two concurrent retries write
  // the same bytes to the same place instead of racing to different names.
  const finalKey = canonicalPhotoKey(input.placeId, input.storageKey);
  await putObject(finalKey, normalized, "image/webp");

  try {
    return await db.transaction(async (tx) => {
      const [upload] = await tx
        .select()
        .from(photoUploads)
        .where(owned)
        .limit(1)
        .for("update");
      if (!upload) throw new PhotoError("invalid");
      // Another request finished while this one was decoding. Its decision is
      // the answer, not a second row with the same object key.
      if (upload.finalKey) {
        if (!upload.status) throw new PhotoError("invalid");
        return { status: upload.status };
      }
      const [place] = await tx
        .select({ id: places.id, municipalityId: places.municipalityId })
        .from(places)
        .where(visiblePlace(viewer.userId, input.placeId))
        .limit(1)
        .for("update");
      if (!place) throw new PhotoError("not_found");
      if (upload.expiresAt <= new Date()) throw new PhotoError("invalid");
      const [published] = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(placePhotos)
        .where(
          and(
            eq(placePhotos.placeId, place.id),
            eq(placePhotos.status, "published"),
          ),
        );
      if ((published?.count ?? 0) >= MAX_PHOTOS_PER_PLACE)
        throw new PhotoError("too_many");
      // New photographs wait for review; only staff with authority over this
      // municipality publish directly. A verified contact is not that authority.
      const status = hasStaffAuthority(viewer, place.municipalityId)
        ? "published"
        : "pending";
      await tx.insert(placePhotos).values({
        placeId: place.id,
        uploadedByUserId: viewer.userId,
        storageKey: finalKey,
        status,
      });
      await tx
        .update(photoUploads)
        .set({ finalKey, status })
        .where(eq(photoUploads.storageKey, input.storageKey));
      await recordAudit(
        {
          actorUserId: viewer.userId,
          action: "place_photo.added",
          subjectType: "place",
          subjectId: place.id,
          municipalityId: place.municipalityId,
          metadata: { status },
        },
        tx,
      );
      if (status === "published") await scheduleOfflineSnapshotRebuild(tx);
      return { status };
    });
  } catch (error) {
    await discardUnreferencedObject(db, finalKey);
    throw error;
  }
}

/**
 * Removes a canonical object whose database transaction did not commit.
 *
 * A concurrent retry may have accepted the same key while this one was
 * rolling back, so the row is checked first: deleting it then would leave an
 * accepted photograph pointing at nothing. Cleanup is best effort — a failure
 * is logged with the key and swept up by the next expired-upload pass once
 * `finalKey` is still unset.
 */
async function discardUnreferencedObject(
  db: Db,
  finalKey: string,
): Promise<void> {
  try {
    const [accepted] = await db
      .select({ id: placePhotos.id })
      .from(placePhotos)
      .where(eq(placePhotos.storageKey, finalKey))
      .limit(1);
    if (accepted) return;
    await deleteObject(finalKey);
  } catch (error) {
    logError("places.photo_orphan_cleanup_failed", {
      finalKey,
      ...errorDetails(error),
    });
  }
}

/** The published photos of a place, as URLs a client can render. */
export async function placePhotoUrls(
  db: Db,
  viewer: Viewer,
  placeId: string,
): Promise<{
  photos: string[];
  attributions: Record<string, PhotoAttribution>;
}> {
  const rows = await db
    .select({
      storageKey: placePhotos.storageKey,
      attribution: placePhotos.attribution,
    })
    .from(placePhotos)
    .where(
      and(
        eq(placePhotos.placeId, placeId),
        eq(placePhotos.status, "published"),
        notBlockedAuthor(placePhotos.uploadedByUserId, viewer),
      ),
    )
    .orderBy(asc(placePhotos.createdAt))
    .limit(MAX_PHOTOS_PER_PLACE);

  const photos = await Promise.all(
    rows.map((row) =>
      imageUrl(row.storageKey, { width: 1200, height: 800, resize: "fill" }),
    ),
  );
  const attributions: Record<string, PhotoAttribution> = {};
  rows.forEach((row, index) => {
    const url = photos[index];
    if (row.attribution && url) attributions[url] = row.attribution;
  });
  return { photos, attributions };
}

function canonicalPhotoKey(placeId: string, storageKey: string): string {
  const digest = createHash("sha256").update(storageKey).digest("hex");
  return `published-photos/${placeId}/${digest}.webp`;
}

/** Expired temporary objects are removed; request bindings and receipts survive. */
export async function cleanupPhotoUploads(db: Db): Promise<number> {
  const expired = await db
    .select()
    .from(photoUploads)
    .where(
      and(
        lte(photoUploads.expiresAt, new Date()),
        isNull(photoUploads.temporaryDeletedAt),
      ),
    )
    .limit(50);
  let removed = 0;
  for (const upload of expired) {
    try {
      // Confirm the row is still a candidate, then let go of the lock. The
      // delete that follows is network I/O and must not hold a reservation row
      // while it runs; deletion is idempotent, so a concurrent sweep retrying
      // the same key is harmless.
      const current = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(photoUploads)
          .where(eq(photoUploads.storageKey, upload.storageKey))
          .limit(1)
          .for("update");
        if (!row || row.expiresAt > new Date() || row.temporaryDeletedAt) {
          return null;
        }
        return row;
      });
      if (!current) continue;

      await deleteObject(current.storageKey);
      const targetId =
        current.placeId ?? current.suggestionId ?? current.routeId;
      if (!current.finalKey && targetId) {
        // A failed finalization may have written its canonical object before
        // its database transaction rolled back. It is not an accepted photo.
        await deleteObject(canonicalPhotoKey(targetId, current.storageKey));
      }

      // Mark and audit only after the objects are gone. A crash between the
      // two leaves an unmarked, expired row whose object no longer exists;
      // the next sweep re-runs the deletion (a no-op) and finishes the record.
      // That partial state is preferable to a row marked deleted while its
      // object is still in the bucket, which nothing would ever clean up.
      const marked = await db.transaction(async (tx) => {
        const [row] = await tx
          .select()
          .from(photoUploads)
          .where(eq(photoUploads.storageKey, current.storageKey))
          .limit(1)
          .for("update");
        if (!row || row.expiresAt > new Date() || row.temporaryDeletedAt) {
          return false;
        }
        await tx
          .update(photoUploads)
          .set({ temporaryDeletedAt: new Date() })
          .where(eq(photoUploads.storageKey, row.storageKey));
        await recordAudit(
          {
            action: "place_photo.upload_expired",
            subjectType: row.routeId ? "route" : "place",
            subjectId: row.placeId ?? row.suggestionId ?? row.routeId,
          },
          tx,
        );
        return true;
      });
      if (marked) removed++;
    } catch (error) {
      logError("places.photo_cleanup_failed", {
        storageKey: upload.storageKey,
        ...errorDetails(error),
      });
    }
  }
  return removed;
}
