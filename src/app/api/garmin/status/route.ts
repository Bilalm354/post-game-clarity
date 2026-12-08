import { NextRequest, NextResponse } from 'next/server';
import {
  GARMIN_SESSION_COOKIE,
  getGarminPersonalApiKeyFromEnv,
  resolveGarminApiKey,
} from '@/lib/garmin/auth';

export async function GET(request: NextRequest) {
  const cookieVal = request.cookies.get(GARMIN_SESSION_COOKIE)?.value;
  const hasEnvKey = getGarminPersonalApiKeyFromEnv().length > 0;
  const connected = resolveGarminApiKey(cookieVal) !== null;

  return NextResponse.json(
    {
      connected,
      hasEnvKey,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
