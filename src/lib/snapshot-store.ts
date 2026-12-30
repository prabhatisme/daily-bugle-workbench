import { getDemoSnapshot } from "./demo-loader";
import { DailyEditionSnapshot, DailyEditionSnapshotSchema } from "./schemas";

const BUCKET_NAME_RX = /^[a-z0-9][a-z0-9._-]{1,61}[a-z0-9]$/;
const CACHE_TTL_MS = 5 * 60 * 1000; // 5 minutes

interface CachedToken {
  accessToken: string;
  expiresAtMs: number;
}

interface CachedLiveSnapshot {
  snapshot: DailyEditionSnapshot;
  fetchedAtMs: number;
}

let cachedToken: CachedToken | null = null;
let cachedLiveSnapshot: CachedLiveSnapshot | null = null;

function getBucketConfig(): { bucket: string; objectName: string } | null {
  const bucket = process.env.GCS_SNAPSHOT_BUCKET?.trim();
  if (!bucket) return null;
  if (!BUCKET_NAME_RX.test(bucket)) {
    console.warn(`[snapshot-store] Ignoring invalid GCS_SNAPSHOT_BUCKET: ${bucket}`);
    return null;
  }
  const objectName =
    process.env.GCS_SNAPSHOT_OBJECT?.trim() || "latest-snapshot.json";
  return { bucket, objectName };
}

/**
 * Retrieves an OAuth2 access token from the Cloud Run / GCE Metadata Server.
 * Returns null cleanly when running locally outside GCP.
 */
async function getGcpAccessToken(): Promise<string | null> {
  if (cachedToken && Date.now() < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.accessToken;
  }

  try {
    const res = await fetch(
      "http://metadata.google.internal/computeMetadata/v1/instance/service-accounts/default/token",
      {
        headers: { "Metadata-Flavor": "Google" },
        signal: AbortSignal.timeout(2500),
      }
    );
    if (!res.ok) return null;
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
    };
    if (!data.access_token) return null;

    cachedToken = {
      accessToken: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in ?? 300) * 1000,
    };
    return cachedToken.accessToken;
  } catch {
    return null;
  }
}

/**
 * Returns the latest live snapshot from GCS (with 5-minute in-memory cache),
 * falling back cleanly to the baked-in Public Demo Mode snapshot whenever
 * GCS_SNAPSHOT_BUCKET is unset, empty (404), or unreachable.
 */
export async function getActiveSnapshot(): Promise<DailyEditionSnapshot> {
  const cfg = getBucketConfig();
  if (!cfg) {
    return getDemoSnapshot();
  }

  if (
    cachedLiveSnapshot &&
    Date.now() - cachedLiveSnapshot.fetchedAtMs < CACHE_TTL_MS
  ) {
    return cachedLiveSnapshot.snapshot;
  }

  try {
    const token = await getGcpAccessToken();
    if (!token) {
      return getDemoSnapshot();
    }

    const url = `https://storage.googleapis.com/storage/v1/b/${cfg.bucket}/o/${encodeURIComponent(
      cfg.objectName
    )}?alt=media`;

    const res = await fetch(url, {
      headers: { Authorization: `Bearer ${token}` },
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });

    if (res.status === 404) {
      return getDemoSnapshot();
    }
    if (!res.ok) {
      console.warn(`[snapshot-store] GCS read failed with HTTP ${res.status}`);
      return cachedLiveSnapshot?.snapshot ?? getDemoSnapshot();
    }

    const raw = await res.json();
    const parsed = DailyEditionSnapshotSchema.parse(raw);
    cachedLiveSnapshot = { snapshot: parsed, fetchedAtMs: Date.now() };
    return parsed;
  } catch (err) {
    console.warn(
      "[snapshot-store] Falling back to demo snapshot:",
      err instanceof Error ? err.message : String(err)
    );
    return cachedLiveSnapshot?.snapshot ?? getDemoSnapshot();
  }
}

/**
 * Persists a freshly generated live snapshot to GCS and refreshes the in-memory cache.
 */
export async function saveLiveSnapshot(
  snapshot: DailyEditionSnapshot
): Promise<{ persisted: boolean; bucket?: string; objectName?: string; reason?: string }> {
  const validated = DailyEditionSnapshotSchema.parse(snapshot);
  cachedLiveSnapshot = { snapshot: validated, fetchedAtMs: Date.now() };

  const cfg = getBucketConfig();
  if (!cfg) {
    return { persisted: false, reason: "GCS_SNAPSHOT_BUCKET is not configured" };
  }

  const token = await getGcpAccessToken();
  if (!token) {
    return {
      persisted: false,
      bucket: cfg.bucket,
      objectName: cfg.objectName,
      reason: "GCP metadata server unavailable (local runtime)",
    };
  }

  const uploadUrl = `https://storage.googleapis.com/upload/storage/v1/b/${cfg.bucket}/o?uploadType=media&name=${encodeURIComponent(
    cfg.objectName
  )}`;

  const res = await fetch(uploadUrl, {
    method: "POST",
    headers: {
      Authorization: `Bearer ${token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify(validated, null, 2),
    signal: AbortSignal.timeout(10000),
  });

  if (!res.ok) {
    throw new Error(`GCS upload failed with HTTP ${res.status}`);
  }

  return { persisted: true, bucket: cfg.bucket, objectName: cfg.objectName };
}
