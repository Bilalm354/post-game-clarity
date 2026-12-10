import { NextRequest, NextResponse } from 'next/server';
import {
  GARMIN_SESSION_COOKIE,
  resolveGarminApiKey,
} from '@/lib/garmin/auth';
import {
  GarminApiError,
  syncGarminFootballMatches,
} from '@/lib/garmin/client';

export const maxDuration = 60;

const ONE_EIGHTY_DAYS_MS = 180 * 24 * 60 * 60 * 1000;

interface SyncBody {
  sinceIso?: unknown;
  knownGarminIds?: unknown;
  knownMatchIds?: unknown;
  startOffset?: unknown;
}

export async function POST(request: NextRequest) {
  const cookieVal = request.cookies.get(GARMIN_SESSION_COOKIE)?.value;
  const apiKey = resolveGarminApiKey(cookieVal);

  if (!apiKey) {
    return NextResponse.json(
      { error: 'Garmin is not connected. Paste your Personal API key to connect.' },
      { status: 401 }
    );
  }

  let body: SyncBody = {};
  try {
    body = (await request.json()) as SyncBody;
  } catch {
    // Allow empty body with default 180-day window
  }

  let sinceDate = new Date(Date.now() - ONE_EIGHTY_DAYS_MS);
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
    const result = await syncGarminFootballMatches(apiKey, {
      sinceDate,
      knownGarminIds,
      knownMatchIds,
      startOffset,
      maxDownloadsPerBatch: 8,
      maxPages: 16,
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
