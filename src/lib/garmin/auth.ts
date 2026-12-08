import crypto from 'node:crypto';

export const GARMIN_SESSION_COOKIE = 'pgc_sync_session';
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export interface GarminConfigStatus {
  configured: boolean;
  garminKeySet: boolean;
  pinSet: boolean;
}

export function getGarminPersonalApiKey(): string {
  return (process.env.GARMIN_PERSONAL_API_KEY ?? '').trim();
}

export function getAppSyncPin(): string {
  return (process.env.APP_SYNC_PIN ?? '').trim();
}

export function getGarminConfigStatus(): GarminConfigStatus {
  const garminKeySet = getGarminPersonalApiKey().length > 0;
  const pinSet = getAppSyncPin().length > 0;
  return {
    configured: garminKeySet && pinSet,
    garminKeySet,
    pinSet,
  };
}

function deriveSigningSecret(secretOverride?: string): Buffer {
  if (secretOverride && secretOverride.length > 0) {
    return crypto.createHash('sha256').update(secretOverride).digest();
  }
  const explicit = (process.env.APP_SESSION_SECRET ?? '').trim();
  if (explicit.length > 0) {
    return crypto.createHash('sha256').update(explicit).digest();
  }
  const pin = getAppSyncPin();
  const key = getGarminPersonalApiKey();
  return crypto
    .createHash('sha256')
    .update(`pgc-v2:${pin}:${key}`)
    .digest();
}

export function verifyAppPin(
  candidate: string,
  expectedPinOverride?: string
): boolean {
  const expected = (expectedPinOverride ?? getAppSyncPin()).trim();
  const submitted = candidate.trim();
  if (expected.length === 0 || submitted.length === 0) {
    return false;
  }

  const expectedDigest = crypto.createHash('sha256').update(expected).digest();
  const candidateDigest = crypto
    .createHash('sha256')
    .update(submitted)
    .digest();
  return crypto.timingSafeEqual(expectedDigest, candidateDigest);
}

export function createSessionToken(
  nowMs: number = Date.now(),
  secretOverride?: string
): string {
  const expiresAtMs = nowMs + SESSION_TTL_MS;
  const payload = String(expiresAtMs);
  const sig = crypto
    .createHmac('sha256', deriveSigningSecret(secretOverride))
    .update(payload)
    .digest('hex');
  return `${payload}.${sig}`;
}

export function verifySessionToken(
  token: string | undefined,
  nowMs: number = Date.now(),
  secretOverride?: string
): boolean {
  if (!token) return false;
  const dotIdx = token.indexOf('.');
  if (dotIdx <= 0) return false;

  const payload = token.slice(0, dotIdx);
  const providedSigHex = token.slice(dotIdx + 1);
  if (!/^\d+$/.test(payload) || !/^[0-9a-f]{64}$/i.test(providedSigHex)) {
    return false;
  }

  const expiresAtMs = Number(payload);
  if (!Number.isFinite(expiresAtMs) || expiresAtMs <= nowMs) {
    return false;
  }

  const expectedSigHex = crypto
    .createHmac('sha256', deriveSigningSecret(secretOverride))
    .update(payload)
    .digest('hex');

  const providedBuf = Buffer.from(providedSigHex, 'hex');
  const expectedBuf = Buffer.from(expectedSigHex, 'hex');
  if (providedBuf.length !== expectedBuf.length) {
    return false;
  }

  return crypto.timingSafeEqual(providedBuf, expectedBuf);
}

export function getSessionCookieOptions() {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax' as const,
    path: '/',
    maxAge: Math.floor(SESSION_TTL_MS / 1000),
  };
}
