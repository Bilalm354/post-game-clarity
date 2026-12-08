import { NextRequest, NextResponse } from 'next/server';
import {
  GARMIN_SESSION_COOKIE,
  getGarminConfigStatus,
  getGarminPersonalApiKey,
  verifySessionToken,
} from '@/lib/garmin/auth';
import {
  GarminApiError,
  syncGarminFootballMatches,
} from '@/lib/garmin/client';

export const maxDuration = 60;

const NINETY_DAYS_MS = 90 * 24 * 60 * 60 * 1000;

interface SyncBody {
  sinceIso?: unknown;
  knownGarminIds?: unknown;
  knownMatchIds?: unknown;
  startOffset?: unknown;
}

export async function POST(request: NextRequest) {
  const config = getGarminConfigStatus();
  if (!config.configured) {
    return NextResponse.json(
      {
        error:
          'Garmin Sync is not configured. Add GARMIN_PERSONAL_API_KEY and APP_SYNC_PIN to environment variables.',
      },
      { status: 503 }
    );
  }

  const cookieVal = request.cookies.get(GARMIN_SESSION_COOKIE)?.value;
  if (!verifySessionToken(cookieVal)) {
    return NextResponse.json(
      { error: 'Garmin sync is locked. Enter your sync PIN to unlock.' },
      { status: 401 }
    );
  }

  let body: SyncBody = {};
  try {
    body = (await request.json()) as SyncBody;
  } catch {
    // Allow empty body with default 90-day window
  }

  let sinceDate = new Date(Date.now() - NINETY_DAYS_MS);
  if (typeof body.sinceIso === 'string' && body.sinceIso.trim().length > 0) {
    const parsed = new Date(body.sinceIso);
    if (Number.isFinite(parsed.getTime())) {
      sinceDate = parsed;
    }
  }

  const knownGarminIds = new Set<string>(
    Array.isArray(body.knownGarminIds)
      ? body.knownGarminIds.filter((v): v is string => typeof v === 'string')
      : []
  );

  const knownMatchIds = new Set<string>(
    Array.isArray(body.knownMatchIds)
      ? body.knownMatchIds.filter((v): v is string => typeof v === 'string')
      : []
  );

  const startOffset =
    typeof body.startOffset === 'number' &&
    Number.isFinite(body.startOffset) &&
    body.startOffset >= 0
      ? Math.floor(body.startOffset)
      : 0;

  try {
    const apiKey = getGarminPersonalApiKey();
    const result = await syncGarminFootballMatches(apiKey, {
      sinceDate,
      knownGarminIds,
      knownMatchIds,
      startOffset,
      maxDownloadsPerBatch: 8,
      maxPages: 8,
    });

    return NextResponse.json(result, {
      headers: {
        'Cache-Control': 'no-store',
      },
    });
  } catch (err) {
    if (err instanceof GarminApiError) {
      const status =
        err.code === 'AUTH_INVALID'
          ? 502
          : err.code === 'RATE_LIMITED'
          ? 429
          : 502;
      return NextResponse.json(
        { error: err.message, code: err.code },
        { status }
      );
    }

    return NextResponse.json(
      {
        error:
          err instanceof Error
            ? err.message
            : 'Unexpected error syncing with Garmin Connect.',
      },
      { status: 500 }
    );
  }
}
