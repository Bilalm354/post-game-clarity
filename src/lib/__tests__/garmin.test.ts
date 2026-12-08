import { zipSync } from 'fflate';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { describe, expect, it } from 'vitest';
import {
  createSessionToken,
  verifyAppPin,
  verifySessionToken,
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

  it('verifies APP_SYNC_PIN and HMAC session tokens while rejecting tampered or expired tokens', () => {
    expect(verifyAppPin('482910', '482910')).toBe(true);
    expect(verifyAppPin('482911', '482910')).toBe(false);
    expect(verifyAppPin('', '482910')).toBe(false);

    const secret = 'test-signing-secret';
    const now = 1_700_000_000_000;
    const token = createSessionToken(now, secret);

    expect(verifySessionToken(token, now + 1000, secret)).toBe(true);
    expect(verifySessionToken(token, now + 100 * 86_400_000, secret)).toBe(
      false
    );
    expect(verifySessionToken(`${token}00`, now + 1000, secret)).toBe(false);
    expect(verifySessionToken(token, now + 1000, 'wrong-secret')).toBe(false);
  });
});
