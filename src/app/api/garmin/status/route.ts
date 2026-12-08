import { NextRequest, NextResponse } from 'next/server';
import {
  GARMIN_SESSION_COOKIE,
  getGarminConfigStatus,
  verifySessionToken,
} from '@/lib/garmin/auth';

export async function GET(request: NextRequest) {
  const config = getGarminConfigStatus();
  const cookieVal = request.cookies.get(GARMIN_SESSION_COOKIE)?.value;
  const unlocked = config.configured && verifySessionToken(cookieVal);

  return NextResponse.json(
    {
      configured: config.configured,
      garminKeySet: config.garminKeySet,
      pinSet: config.pinSet,
      unlocked,
    },
    {
      headers: {
        'Cache-Control': 'no-store',
      },
    }
  );
}
