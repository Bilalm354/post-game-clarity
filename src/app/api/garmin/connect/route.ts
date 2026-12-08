import { NextRequest, NextResponse } from 'next/server';
import {
  createEncryptedKeyCookie,
  GARMIN_SESSION_COOKIE,
  getSessionCookieOptions,
} from '@/lib/garmin/auth';

export async function POST(request: NextRequest) {
  let apiKey = '';
  try {
    const body = (await request.json()) as { apiKey?: unknown };
    if (typeof body.apiKey === 'string') {
      apiKey = body.apiKey.trim();
    }
  } catch {
    return NextResponse.json(
      { error: 'Invalid request payload.' },
      { status: 400 }
    );
  }

  if (apiKey.length < 10) {
    return NextResponse.json(
      { error: 'Paste a valid Garmin Personal API key.' },
      { status: 400 }
    );
  }

  const encryptedCookie = createEncryptedKeyCookie(apiKey);
  const response = NextResponse.json({ ok: true, connected: true });
  response.cookies.set(
    GARMIN_SESSION_COOKIE,
    encryptedCookie,
    getSessionCookieOptions()
  );
  return response;
}
