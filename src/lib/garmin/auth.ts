import crypto from 'node:crypto';

export const GARMIN_SESSION_COOKIE = 'pgc_sync_session';
const SESSION_TTL_MS = 90 * 24 * 60 * 60 * 1000; // 90 days

export function getGarminPersonalApiKeyFromEnv(): string {
  return (process.env.GARMIN_PERSONAL_API_KEY ?? '').trim();
}

const DEV_ONLY_SEED = 'postgame-clarity-dev-only-cookie-key';

export class MissingSessionSecretError extends Error {
  constructor() {
    super(
      'APP_SESSION_SECRET is not set. Set it to a long random string (for example `openssl rand -base64 32`) before connecting Garmin in production.'
    );
    this.name = 'MissingSessionSecretError';
  }
}

/**
 * The cookie key comes only from APP_SESSION_SECRET. Values that anyone can
 * read (project id, deployment URL, a constant in the source) are never used
 * in production, because they would let anyone decrypt a stolen cookie.
 */
function deriveEncryptionKey(secretOverride?: string): Buffer {
  const secret =
    secretOverride?.trim() || process.env.APP_SESSION_SECRET?.trim() || '';

  if (!secret && process.env.NODE_ENV === 'production') {
    throw new MissingSessionSecretError();
  }

  return crypto
    .createHash('sha256')
    .update(`pgc-aes:${secret || DEV_ONLY_SEED}`)
    .digest();
}

/**
 * Encrypts the user's Garmin Personal API key into an AES-256-GCM cookie payload.
 * Format: `<iv_b64url>.<tag_b64url>.<ciphertext_b64url>`
 */
export function createEncryptedKeyCookie(
  apiKey: string,
  secretOverride?: string
): string {
  const trimmed = apiKey.trim();
  const key = deriveEncryptionKey(secretOverride);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(trimmed, 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return `${iv.toString('base64url')}.${tag.toString('base64url')}.${encrypted.toString('base64url')}`;
}

export function readKeyFromCookie(
  cookieValue: string | undefined,
  secretOverride?: string
): string | null {
  if (!cookieValue) return null;
  const parts = cookieValue.split('.');
  if (parts.length !== 3) return null;

  try {
    const [ivB64, tagB64, dataB64] = parts;
    const iv = Buffer.from(ivB64, 'base64url');
    const tag = Buffer.from(tagB64, 'base64url');
    const data = Buffer.from(dataB64, 'base64url');

    if (iv.length !== 12 || tag.length !== 16 || data.length === 0) {
      return null;
    }

    const key = deriveEncryptionKey(secretOverride);
    const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
    decipher.setAuthTag(tag);
    const decrypted = Buffer.concat([decipher.update(data), decipher.final()]);
    const apiKey = decrypted.toString('utf8').trim();
    return apiKey.length > 0 ? apiKey : null;
  } catch {
    return null;
  }
}

export function resolveGarminApiKey(
  cookieValue: string | undefined,
  secretOverride?: string
): string | null {
  const fromCookie = readKeyFromCookie(cookieValue, secretOverride);
  if (fromCookie) return fromCookie;
  const fromEnv = getGarminPersonalApiKeyFromEnv();
  return fromEnv.length > 0 ? fromEnv : null;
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
