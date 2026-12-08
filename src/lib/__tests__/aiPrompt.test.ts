import { describe, expect, it } from 'vitest';
import { buildAiCoachPrompt } from '../aiPrompt';
import { parseAndValidateBackup, serializeBackup } from '../backup';
import { generateSampleMatches } from '../sampleData';

describe('generateSampleMatches dataset', () => {
  it('generates 8 deterministic matches (4 Tue 5-a-side, 4 Thu 8-a-side, 7 GPS + 1 indoor)', () => {
    const ref = new Date('2026-12-07T20:00:00Z');
    const first = generateSampleMatches(ref);
    const second = generateSampleMatches(ref);

    expect(first).toHaveLength(8);
    expect(first.filter((m) => m.format === '5-a-side')).toHaveLength(4);
    expect(first.filter((m) => m.format === '8-a-side')).toHaveLength(4);
    expect(first.filter((m) => m.hasGps)).toHaveLength(7);
    expect(first.filter((m) => !m.hasGps)).toHaveLength(1);

    const indoor = first.find((m) => !m.hasGps);
    expect(indoor?.gpsTrack).toEqual([]);
    expect(indoor?.distanceM).toBe(0);
    expect(indoor?.effectiveMaxHr).toBeGreaterThanOrEqual(191);

    // Deterministic IDs across repeated calls
    expect(first.map((m) => m.id)).toEqual(second.map((m) => m.id));
  });
});

describe('buildAiCoachPrompt', () => {
  it('exports 4-week deltas, format averages, RPE/leg freshness, and strictly omits gpsTrack', () => {
    const ref = new Date('2026-12-07T20:00:00Z');
    const matches = generateSampleMatches(ref);

    const result = buildAiCoachPrompt(matches, ref);

    expect(result.matchCount).toBe(8);
    expect(result.payload.formatAverages.map((f) => f.format)).toEqual([
      '5-a-side',
      '8-a-side',
    ]);
    expect(result.payload.subjectiveCheckIn.checkInsLogged).toBe(8);
    expect(result.payload.subjectiveCheckIn.avgRpe).toBeGreaterThan(0);
    expect(result.payload.subjectiveCheckIn.avgLegFreshness).toBeGreaterThan(0);

    // Verify gpsTrack is completely stripped from every match and from promptText JSON
    for (const m of result.payload.matches) {
      expect('gpsTrack' in m).toBe(false);
    }
    expect(result.promptText).not.toContain('"gpsTrack"');
    expect(result.promptText).toContain('ACWR');
    expect(result.promptText).toContain('Format Averages');
    expect(result.promptText).toContain('Subjective Readiness');
  });
});

describe('JSON Backup serialize and validate', () => {
  it('round-trips matches cleanly and rejects invalid JSON', () => {
    const ref = new Date('2026-12-07T20:00:00Z');
    const matches = generateSampleMatches(ref);
    const json = serializeBackup(matches);
    const restored = parseAndValidateBackup(json);

    expect(restored).toHaveLength(8);
    expect(restored.map((m) => m.id)).toEqual(matches.map((m) => m.id));

    expect(() => parseAndValidateBackup('{not-json')).toThrow();
    expect(() => parseAndValidateBackup('{"foo":"bar"}')).toThrow();
  });
});
