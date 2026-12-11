import { describe, expect, test } from "bun:test";
import type { SubmitPlaceInput } from "@ruta/contracts";
import type { MemberViewer } from "@/modules/access/viewer";
import { submitPlace } from "@/modules/places/submit-place";

const viewer = {
  kind: "member",
  userId: "synthetic",
} as unknown as MemberViewer;

function draft(photoStorageKeys: string[]): SubmitPlaceInput {
  return {
    requestId: crypto.randomUUID(),
    name: "Farmacia San José",
    description: "Farmacia comunitaria frente al parque municipal.",
    categoryId: "salud",
    location: { lng: -71.35, lat: 19.48 },
    locationSource: "map",
    photoStorageKeys,
  };
}

/** Both refusals happen before any database work, so no connection is needed. */
describe("place submission photo rules", () => {
  test("no photo is refused as photo_required", async () => {
    await expect(submitPlace(viewer, draft([]))).rejects.toMatchObject({
      reason: "photo_required",
    });
  });

  test("a repeated key is refused as invalid_photo", async () => {
    await expect(submitPlace(viewer, draft(["a", "a"]))).rejects.toMatchObject({
      reason: "invalid_photo",
    });
  });

  test("more than three photos are refused as invalid_photo", async () => {
    await expect(
      submitPlace(viewer, draft(["a", "b", "c", "d"])),
    ).rejects.toMatchObject({ reason: "invalid_photo" });
  });
});
