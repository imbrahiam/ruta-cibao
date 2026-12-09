import { useQueryClient } from "@tanstack/react-query";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { useCallback, useRef, useState } from "react";
import { useMe } from "@/features/auth/session";
import { createSessionApiClient, orpc } from "@/lib/api";
import { requestId } from "@/lib/ids";

/** Longest edge of a profile photo; it is only ever shown small. */
const MAX_EDGE = 384;
/** What the server accepts, as JPEG bytes (the base64 limit is 256 000 characters). */
const MAX_BYTES = 192_000;
const QUALITIES = [0.8, 0.6, 0.4] as const;

export type PhotoSource = "camera" | "library";

export type ProfilePhotoResult =
  | "saved"
  | "cancelled"
  | "denied"
  | "failed"
  | "signedOut";

function jpegBytes(base64: string): number {
  const padding = base64.endsWith("==") ? 2 : base64.endsWith("=") ? 1 : 0;
  return (base64.length * 3) / 4 - padding;
}

/** Picks, shrinks to 384 points and 192 kB at most, drops EXIF, returns base64 JPEG. */
async function preparePhoto(
  source: PhotoSource,
): Promise<"cancelled" | "denied" | { jpeg: string }> {
  if (source === "camera") {
    const permission = await ImagePicker.requestCameraPermissionsAsync();
    if (!permission.granted) return "denied";
  }
  const options: ImagePicker.ImagePickerOptions = {
    mediaTypes: ["images"],
    quality: 1,
    exif: false,
  };
  const picked =
    source === "camera"
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  const asset = picked.canceled ? null : picked.assets[0];
  if (!asset) return "cancelled";

  const context = ImageManipulator.manipulate(asset.uri);
  if (Math.max(asset.width, asset.height) > MAX_EDGE) {
    context.resize(
      asset.width >= asset.height ? { width: MAX_EDGE } : { height: MAX_EDGE },
    );
  }
  const image = await context.renderAsync();
  for (const compress of QUALITIES) {
    const saved = await image.saveAsync({
      format: SaveFormat.JPEG,
      compress,
      base64: true,
    });
    if (saved.base64 && jpegBytes(saved.base64) <= MAX_BYTES) {
      return { jpeg: saved.base64 };
    }
  }
  throw new Error("profile photo too large");
}

/**
 * Changing the profile photo: pick, shrink on the phone, send as base64 JPEG.
 * The result only lands if the same person is still signed in when it returns.
 */
export function useProfilePhoto() {
  const { me } = useMe();
  const queryClient = useQueryClient();
  const [saving, setSaving] = useState(false);
  const inFlight = useRef(false);
  const owner = useRef<string | null>(null);
  owner.current = me?.kind === "member" ? me.userId : null;

  const change = useCallback(
    async (source: PhotoSource): Promise<ProfilePhotoResult> => {
      const startedAs = owner.current;
      if (!startedAs) return "signedOut";
      if (inFlight.current) return "cancelled";
      inFlight.current = true;
      setSaving(true);
      try {
        const prepared = await preparePhoto(source);
        if (typeof prepared === "string") return prepared;
        if (owner.current !== startedAs) return "signedOut";
        const client = createSessionApiClient(() => ({
          "x-expected-user-id": startedAs,
        }));
        await client.me.updatePhoto({
          requestId: requestId(),
          jpeg: prepared.jpeg,
        });
        if (owner.current !== startedAs) return "signedOut";
        await queryClient.invalidateQueries({
          queryKey: orpc.me.get.queryKey(),
        });
        return "saved";
      } catch {
        return "failed";
      } finally {
        inFlight.current = false;
        setSaving(false);
      }
    },
    [queryClient],
  );

  return { change, saving };
}
