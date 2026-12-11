import {
  type OfflineManifest,
  type OfflineSnapshot,
  offlineManifestOutput,
  offlineSnapshotSchema,
} from "@ruta/contracts";
import { CryptoDigestAlgorithm, digest } from "expo-crypto";

type DownloadStage =
  | "fetching_manifest"
  | "downloading"
  | "validating"
  | "indexing";

export type DownloadProgress = {
  stage: DownloadStage;
  /** Overall 0..1 progress across manifest, download, validation and SQLite indexing. */
  fraction: number;
  loadedBytes?: number;
  totalBytes?: number;
};

export type OfflineValidationErrorCode =
  | "invalid_manifest"
  | "origin_mismatch"
  | "size_mismatch"
  | "checksum_mismatch"
  | "invalid_json"
  | "schema_invalid"
  | "version_mismatch"
  | "revoked"
  | "network";

export class OfflineValidationError extends Error {
  constructor(
    readonly code: OfflineValidationErrorCode,
    message: string,
  ) {
    super(message);
    this.name = "OfflineValidationError";
  }
}

async function validateOfflineSnapshotBytes(
  bytes: Uint8Array<ArrayBuffer>,
  manifest: OfflineManifest,
  snapshotUrl: URL,
  expectedOrigin: string,
): Promise<OfflineSnapshot> {
  const expected = new URL(expectedOrigin);
  if (snapshotUrl.origin !== expected.origin) {
    throw new OfflineValidationError(
      "origin_mismatch",
      `Snapshot URL origin ${snapshotUrl.origin} does not match expected origin ${expected.origin}.`,
    );
  }

  if (bytes.byteLength !== manifest.snapshotBytes) {
    throw new OfflineValidationError(
      "size_mismatch",
      `Snapshot byte length ${bytes.byteLength} does not match manifest size ${manifest.snapshotBytes}.`,
    );
  }

  const hash = await digest(CryptoDigestAlgorithm.SHA256, bytes);
  const actualSha256 = Array.from(new Uint8Array(hash), (byte) =>
    byte.toString(16).padStart(2, "0"),
  ).join("");
  if (actualSha256 !== manifest.snapshotSha256.toLowerCase()) {
    throw new OfflineValidationError(
      "checksum_mismatch",
      `Snapshot SHA-256 ${actualSha256} does not match manifest ${manifest.snapshotSha256}.`,
    );
  }

  let decoded: unknown;
  try {
    const text = new TextDecoder("utf-8", { fatal: true }).decode(bytes);
    decoded = JSON.parse(text);
  } catch {
    throw new OfflineValidationError(
      "invalid_json",
      "Offline snapshot payload is not valid UTF-8 JSON.",
    );
  }

  const snapshotResult = offlineSnapshotSchema.safeParse(decoded);
  if (!snapshotResult.success) {
    throw new OfflineValidationError(
      "schema_invalid",
      `Offline snapshot failed schema v1 validation: ${snapshotResult.error.issues[0]?.message ?? "invalid shape"}`,
    );
  }
  const snapshot = snapshotResult.data;

  if (snapshot.version !== manifest.version) {
    throw new OfflineValidationError(
      "version_mismatch",
      `Snapshot version ${snapshot.version} does not match manifest version ${manifest.version}.`,
    );
  }

  return snapshot;
}

/**
 * Fetches the current manifest and snapshot bytes from the API origin,
 * streaming progress and running full checksum + schema validation.
 */
export async function fetchAndValidateOfflineSnapshot(
  origin: string,
  onProgress: (progress: DownloadProgress) => void,
): Promise<{ manifest: OfflineManifest; snapshot: OfflineSnapshot }> {
  const cleanOrigin = origin.replace(/\/+$/, "");
  onProgress({ stage: "fetching_manifest", fraction: 0.02 });

  let manifestResponse: Response;
  try {
    manifestResponse = await fetch(`${cleanOrigin}/api/rpc/offline/manifest`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "cache-control": "no-store",
      },
      body: JSON.stringify({ json: null }),
    });
  } catch {
    throw new OfflineValidationError(
      "network",
      "Could not reach server to fetch offline manifest.",
    );
  }

  if (!manifestResponse.ok) {
    throw new OfflineValidationError(
      manifestResponse.status === 410 ? "revoked" : "network",
      `Manifest request failed with status ${manifestResponse.status}.`,
    );
  }

  const body: unknown = await manifestResponse.json();
  const rawManifest =
    body && typeof body === "object" && "json" in body ? body.json : body;
  const parsed = offlineManifestOutput.safeParse(rawManifest);
  if (!parsed.success) {
    throw new OfflineValidationError(
      "invalid_manifest",
      "Server returned an invalid offline manifest.",
    );
  }
  const manifest = parsed.data;

  const totalBytes = manifest.snapshotBytes;
  onProgress({
    stage: "downloading",
    fraction: 0.08,
    loadedBytes: 0,
    totalBytes,
  });

  // Validate the manifest URL path before requesting bytes.
  let manifestUrl: URL;
  try {
    manifestUrl = new URL(manifest.snapshotUrl);
  } catch {
    throw new OfflineValidationError(
      "origin_mismatch",
      "Invalid snapshotUrl in manifest.",
    );
  }
  if (!manifestUrl.pathname.startsWith("/api/offline/snapshots/")) {
    throw new OfflineValidationError(
      "origin_mismatch",
      "Invalid snapshotUrl path in manifest.",
    );
  }

  let snapshotResponse: Response;
  try {
    snapshotResponse = await fetch(manifest.snapshotUrl, {
      method: "GET",
      headers: { "cache-control": "no-store" },
    });
  } catch {
    throw new OfflineValidationError(
      "network",
      "Could not download offline snapshot bytes.",
    );
  }

  if (snapshotResponse.status === 410) {
    throw new OfflineValidationError(
      "revoked",
      "Offline snapshot version was revoked.",
    );
  }
  if (!snapshotResponse.ok) {
    throw new OfflineValidationError(
      "network",
      `Snapshot download failed with HTTP ${snapshotResponse.status}.`,
    );
  }

  let bytes: Uint8Array<ArrayBuffer>;
  const reader = snapshotResponse.body?.getReader?.();
  if (reader) {
    const chunks: Uint8Array[] = [];
    let loaded = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (value) {
        chunks.push(value);
        loaded += value.byteLength;
        const downloadRatio =
          totalBytes > 0 ? Math.min(1, loaded / totalBytes) : 0.5;
        onProgress({
          stage: "downloading",
          fraction: 0.08 + downloadRatio * 0.62,
          loadedBytes: loaded,
          totalBytes,
        });
      }
    }
    bytes = new Uint8Array(loaded);
    let offset = 0;
    for (const chunk of chunks) {
      bytes.set(chunk, offset);
      offset += chunk.byteLength;
    }
  } else {
    const buffer = await snapshotResponse.arrayBuffer();
    bytes = new Uint8Array(buffer);
    onProgress({
      stage: "downloading",
      fraction: 0.7,
      loadedBytes: bytes.byteLength,
      totalBytes,
    });
  }

  onProgress({
    stage: "validating",
    fraction: 0.74,
    loadedBytes: bytes.byteLength,
    totalBytes,
  });

  const snapshot = await validateOfflineSnapshotBytes(
    bytes,
    manifest,
    manifestUrl,
    cleanOrigin,
  );
  return { manifest, snapshot };
}
