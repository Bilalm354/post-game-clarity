import { describe, expect, it } from 'vitest';
import { calculateACWR, classifyAcwr } from '../acwr';
import type { MatchRecord } from '../types';

function makeDummyMatch(daysAgo: number, trimp: number, refDate: Date): MatchRecord {
  const start = new Date(refDate.getTime() - daysAgo * 86_400_000);
  return {
    id: `m_${daysAgo}_${trimp}`,
    title: 'Test Match',
    startTime: start.toISOString(),
    durationSec: 3600,
    format: '5-a-side',
    source: 'sample',
    hasGps: true,
    distanceM: 4500,
    steadyDistanceM: 3800,
    highIntensityDistanceM: 700,
    sprintDistanceM: 200,
    sprintBursts: 6,
    gpsSpikesFiltered: 0,
    workRateMPerMin: 75,
    maxSpeedKmh: 22,
    avgSpeedKmh: 4.5,
    hasHr: true,
    avgHr: 158,
    peakHr: 185,
    effectiveMaxHr: 190,
    trimp,
    trimpEstimated: false,
    hrZones: { z1: 10, z2: 20, z3: 30, z4: 25, z5: 15 },
    speedZones: { walk: 30, jog: 35, run: 20, highIntensity: 10, sprint: 5 },
    gpsTrack: [],
    checkIn: { rpe: 7, legFreshness: 4, notes: '' },
    importedAt: refDate.toISOString(),
  };
}

describe('classifyAcwr thresholds', () => {
  it('classifies Low (<0.8), Sweet Spot (0.8-1.3), Spike (>1.3-1.5), High Risk (>1.5)', () => {
    expect(classifyAcwr(null).status).toBe('insufficient');
    expect(classifyAcwr(0.79).status).toBe('low');
    expect(classifyAcwr(0.8).status).toBe('sweet_spot');
    expect(classifyAcwr(1.05).status).toBe('sweet_spot');
    expect(classifyAcwr(1.3).status).toBe('sweet_spot');
    expect(classifyAcwr(1.31).status).toBe('spike');
    expect(classifyAcwr(1.5).status).toBe('spike');
    expect(classifyAcwr(1.51).status).toBe('high_risk');
  });
});

describe('calculateACWR rolling 7d vs 28d chronic average', () => {
  it('calculates exact acute 7d / (28d / 4) ratio across steady 4-week load', () => {
    const ref = new Date('2026-12-07T12:00:00Z');
    const matches = [
      makeDummyMatch(2, 120, ref), // within 7d & 28d
      makeDummyMatch(5, 100, ref), // within 7d & 28d
      makeDummyMatch(10, 110, ref), // within 28d
      makeDummyMatch(17, 110, ref), // within 28d
      makeDummyMatch(24, 220, ref), // within 28d
      makeDummyMatch(35, 500, ref), // outside 28d
    ];

    // Acute 7d = 120 + 100 = 220
    // Total 28d = 220 + 110 + 110 + 220 = 660 -> Chronic weekly avg = 660 / 4 = 165
    // Ratio = 220 / 165 = 1.33 -> Spike
    const res = calculateACWR(matches, ref);
    expect(res.acuteLoad).toBe(220);
    expect(res.total28dLoad).toBe(660);
    expect(res.chronicLoad).toBe(165);
    expect(res.ratio).toBe(1.33);
    expect(res.status).toBe('spike');
    expect(res.lowBaseline).toBe(false);
    expect(res.anchoredToLatest).toBe(false);
  });

  it('sets lowBaseline when fewer than 3 matches fall in the 28d window', () => {
    const ref = new Date('2026-12-07T12:00:00Z');
    const matches = [
      makeDummyMatch(2, 120, ref),
      makeDummyMatch(20, 140, ref),
    ];

    const res = calculateACWR(matches, ref);
    expect(res.chronicMatchCount).toBe(2);
    expect(res.lowBaseline).toBe(true);
    expect(res.ratio).toBe(1.85);
    expect(res.status).toBe('high_risk');
  });

  it('anchors to latest match when all matches are older than 28 days', () => {
    const ref = new Date('2026-12-07T12:00:00Z');
    const oldAnchor = new Date('2026-09-15T12:00:00Z');
    const matches = [
      makeDummyMatch(1, 100, oldAnchor),
      makeDummyMatch(9, 100, oldAnchor),
      makeDummyMatch(16, 100, oldAnchor),
      makeDummyMatch(23, 100, oldAnchor),
    ];

    const res = calculateACWR(matches, ref, { anchorToLatestIfStale: true });
    expect(res.anchoredToLatest).toBe(true);
    expect(res.lowBaseline).toBe(false);
    expect(res.ratio).toBe(1);
    expect(res.status).toBe('sweet_spot');
  });
});
