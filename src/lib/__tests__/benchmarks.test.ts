import { describe, expect, it } from 'vitest';
import {
  computeFormatPersonalBests,
  computeMatchBenchmark,
} from '../benchmarks';
import type { MatchFormat, MatchRecord } from '../types';

function makeMatch(overrides: Partial<MatchRecord>): MatchRecord {
  return {
    id: overrides.id ?? 'm_default',
    title: overrides.title ?? 'Test Match',
    startTime: overrides.startTime ?? '2026-12-01T19:00:00Z',
    durationSec: overrides.durationSec ?? 3600,
    format: overrides.format ?? '8-a-side',
    source: overrides.source ?? 'garmin',
    hasGps: overrides.hasGps ?? true,
    distanceM: overrides.distanceM ?? 5400,
    steadyDistanceM: overrides.steadyDistanceM ?? 4500,
    highIntensityDistanceM: overrides.highIntensityDistanceM ?? 900,
    sprintDistanceM: overrides.sprintDistanceM ?? 250,
    sprintBursts: overrides.sprintBursts ?? 10,
    gpsSpikesFiltered: 0,
    workRateMPerMin: overrides.workRateMPerMin ?? 90,
    maxSpeedKmh: overrides.maxSpeedKmh ?? 22.0,
    avgSpeedKmh: overrides.avgSpeedKmh ?? 5.4,
    hasHr: overrides.hasHr ?? true,
    avgHr: overrides.avgHr ?? 158,
    peakHr: overrides.peakHr ?? 185,
    effectiveMaxHr: 190,
    trimp: overrides.trimp ?? 130,
    trimpEstimated: false,
    hrZones: { z1: 10, z2: 20, z3: 30, z4: 25, z5: 15 },
    speedZones: { walk: 30, jog: 35, run: 20, highIntensity: 10, sprint: 5 },
    gpsTrack: [],
    checkIn: overrides.checkIn ?? { rpe: 7, legFreshness: 4, notes: '' },
    importedAt: '2026-12-01T21:00:00Z',
    ...overrides,
  };
}

describe('computeMatchBenchmark', () => {
  it('isolates same-format cohort and computes accurate deltas, PBs, and rank', () => {
    const target8 = makeMatch({
      id: 'm_target_8',
      format: '8-a-side',
      startTime: '2026-12-08T19:00:00Z',
      workRateMPerMin: 108,
      distanceM: 6480,
      highIntensityDistanceM: 1200,
      sprintBursts: 14,
      maxSpeedKmh: 24.6,
      avgHr: 162,
    });
    const peer8A = makeMatch({
      id: 'm_peer_8a',
      format: '8-a-side',
      startTime: '2026-12-01T19:00:00Z',
      workRateMPerMin: 90,
      distanceM: 5400,
      highIntensityDistanceM: 900,
      sprintBursts: 10,
      maxSpeedKmh: 21.5,
      avgHr: 156,
    });
    const peer8B = makeMatch({
      id: 'm_peer_8b',
      format: '8-a-side',
      startTime: '2026-11-24T19:00:00Z',
      workRateMPerMin: 90,
      distanceM: 5400,
      highIntensityDistanceM: 900,
      sprintBursts: 10,
      maxSpeedKmh: 22.1,
      avgHr: 158,
    });
    // 5-a-side outlier with huge pace must NOT affect 8-a-side benchmark
    const unrelated5 = makeMatch({
      id: 'm_other_5',
      format: '5-a-side',
      workRateMPerMin: 140,
      maxSpeedKmh: 28.0,
      sprintBursts: 22,
    });

    const bench = computeMatchBenchmark(target8, [
      target8,
      peer8A,
      peer8B,
      unrelated5,
    ]);

    expect(bench.format).toBe('8-a-side');
    expect(bench.formatMatchCount).toBe(3);
    expect(bench.peerCount).toBe(2);
    expect(bench.deltas.workRatePct).toBe(20);
    expect(bench.deltas.distancePct).toBe(20);
    expect(bench.deltas.highIntensityPct).toBe(33);
    expect(bench.deltas.sprintsDiff).toBe(4);
    expect(bench.deltas.avgHrDiff).toBe(5);
    expect(bench.rankInFormat).toEqual({
      rank: 1,
      total: 3,
      metric: 'workRate',
    });
    expect(bench.pbs.map((p) => p.key)).toContain('work_rate');
    expect(bench.pbs.map((p) => p.key)).toContain('top_speed');
    expect(bench.chips.length).toBeLessThanOrEqual(3);
    expect(bench.chips[0].tone).toBe('emerald');
    expect(bench.shiftHeadline).toContain('Best pace across 3 8-a-side games');
  });

  it('does not award false PBs on a single-match format', () => {
    const solo11 = makeMatch({
      id: 'm_solo_11',
      format: '11-a-side' as MatchFormat,
      workRateMPerMin: 112,
      maxSpeedKmh: 26.2,
    });
    const other5 = makeMatch({ id: 'm_5', format: '5-a-side' });

    const bench = computeMatchBenchmark(solo11, [solo11, other5]);
    expect(bench.formatMatchCount).toBe(1);
    expect(bench.peerCount).toBe(0);
    expect(bench.pbs).toEqual([]);
    expect(bench.rankInFormat).toBeNull();
    expect(bench.deltas.workRatePct).toBeNull();
    expect(bench.shiftHeadline).toContain('First 11-a-side match');
  });

  it('handles indoor no-GPS matches using TRIMP rank fallback without bogus GPS PBs', () => {
    const indoor1 = makeMatch({
      id: 'm_in_1',
      format: '5-a-side',
      hasGps: false,
      distanceM: 0,
      steadyDistanceM: 0,
      highIntensityDistanceM: 0,
      sprintBursts: 0,
      workRateMPerMin: 0,
      maxSpeedKmh: 0,
      avgHr: 168,
      trimp: 155,
    });
    const outdoor5 = makeMatch({
      id: 'm_out_5',
      format: '5-a-side',
      hasGps: true,
      workRateMPerMin: 95,
      avgHr: 160,
      trimp: 120,
    });

    const bench = computeMatchBenchmark(indoor1, [indoor1, outdoor5]);
    expect(bench.pbs).toEqual([]);
    expect(bench.deltas.workRatePct).toBeNull();
    expect(bench.deltas.distancePct).toBeNull();
    expect(bench.deltas.avgHrDiff).toBe(8);
    expect(bench.rankInFormat).toEqual({
      rank: 1,
      total: 2,
      metric: 'trimp',
    });
  });
});

describe('computeFormatPersonalBests', () => {
  it('aggregates PBs per format plus W-D-L and goals/assists totals', () => {
    const m1 = makeMatch({
      id: 'm1',
      format: '5-a-side',
      startTime: '2026-12-01T19:00:00Z',
      workRateMPerMin: 96,
      maxSpeedKmh: 21.8,
      highIntensityDistanceM: 820,
      sprintBursts: 8,
      distanceM: 4800,
      checkIn: {
        rpe: 7,
        legFreshness: 4,
        notes: '',
        result: 'W',
        goals: 2,
        assists: 1,
      },
    });
    const m2 = makeMatch({
      id: 'm2',
      format: '5-a-side',
      startTime: '2026-12-05T19:00:00Z',
      workRateMPerMin: 104,
      maxSpeedKmh: 20.9,
      highIntensityDistanceM: 940,
      sprintBursts: 11,
      distanceM: 5200,
      checkIn: {
        rpe: 8,
        legFreshness: 3,
        notes: '',
        result: 'D',
        goals: 1,
        assists: 2,
      },
    });
    const m3 = makeMatch({
      id: 'm3',
      format: '8-a-side',
      startTime: '2026-12-07T19:00:00Z',
      workRateMPerMin: 99,
      maxSpeedKmh: 24.4,
      highIntensityDistanceM: 1350,
      sprintBursts: 14,
      distanceM: 6900,
      checkIn: {
        rpe: 8,
        legFreshness: 3,
        notes: '',
        result: 'L',
        goals: 0,
        assists: 1,
      },
    });

    const pbs = computeFormatPersonalBests([m1, m2, m3]);
    expect(pbs.map((p) => p.format)).toEqual(['5-a-side', '8-a-side']);

    const five = pbs[0];
    expect(five.matchCount).toBe(2);
    expect(five.workRateMPerMin?.matchId).toBe('m2');
    expect(five.maxSpeedKmh?.matchId).toBe('m1');
    expect(five.sprintBursts?.value).toBe(11);
    expect(five.distanceKm?.value).toBe(5.2);
    expect(five.record).toEqual({
      wins: 1,
      draws: 1,
      losses: 0,
      goals: 3,
      assists: 3,
    });

    const eight = pbs[1];
    expect(eight.record).toEqual({
      wins: 0,
      draws: 0,
      losses: 1,
      goals: 0,
      assists: 1,
    });
  });
});
