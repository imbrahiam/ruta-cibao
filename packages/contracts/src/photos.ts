import { z } from "zod";

export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
export const photoContentType = z.enum([
  "image/jpeg",
  "image/png",
  "image/webp",
]);

export const photoUploadFields = {
  requestId: z.uuid(),
  contentType: photoContentType,
  sizeBytes: z.number().int().positive().max(MAX_PHOTO_BYTES),
};

export const commonsPhotoAttribution = z.object({
  source: z.literal("commons"),
  author: z.string().trim().min(1).max(200),
  license: z.string().trim().min(1).max(100),
  sourceUrl: z.url({
    protocol: /^https$/,
    hostname: /^commons\.wikimedia\.org$/,
  }),
});

export const photoAttribution = z.discriminatedUnion("source", [
  commonsPhotoAttribution,
  z.object({
    source: z.literal("google"),
    author: z.string(),
    license: z.null(),
    sourceUrl: z.url({ protocol: /^https$/ }).nullable(),
  }),
]);

export type PhotoAttribution = z.infer<typeof photoAttribution>;
