/**
 * Server-side client for MongoDB Atlas hybrid fact search (`/search-claims`)
 * and Time Series DDM calibration (`/analytics/ddm-calibration`) via the
 * atlas-relay service.
 *
 * Fails open when unconfigured so existing Firestore/admin browsing keeps
 * working identically in preview and offline environments.
 */

export interface AtlasClaimSearchHit {
  fact_id: string;
  category?: string;
  sub_category?: string;
  specialty?: string;
  status?: string;
  content_rating?: string;
  angle?: string;
  question: string;
  content_fingerprint?: string;
  score: number;
}

export interface AtlasClaimSearchRequest {
  query: string;
  status?: string;
  contentRating?: string;
  specialty?: string;
  limit?: number;
}

export interface AtlasClaimSearchResponse {
  configured: boolean;
  query: string;
  hits: AtlasClaimSearchHit[];
  error?: string;
}

export interface AtlasSearchEnv {
  ATLAS_RELAY_URL?: string;
  ATLAS_LOOKUP_URL?: string;
  ATLAS_ACCESS_CLIENT_ID?: string;
  ATLAS_ACCESS_CLIENT_SECRET?: string;
  ATLAS_ADMIN_SHARED_SECRET?: string;
}

const SEARCH_TIMEOUT_MS = 2500;
const CALIBRATION_TIMEOUT_MS = 5000;
const MAX_RESPONSE_BYTES = 256_000;
const LOOPBACK_HOSTS = new Set(["127.0.0.1", "localhost"]);
const KNOWN_RELAY_PATHS = new Set([
  "",
  "/",
  "/lookup",
  "/search-claims",
  "/analytics/ddm-calibration",
  "/telemetry/rounds",
]);

function isLoopbackHttp(url: URL): boolean {
  return url.protocol === "http:" && LOOPBACK_HOSTS.has(url.hostname);
}

/**
 * Resolves a relay endpoint URL from `ATLAS_RELAY_URL` or derives it from
 * `ATLAS_LOOKUP_URL`'s origin. Rewrites any known relay path to `targetPath`
 * and enforces HTTPS for non-loopback origins.
 */
export function resolveAtlasRelayEndpoint(env: AtlasSearchEnv, targetPath: string): URL | null {
  const raw = env.ATLAS_RELAY_URL?.trim() || env.ATLAS_LOOKUP_URL?.trim();
  if (!raw) return null;
  try {
    const url = new URL(raw);
    if (url.username || url.password || url.search || url.hash) return null;
    if (url.protocol !== "https:" && !isLoopbackHttp(url)) return null;
    if (!KNOWN_RELAY_PATHS.has(url.pathname)) return null;
    url.pathname = targetPath;
    return url;
  } catch {
    return null;
  }
}

/**
 * Resolves the `/search-claims` URL from `ATLAS_RELAY_URL` or derives it from
 * `ATLAS_LOOKUP_URL`'s origin. Enforces HTTPS for non-loopback origins.
 */
export function resolveAtlasClaimSearchUrl(env: AtlasSearchEnv): URL | null {
  return resolveAtlasRelayEndpoint(env, "/search-claims");
}

function buildRelayHeaders(env: AtlasSearchEnv, url: URL): Record<string, string> | null {
  const clientId = env.ATLAS_ACCESS_CLIENT_ID?.trim();
  const clientSecret = env.ATLAS_ACCESS_CLIENT_SECRET?.trim();
  if (!isLoopbackHttp(url) && (!clientId || !clientSecret)) return null;

  const headers: Record<string, string> = { "Content-Type": "application/json" };
  if (clientId && clientSecret) {
    headers["CF-Access-Client-Id"] = clientId;
    headers["CF-Access-Client-Secret"] = clientSecret;
  }
  const adminSecret = env.ATLAS_ADMIN_SHARED_SECRET?.trim();
  if (adminSecret) {
    headers["X-Atlas-Admin-Key"] = adminSecret;
  }
  return headers;
}

async function readBoundedJson(response: Response, maxBytes = MAX_RESPONSE_BYTES): Promise<unknown | null> {
  const contentLength = Number(response.headers.get("content-length"));
  if (Number.isFinite(contentLength) && contentLength > maxBytes) {
    void response.body?.cancel().catch(() => undefined);
    return null;
  }
  if (!response.body) {
    const text = await response.text();
    if (text.length > maxBytes) return null;
    return JSON.parse(text);
  }
  const reader = response.body.getReader();
  const buffer = new Uint8Array(maxBytes);
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) return JSON.parse(new TextDecoder().decode(buffer.subarray(0, size)));
      if (size + value.byteLength > buffer.length) {
        void reader.cancel().catch(() => undefined);
        return null;
      }
      buffer.set(value, size);
      size += value.byteLength;
    }
  } finally {
    reader.releaseLock();
  }
}

function isFiniteNumber(value: unknown): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

function isValidHit(raw: unknown): raw is AtlasClaimSearchHit {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const hit = raw as Record<string, unknown>;
  const optionalStrings = [
    hit.category,
    hit.sub_category,
    hit.specialty,
    hit.status,
    hit.content_rating,
    hit.angle,
    hit.content_fingerprint,
  ];
  return (
    typeof hit.fact_id === "string" &&
    hit.fact_id.length > 0 &&
    typeof hit.question === "string" &&
    isFiniteNumber(hit.score) &&
    optionalStrings.every((value) => value === undefined || typeof value === "string")
  );
}

export interface AtlasSurpriseCalibrationRow {
  surprise_factor: number;
  samples: number;
  correctRate: number;
  timeoutRate: number;
  disputeRate: number;
  avgLatencyMs: number | null;
}

export interface AtlasQuestionAnomalyRow {
  question_id: string;
  kind: string;
  category: string;
  surprise_factor?: number;
  samples: number;
  correctRate: number;
  timeoutRate: number;
  disputeRate: number;
  avgLatencyMs: number | null;
}

export interface AtlasDdmCalibrationRequest {
  days?: 7 | 30 | 90;
  minSamples?: number;
  anomalyLimit?: number;
}

export interface AtlasDdmCalibrationResponse {
  configured: boolean;
  windowDays: number;
  generatedAt?: string;
  bySurprise: AtlasSurpriseCalibrationRow[];
  anomalies: AtlasQuestionAnomalyRow[];
  error?: string;
}

function isValidSurpriseRow(raw: unknown): raw is AtlasSurpriseCalibrationRow {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const row = raw as Record<string, unknown>;
  return (
    isFiniteNumber(row.surprise_factor) &&
    isFiniteNumber(row.samples) &&
    isFiniteNumber(row.correctRate) &&
    isFiniteNumber(row.timeoutRate) &&
    isFiniteNumber(row.disputeRate) &&
    (row.avgLatencyMs === null || isFiniteNumber(row.avgLatencyMs))
  );
}

function isValidAnomalyRow(raw: unknown): raw is AtlasQuestionAnomalyRow {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) return false;
  const row = raw as Record<string, unknown>;
  return (
    typeof row.question_id === "string" &&
    row.question_id.length > 0 &&
    typeof row.kind === "string" &&
    typeof row.category === "string" &&
    (row.surprise_factor === undefined || isFiniteNumber(row.surprise_factor)) &&
    isFiniteNumber(row.samples) &&
    isFiniteNumber(row.correctRate) &&
    isFiniteNumber(row.timeoutRate) &&
    isFiniteNumber(row.disputeRate) &&
    (row.avgLatencyMs === null || isFiniteNumber(row.avgLatencyMs))
  );
}

/**
 * Fetches DDM surprise-factor calibration and question anomaly rollups from
 * the Atlas Time Series telemetry plane (`mol_atlas_telemetry.round_outcomes`).
 * Fails open when unconfigured or unreachable.
 */
export async function fetchAtlasDdmCalibration(
  input: AtlasDdmCalibrationRequest = {},
  env: AtlasSearchEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<AtlasDdmCalibrationResponse> {
  const windowDays = input.days ?? 30;
  const url = resolveAtlasRelayEndpoint(env, "/analytics/ddm-calibration");
  if (!url) {
    return { configured: false, windowDays, bySurprise: [], anomalies: [] };
  }
  const headers = buildRelayHeaders(env, url);
  if (!headers) {
    return { configured: false, windowDays, bySurprise: [], anomalies: [] };
  }

  try {
    const response = await fetchImpl(url.toString(), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(CALIBRATION_TIMEOUT_MS),
      headers,
      body: JSON.stringify({
        days: windowDays,
        ...(input.minSamples !== undefined ? { minSamples: input.minSamples } : {}),
        ...(input.anomalyLimit !== undefined ? { anomalyLimit: input.anomalyLimit } : {}),
      }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      return { configured: true, windowDays, bySurprise: [], anomalies: [], error: "atlas_calibration_unavailable" };
    }
    const raw = await readBoundedJson(response);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { configured: true, windowDays, bySurprise: [], anomalies: [], error: "atlas_calibration_unavailable" };
    }
    const body = raw as {
      windowDays?: unknown;
      generatedAt?: unknown;
      bySurprise?: unknown;
      anomalies?: unknown;
    };
    if (!Array.isArray(body.bySurprise) || !Array.isArray(body.anomalies)) {
      return { configured: true, windowDays, bySurprise: [], anomalies: [], error: "atlas_calibration_unavailable" };
    }
    return {
      configured: true,
      windowDays: isFiniteNumber(body.windowDays) ? body.windowDays : windowDays,
      generatedAt: typeof body.generatedAt === "string" ? body.generatedAt : undefined,
      bySurprise: body.bySurprise.filter(isValidSurpriseRow),
      anomalies: body.anomalies.filter(isValidAnomalyRow),
    };
  } catch {
    return { configured: true, windowDays, bySurprise: [], anomalies: [], error: "atlas_calibration_unavailable" };
  }
}

/**
 * Queries the Atlas hybrid search relay for semantically similar fact claims.
 */
export async function searchAtlasClaims(
  input: AtlasClaimSearchRequest,
  env: AtlasSearchEnv = process.env,
  fetchImpl: typeof fetch = fetch,
): Promise<AtlasClaimSearchResponse> {
  const query = input.query.trim();
  const url = resolveAtlasClaimSearchUrl(env);
  if (!url) {
    return { configured: false, query, hits: [] };
  }
  const headers = buildRelayHeaders(env, url);
  if (!headers) {
    return { configured: false, query, hits: [] };
  }

  try {
    const response = await fetchImpl(url.toString(), {
      method: "POST",
      redirect: "error",
      signal: AbortSignal.timeout(SEARCH_TIMEOUT_MS),
      headers,
      body: JSON.stringify({
        query,
        ...(input.status ? { status: input.status } : {}),
        ...(input.contentRating ? { contentRating: input.contentRating } : {}),
        ...(input.specialty ? { specialty: input.specialty } : {}),
        ...(input.limit !== undefined ? { limit: input.limit } : {}),
      }),
    });
    if (!response.ok) {
      void response.body?.cancel().catch(() => undefined);
      return { configured: true, query, hits: [], error: "atlas_search_unavailable" };
    }
    const raw = await readBoundedJson(response);
    if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
      return { configured: true, query, hits: [], error: "atlas_search_unavailable" };
    }
    const body = raw as { hits?: unknown };
    if (!Array.isArray(body.hits)) {
      return { configured: true, query, hits: [], error: "atlas_search_unavailable" };
    }
    return {
      configured: true,
      query,
      hits: body.hits.filter(isValidHit),
    };
  } catch {
    return { configured: true, query, hits: [], error: "atlas_search_unavailable" };
  }
}
