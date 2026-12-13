import { zipSync } from 'fflate';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { afterEach, describe, expect, it } from 'vitest';
import {
  createEncryptedKeyCookie,
  MissingSessionSecretError,
  readKeyFromCookie,
  resolveGarminApiKey,
} from '../garmin/auth';
import { parseGarminJwtToken } from '../garmin/client';
import {
  isFootballActivity,
  parseGarminStartTime,
  type GarminActivitySummary,
} from '../garmin/filter';
import { extractFitBytes } from '../garmin/fitExtract';
import { parseFitBuffer } from '../parsers/fitParser';

function makeSummary(
  overrides: Partial<GarminActivitySummary>
): GarminActivitySummary {
  return {
    activityId: 123456,
    activityName: 'Workout',
    startTimeGMT: '2026-12-01 19:00:00',
    duration: 3000,
    activityType: { typeKey: 'other' },
    ...overrides,
  };
}

function buildSampleFitBytes(): Uint8Array {
  const encoder = new FitEncoder();
  const start = new Date('2026-12-01T19:00:10Z');
  const startFitSec = FitEncoder.toFitTimestamp(start);

  encoder.writeMessage(0, [
    { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 },
    { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
  ]);

  for (let i = 0; i < 12; i += 1) {
    encoder.writeMessage(20, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + i },
      {
        number: 0,
        size: 4,
        baseType: FitBaseType.Sint32,
        value: Math.round(((51.52 + i * 0.00004) * 2 ** 31) / 180),
      },
      {
        number: 1,
        size: 4,
        baseType: FitBaseType.Sint32,
        value: Math.round(((-0.075 + i * 0.00003) * 2 ** 31) / 180),
      },
      { number: 3, size: 1, baseType: FitBaseType.Uint8, value: 162 },
      { number: 6, size: 2, baseType: FitBaseType.Uint16, value: 4200 },
    ]);
  }

  encoder.writeMessage(18, [
    { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + 3000 },
    { number: 2, size: 4, baseType: FitBaseType.Uint32, value: startFitSec },
    { number: 5, size: 1, baseType: FitBaseType.Enum, value: 11 },
    { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 3000 * 1000 },
    { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 3000 * 1000 },
    { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 162 },
    { number: 17, size: 1, baseType: FitBaseType.Uint8, value: 185 },
  ]);

  return encoder.close();
}

describe('Garmin football activity filter & timestamp parser', () => {
  it('matches Garmin soccer/football sport types and keyword fallback while excluding non-football', () => {
    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'soccer' },
          activityName: 'Evening Session',
        })
      )
    ).toBe(true);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'indoor_cardio' },
          activityName: 'Tuesday 5-a-side Dome',
        })
      )
    ).toBe(true);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'other' },
          activityName: 'Thursday 8v8 Floodlit',
        })
      )
    ).toBe(true);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'running' },
          activityName: 'Morning 5k Tempo',
        })
      )
    ).toBe(false);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'american_football' },
          activityName: 'Sunday Scrimmage',
        })
      )
    ).toBe(false);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'indoor_cardio' },
          activityName: 'Football Skills',
          duration: 1548,
        })
      )
    ).toBe(false);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'indoor_cardio' },
          activityName: 'Tuesday 5-a-side Dome',
          duration: 480,
        })
      )
    ).toBe(false);

    expect(
      isFootballActivity(
        makeSummary({
          activityType: { typeKey: 'soccer' },
          activityName: 'Football Skills Drill',
          duration: 300,
        })
      )
    ).toBe(false);
  });

  it('parses startTimeGMT strictly as UTC', () => {
    const dt = parseGarminStartTime(
      makeSummary({ startTimeGMT: '2026-12-01 19:00:00' })
    );
    expect(dt?.toISOString()).toBe('2026-12-01T19:00:00.000Z');
  });
});

describe('Garmin ZIP/FIT extraction and dedup parity', () => {
  it('extracts .fit from ZIP archive and matches manual .fit dedup ID', async () => {
    const rawFit = buildSampleFitBytes();
    const zipped = zipSync({ '987654_ACTIVITY.fit': rawFit });

    const extractedFromZip = extractFitBytes(zipped);
    const extractedFromRaw = extractFitBytes(rawFit);

    expect(extractedFromZip).toEqual(rawFit);
    expect(extractedFromRaw).toEqual(rawFit);

    const manualMatch = await parseFitBuffer(rawFit, 'Tuesday_5v5.fit');
    const syncedMatch = await parseFitBuffer(extractedFromZip, 'garmin_987654.fit', {
      titleOverride: 'Tuesday 5-a-side Cage',
      sourceOverride: 'garmin',
      garminActivityId: '987654',
    });

    expect(syncedMatch.source).toBe('garmin');
    expect(syncedMatch.garminActivityId).toBe('987654');
    expect(syncedMatch.title).toBe('Tuesday 5-a-side Cage');
    expect(syncedMatch.format).toBe('5-a-side');
    expect(syncedMatch.id).toBe(manualMatch.id);

    expect(() => extractFitBytes(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});

describe('Garmin Personal API JWT parsing & PIN session security', () => {
  it('parses bare JWT text with exp claim and JSON access_token responses', () => {
    const now = 1_700_000_000_000;
    const expSec = Math.floor((now + 24 * 3600 * 1000) / 1000);
    const payloadB64 = Buffer.from(JSON.stringify({ exp: expSec })).toString(
      'base64url'
    );
    const jwt = `header.${payloadB64}.signature`;

    const bare = parseGarminJwtToken(jwt, now);
    expect(bare.token).toBe(jwt);
    expect(bare.expiresAtMs).toBe(expSec * 1000);

    const wrapped = parseGarminJwtToken(
      JSON.stringify({ access_token: jwt }),
      now
    );
    expect(wrapped.token).toBe(jwt);
    expect(wrapped.expiresAtMs).toBe(expSec * 1000);
  });

  it('encrypts and decrypts Garmin Personal API key in HttpOnly cookie and rejects tampered cookies', () => {
    const secret = 'test-encryption-secret';
    const sampleKey = 'garmin_personal_key_1234567890';
    const cookie = createEncryptedKeyCookie(sampleKey, secret);

    expect(cookie).not.toContain(sampleKey);
    expect(readKeyFromCookie(cookie, secret)).toBe(sampleKey);
    expect(resolveGarminApiKey(cookie, secret)).toBe(sampleKey);
    expect(readKeyFromCookie(`${cookie}tampered`, secret)).toBeNull();
    expect(readKeyFromCookie(cookie, 'wrong-secret')).toBeNull();
    expect(readKeyFromCookie(undefined, secret)).toBeNull();
  });
});

describe('session secret in production', () => {
  const originalEnv = { ...process.env };
  afterEach(() => {
    process.env = { ...originalEnv };
  });

  it('refuses to encrypt without APP_SESSION_SECRET in production', () => {
    process.env = { ...originalEnv, NODE_ENV: 'production', VERCEL_PROJECT_ID: 'prj_public' };
    delete process.env.APP_SESSION_SECRET;
    expect(() => createEncryptedKeyCookie('garmin-key-1234567890')).toThrow(
      MissingSessionSecretError
    );
    expect(readKeyFromCookie('a.b.c')).toBeNull();
  });

  it('uses APP_SESSION_SECRET when it is set', () => {
    process.env = { ...originalEnv, NODE_ENV: 'production', APP_SESSION_SECRET: 'a-long-random-test-secret' };
    const cookie = createEncryptedKeyCookie('garmin-key-1234567890');
    expect(readKeyFromCookie(cookie)).toBe('garmin-key-1234567890');
    expect(readKeyFromCookie(cookie, 'another-secret')).toBeNull();
  });
});
