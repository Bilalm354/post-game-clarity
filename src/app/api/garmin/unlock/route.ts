import { NextRequest, NextResponse } from 'next/server';
import {
  createSessionToken,
  GARMIN_SESSION_COOKIE,
  getGarminConfigStatus,
  getSessionCookieOptions,
  verifyAppPin,
} from '@/lib/garmin/auth';

export async function POST(request: NextRequest) {
  const config = getGarminConfigStatus();
  if (!config.configured) {
    return NextResponse.json(
      {
        error:
          'Garmin Sync is not configured on this server. Set GARMIN_PERSONAL_API_KEY and APP_SYNC_PIN.',
      },
      { status: 503 }
    );
  }

  let pin = '';
  try {
    const body = (await request.json()) as { pin?: unknown };
    if (typeof body.pin === 'string') {
      pin = body.pin;
    }
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400 }
    );
  }

  if (!verifyAppPin(pin)) {
    return NextResponse.json(
      { error: 'Incorrect sync PIN.' },
      { status: 401 }
    );
  }

  const token = createSessionToken();
  const response = NextResponse.json({ ok: true, unlocked: true });
  response.cookies.set(GARMIN_SESSION_COOKIE, token, getSessionCookieOptions());
  return response;
}
