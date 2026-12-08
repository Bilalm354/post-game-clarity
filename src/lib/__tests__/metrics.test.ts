import { describe, expect, it } from 'vitest';
import {
  calculateBanisterTrimp,
  computeHrZonesFromSamples,
  detectSprintBurstsAndSpeedMetrics,
  getEffectiveMaxHr,
} from '../metrics';
import type { TelemetrySample } from '../types';

describe('getEffectiveMaxHr', () => {
  it('defaults to 190 bpm when observed peak HR is missing or <= 190', () => {
    expect(getEffectiveMaxHr(null)).toBe(190);
    expect(getEffectiveMaxHr(undefined)).toBe(190);
    expect(getEffectiveMaxHr(0)).toBe(190);
    expect(getEffectiveMaxHr(184)).toBe(190);
    expect(getEffectiveMaxHr(190)).toBe(190);
  });

  it('raises ceiling when observed peak HR exceeds 190 bpm', () => {
    expect(getEffectiveMaxHr(196)).toBe(196);
    expect(getEffectiveMaxHr(193.6)).toBe(194);
  });
});

describe('calculateBanisterTrimp & missing-HR fallback', () => {
  it('computes Banister TRIMP using HR reserve and exponential weighting', () => {
    // 60 min, avgHr 163, maxHr 190, resting 55 => hrRatio = (163-55)/(190-55) = 0.8
    // TRIMP = 60 * 0.8 * 0.64 * exp(1.92 * 0.8)
    const expected = 60 * 0.8 * 0.64 * Math.exp(1.92 * 0.8);
    const res = calculateBanisterTrimp(3600, 163, 190);

    expect(res.estimated).toBe(false);
    expect(res.trimp).toBeCloseTo(expected, 1);
  });

  it('falls back safely when HR is missing (null/undefined/0)', () => {
    const withWorkRate = calculateBanisterTrimp(3000, null, 190, 95);
    expect(withWorkRate.estimated).toBe(true);
    expect(Number.isFinite(withWorkRate.trimp)).toBe(true);
    expect(withWorkRate.trimp).toBeGreaterThan(50);

    const noGpsNoHr = calculateBanisterTrimp(3000, undefined, 190, 0);
    expect(noGpsNoHr.estimated).toBe(true);
    expect(Number.isFinite(noGpsNoHr.trimp)).toBe(true);
    expect(noGpsNoHr.trimp).toBeGreaterThan(50);
  });
});

describe('detectSprintBurstsAndSpeedMetrics', () => {
  it('detects sustained >18 km/h sprints >= 2s and ignores 1s blips', () => {
    const samples: TelemetrySample[] = [
      { timestampSec: 0, speedKmh: 10 },
      // 1s blip > 18 (should NOT count)
      { timestampSec: 1, speedKmh: 19.5 },
      { timestampSec: 2, speedKmh: 11 },
      // 3s sustained sprint > 18 (counts as 1 burst)
      { timestampSec: 3, speedKmh: 19.0 },
      { timestampSec: 4, speedKmh: 21.4 },
      { timestampSec: 5, speedKmh: 20.1 },
      { timestampSec: 6, speedKmh: 12.0 },
      // 2s sustained sprint > 18 (counts as 2nd burst)
      { timestampSec: 7, speedKmh: 18.5 },
      { timestampSec: 8, speedKmh: 18.9 },
      { timestampSec: 9, speedKmh: 8.0 },
    ];

    const res = detectSprintBurstsAndSpeedMetrics(samples);
    expect(res.sprintBursts).toBe(2);
    expect(res.gpsSpikesFiltered).toBe(0);
    expect(res.maxSpeedKmh).toBe(21.4);
  });

  it('breaks sprint continuity across >15s pause gaps', () => {
    const samples: TelemetrySample[] = [
      { timestampSec: 0, speedKmh: 10 },
      { timestampSec: 1, speedKmh: 20 },
      // 20s pause gap (> MAX_GAP_SEC = 15)
      { timestampSec: 21, speedKmh: 20 },
      { timestampSec: 22, speedKmh: 10 },
    ];

    const res = detectSprintBurstsAndSpeedMetrics(samples);
    expect(res.sprintBursts).toBe(0);
  });

  it('filters GPS velocity spikes >38 km/h from max speed, sprint bursts, and distance', () => {
    const samples: TelemetrySample[] = [
      { timestampSec: 0, speedKmh: 12 },
      { timestampSec: 1, speedKmh: 16.2 }, // HI
      { timestampSec: 2, speedKmh: 52.0 }, // GPS spike > 38 km/h
      { timestampSec: 3, speedKmh: 20.5 }, // only 1s after spike
      { timestampSec: 4, speedKmh: 19.5 }, // 2s sustained sprint
      { timestampSec: 5, speedKmh: 9.0 }, // Jog
    ];

    const res = detectSprintBurstsAndSpeedMetrics(samples);
    expect(res.gpsSpikesFiltered).toBe(1);
    expect(res.maxSpeedKmh).toBe(20.5);
    expect(res.sprintBursts).toBe(1);

    // Distance should exclude the 52 km/h interval entirely:
    // 16.2/3.6*1 + 20.5/3.6*1 + 19.5/3.6*1 + 9.0/3.6*1 = 4.5 + 5.694 + 5.417 + 2.5 = 18.11 m
    expect(res.totalSpeedDistanceM).toBeCloseTo(18.1, 1);
    expect(res.highIntensityDistanceM).toBeCloseTo(15.6, 1);
    expect(res.steadyDistanceM).toBeCloseTo(2.5, 1);
  });
});

describe('computeHrZonesFromSamples', () => {
  it('computes Z1-Z5 distribution summing to 100% against effectiveMaxHr', () => {
    const samples: TelemetrySample[] = [
      { timestampSec: 0, hr: 110 }, // < 60% of 200 -> Z1
      { timestampSec: 1, hr: 130 }, // 65% -> Z2
      { timestampSec: 2, hr: 150 }, // 75% -> Z3
      { timestampSec: 3, hr: 170 }, // 85% -> Z4
      { timestampSec: 4, hr: 186 }, // 93% -> Z5
    ];

    const res = computeHrZonesFromSamples(samples, 200);
    expect(res.hasHr).toBe(true);
    expect(res.peakHr).toBe(186);
    const sum =
      res.hrZones.z1 +
      res.hrZones.z2 +
      res.hrZones.z3 +
      res.hrZones.z4 +
      res.hrZones.z5;
    expect(sum).toBe(100);
    expect(res.hrZones.z1).toBe(20);
    expect(res.hrZones.z2).toBe(20);
    expect(res.hrZones.z3).toBe(20);
    expect(res.hrZones.z4).toBe(20);
    expect(res.hrZones.z5).toBe(20);
  });
});
