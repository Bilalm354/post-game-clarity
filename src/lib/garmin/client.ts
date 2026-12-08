import crypto from 'node:crypto';
import { generateMatchId } from '../dedup';
import { computeMatchMetrics } from '../metrics';
import { parseFitBuffer } from '../parsers/fitParser';
import type { GarminSyncResponse, MatchRecord } from '../types';
import {
  type GarminActivitySummary,
  isFootballActivity,
  parseGarminStartTime,
} from './filter';
import { extractFitBytes } from './fitExtract';

const DEFAULT_GARMIN_API_BASE = 'https://personal.connectapi.garmin.com';
const TOKEN_REFRESH_MARGIN_MS = 5 * 60 * 1000; // 5 minutes
const DEFAULT_TOKEN_TTL_MS = 20 * 60 * 60 * 1000; // 20 hours fallback

function getGarminBaseUrl(): string {
  return (
    (process.env.GARMIN_API_BASE ?? '').trim().replace(/\/+$/, '') ||
    DEFAULT_GARMIN_API_BASE
  );
}

export type GarminErrorCode =
  | 'AUTH_INVALID'
  | 'RATE_LIMITED'
  | 'UPSTREAM_ERROR';

export class GarminApiError extends Error {
  status: number;
  code: GarminErrorCode;

  constructor(message: string, status: number, code: GarminErrorCode) {
    super(message);
    this.name = 'GarminApiError';
    this.status = status;
    this.code = code;
  }
}

interface CachedToken {
  token: string;
  expiresAtMs: number;
  keyHash: string;
}

let cachedToken: CachedToken | null = null;

function hashApiKey(apiKey: string): string {
  return crypto.createHash('sha256').update(apiKey).digest('hex');
}

function decodeJwtExpiryMs(jwt: string): number | null {
  const parts = jwt.split('.');
  if (parts.length !== 3) return null;
  try {
    const payloadJson = Buffer.from(parts[1], 'base64url').toString('utf8');
    const payload = JSON.parse(payloadJson) as { exp?: unknown };
    if (typeof payload.exp === 'number' && Number.isFinite(payload.exp)) {
      return payload.exp * 1000;
    }
    return null;
  } catch {
    return null;
  }
}

/**
 * Garmin's Personal API token endpoint returns bare JWT text (or JSON in wrappers).
 */
export function parseGarminJwtToken(
  rawBody: string,
  nowMs: number = Date.now()
): { token: string; expiresAtMs: number } {
  const trimmed = rawBody.trim();
  if (!trimmed) {
    throw new GarminApiError(
      'Garmin Personal API token endpoint returned an empty response.',
      502,
      'UPSTREAM_ERROR'
    );
  }

  let token = trimmed;
  if (trimmed.startsWith('{')) {
    try {
      const parsed = JSON.parse(trimmed) as {
        access_token?: string;
        token?: string;
        accessToken?: string;
      };
      const candidate =
        parsed.access_token ?? parsed.token ?? parsed.accessToken;
      if (typeof candidate === 'string' && candidate.trim().length > 0) {
        token = candidate.trim();
      }
    } catch {
      // Fall through to trimmed token handling
    }
  } else if (trimmed.startsWith('"') && trimmed.endsWith('"')) {
    try {
      const unquoted = JSON.parse(trimmed) as unknown;
      if (typeof unquoted === 'string') {
        token = unquoted.trim();
      }
    } catch {
      // Keep trimmed
    }
  }

  if (!token) {
    throw new GarminApiError(
      'Failed to parse access token from Garmin response.',
      502,
      'UPSTREAM_ERROR'
    );
  }

  const jwtExpMs = decodeJwtExpiryMs(token);
  const expiresAtMs =
    jwtExpMs != null && jwtExpMs > nowMs
      ? jwtExpMs
      : nowMs + DEFAULT_TOKEN_TTL_MS;

  return { token, expiresAtMs };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function fetchWithRetry(
  url: string,
  init: RequestInit
): Promise<Response> {
  let attempt = 0;
  let currentInit = init;

  while (true) {
    const res = await fetch(url, {
      ...currentInit,
      cache: 'no-store',
    });

    if (res.status === 406 && attempt === 0) {
      const headers = new Headers(currentInit.headers);
      headers.set('Accept', '*/*');
      currentInit = { ...currentInit, headers };
      attempt += 1;
      continue;
    }

    if (
      (res.status === 429 || res.status === 502 || res.status === 503 || res.status === 504) &&
      attempt < 2
    ) {
      const retryAfterSec = Number(res.headers.get('retry-after') ?? '1');
      const delayMs = Math.min(
        3000,
        Math.max(400, (Number.isFinite(retryAfterSec) ? retryAfterSec : 1) * 1000)
      );
      await sleep(delayMs);
      attempt += 1;
      continue;
    }

    return res;
  }
}

async function obtainAccessToken(
  apiKey: string,
  forceRefresh = false
): Promise<string> {
  const keyHash = hashApiKey(apiKey);
  const now = Date.now();

  if (
    !forceRefresh &&
    cachedToken &&
    cachedToken.keyHash === keyHash &&
    cachedToken.expiresAtMs - TOKEN_REFRESH_MARGIN_MS > now
  ) {
    return cachedToken.token;
  }

  const url = `${getGarminBaseUrl()}/personalapitoken-service/personal-api/personal-api-key/token`;
  const res = await fetchWithRetry(url, {
    method: 'POST',
    headers: {
      Authorization: `ApiKey ${apiKey}`,
      Accept: 'application/json, text/plain, */*',
    },
  });

  if (res.status === 401 || res.status === 403) {
    cachedToken = null;
    throw new GarminApiError(
      'Garmin Personal API key is invalid, revoked, or expired. Create a new key in Garmin Connect Settings.',
      401,
      'AUTH_INVALID'
    );
  }

  if (res.status === 429) {
    throw new GarminApiError(
      'Garmin API rate limit reached while obtaining access token. Try again shortly.',
      429,
      'RATE_LIMITED'
    );
  }

  if (!res.ok) {
    throw new GarminApiError(
      `Garmin token exchange failed with status ${res.status}.`,
      res.status,
      'UPSTREAM_ERROR'
    );
  }

  const rawBody = await res.text();
  const parsed = parseGarminJwtToken(rawBody, now);
  cachedToken = {
    token: parsed.token,
    expiresAtMs: parsed.expiresAtMs,
    keyHash,
  };
  return parsed.token;
}

async function garminAuthorizedFetch(
  apiKey: string,
  path: string,
  accept = 'application/json'
): Promise<Response> {
  const baseUrl = getGarminBaseUrl();
  let token = await obtainAccessToken(apiKey, false);

  let res = await fetchWithRetry(`${baseUrl}${path}`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${token}`,
      Accept: accept,
    },
  });

  if (res.status === 401) {
    token = await obtainAccessToken(apiKey, true);
    res = await fetchWithRetry(`${baseUrl}${path}`, {
      method: 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        Accept: accept,
      },
    });
  }

  if (res.status === 401 || res.status === 403) {
    throw new GarminApiError(
      'Garmin Personal API authorization failed. Verify your API key has not expired.',
      401,
      'AUTH_INVALID'
    );
  }

  if (res.status === 429) {
    throw new GarminApiError(
      'Garmin API rate limit reached. Please retry in a minute.',
      429,
      'RATE_LIMITED'
    );
  }

  return res;
}

export async function listGarminActivities(
  apiKey: string,
  { start = 0, limit = 20 }: { start?: number; limit?: number } = {}
): Promise<GarminActivitySummary[]> {
  const res = await garminAuthorizedFetch(
    apiKey,
    `/activitylist-service/activities/search/activities?start=${start}&limit=${limit}`,
    'application/json'
  );

  if (!res.ok) {
    throw new GarminApiError(
      `Garmin activity list failed with status ${res.status}.`,
      res.status,
      'UPSTREAM_ERROR'
    );
  }

  const data = (await res.json()) as unknown;
  return Array.isArray(data) ? (data as GarminActivitySummary[]) : [];
}

export async function downloadGarminActivityFit(
  apiKey: string,
  activityId: string
): Promise<Uint8Array | null> {
  const res = await garminAuthorizedFetch(
    apiKey,
    `/download-service/files/activity/${encodeURIComponent(activityId)}`,
    'application/octet-stream, application/zip, */*'
  );

  if (res.status === 404 || res.status === 204) {
    return null;
  }

  if (!res.ok) {
    throw new GarminApiError(
      `Garmin FIT download failed (${res.status}) for activity ${activityId}.`,
      res.status,
      'UPSTREAM_ERROR'
    );
  }

  const buffer = await res.arrayBuffer();
  if (buffer.byteLength === 0) return null;
  return new Uint8Array(buffer);
}

function buildSummaryFallbackMatch(
  activity: GarminActivitySummary,
  startTime: Date,
  durationSec: number,
  garminActivityId: string
): MatchRecord {
  const distanceM =
    activity.distance != null && Number.isFinite(activity.distance)
      ? Math.round(activity.distance)
      : 0;
  const avgSpeedKmh =
    activity.averageSpeed != null && Number.isFinite(activity.averageSpeed)
      ? activity.averageSpeed * 3.6
      : null;
  const maxSpeedKmh =
    activity.maxSpeed != null && Number.isFinite(activity.maxSpeed)
      ? activity.maxSpeed * 3.6
      : null;

  return computeMatchMetrics({
    title: (activity.activityName ?? '').trim() || 'Garmin Football Match',
    startTime,
    durationSec,
    source: 'garmin',
    garminActivityId,
    hasGpsOverride: false,
    gpsTrack: [],
    totalDistanceOverrideM: distanceM,
    avgHrOverride: activity.averageHR ?? null,
    peakHrOverride: activity.maxHR ?? null,
    avgSpeedOverrideKmh: avgSpeedKmh,
    maxSpeedOverrideKmh: maxSpeedKmh,
  });
}

export interface SyncGarminOptions {
  sinceDate: Date;
  knownGarminIds: Set<string>;
  knownMatchIds: Set<string>;
  startOffset?: number;
  maxDownloadsPerBatch?: number;
  maxPages?: number;
}

export async function syncGarminFootballMatches(
  apiKey: string,
  options: SyncGarminOptions
): Promise<GarminSyncResponse> {
  const {
    sinceDate,
    knownGarminIds,
    knownMatchIds,
    startOffset = 0,
    maxDownloadsPerBatch = 8,
    maxPages = 8,
  } = options;

  const sinceMs = sinceDate.getTime();
  const pageSize = 20;

  const matches: MatchRecord[] = [];
  let scannedCount = 0;
  let downloadedCount = 0;
  let skippedCount = 0;
  let hasMore = false;
  let nextOffset = startOffset;

  for (let pageIdx = 0; pageIdx < maxPages; pageIdx += 1) {
    const pageStart = startOffset + pageIdx * pageSize;
    const activities = await listGarminActivities(apiKey, {
      start: pageStart,
      limit: pageSize,
    });

    if (activities.length === 0) {
      hasMore = false;
      nextOffset = pageStart;
      break;
    }

    let hitCutoff = false;
    let pausedForBatchLimit = false;

    for (let i = 0; i < activities.length; i += 1) {
      const activity = activities[i];
      const startTime = parseGarminStartTime(activity);
      if (startTime && startTime.getTime() < sinceMs) {
        hitCutoff = true;
        break;
      }

      scannedCount += 1;

      if (!isFootballActivity(activity)) {
        continue;
      }

      const garminActivityId = String(activity.activityId);
      const durationSec = Math.max(
        1,
        Math.round(
          activity.movingDuration ??
            activity.duration ??
            activity.elapsedDuration ??
            0
        )
      );

      if (knownGarminIds.has(garminActivityId)) {
        skippedCount += 1;
        continue;
      }

      if (startTime && durationSec > 1) {
        const approxId = generateMatchId(startTime, durationSec);
        if (knownMatchIds.has(approxId)) {
          skippedCount += 1;
          continue;
        }
      }

      if (downloadedCount >= maxDownloadsPerBatch) {
        hasMore = true;
        nextOffset = pageStart + i;
        pausedForBatchLimit = true;
        break;
      }

      downloadedCount += 1;
      const rawBytes = await downloadGarminActivityFit(apiKey, garminActivityId);

      if (rawBytes) {
        try {
          const fitBytes = extractFitBytes(rawBytes);
          const match = await parseFitBuffer(
            fitBytes,
            `garmin_${garminActivityId}.fit`,
            {
              titleOverride: activity.activityName ?? undefined,
              sourceOverride: 'garmin',
              garminActivityId,
            }
          );
          matches.push(match);
          knownGarminIds.add(garminActivityId);
          knownMatchIds.add(match.id);
          continue;
        } catch {
          // Fall through to summary fallback when .fit payload is corrupt or unsupported
        }
      }

      if (startTime) {
        const fallback = buildSummaryFallbackMatch(
          activity,
          startTime,
          durationSec,
          garminActivityId
        );
        matches.push(fallback);
        knownGarminIds.add(garminActivityId);
        knownMatchIds.add(fallback.id);
      }
    }

    if (pausedForBatchLimit || hitCutoff) {
      break;
    }

    if (activities.length < pageSize) {
      hasMore = false;
      nextOffset = pageStart + activities.length;
      break;
    }

    nextOffset = pageStart + activities.length;
    if (pageIdx === maxPages - 1) {
      hasMore = true;
    }
  }

  return {
    matches,
    hasMore,
    nextOffset,
    scannedCount,
    downloadedCount,
    skippedCount,
  };
}
