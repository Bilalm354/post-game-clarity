import { NextResponse } from 'next/server';
import {
  GARMIN_SESSION_COOKIE,
  getSessionCookieOptions,
} from '@/lib/garmin/auth';

export async function POST() {
  const response = NextResponse.json({ ok: true, connected: false });
  response.cookies.set(GARMIN_SESSION_COOKIE, '', {
    ...getSessionCookieOptions(),
    maxAge: 0,
  });
  return response;
}
