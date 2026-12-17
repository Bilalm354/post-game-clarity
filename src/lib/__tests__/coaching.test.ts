import { describe, expect, it } from 'vitest';
import {
  buildDashboardCoachingActions,
  buildMatchCoachingActions,
} from '../coaching';
import type { MatchPacingProfile, MatchRecord } from '../types';

function makePacing(
  overrides: Partial<MatchPacingProfile>
): MatchPacingProfile {
  return {
    binMinutes: 5,
    bins: [
      {
        minuteStart: 0,
        minuteEnd: 5,
        half: 1,
        durationSec: 300,
        distanceM: 560,
        workRateMPerMin: 112,
        highIntensityM: 120,
        sprintBursts: 2,
        avgHr: 152,
      },
      {
        minuteStart: 5,
        minuteEnd: 10,
        half: 1,
        durationSec: 300,
        distanceM: 550,
        workRateMPerMin: 110,
        highIntensityM: 110,
        sprintBursts: 2,
        avgHr: 158,
      },
      {
        minuteStart: 10,
        minuteEnd: 15,
        half: 1,
        durationSec: 300,
        distanceM: 540,
        workRateMPerMin: 108,
        highIntensityM: 100,
        sprintBursts: 1,
        avgHr: 160,
      },
    ],
    firstHalf: {
      durationSec: 1800,
      distanceM: 3300,
      workRateMPerMin: 110,
      highIntensityM: 650,
      sprintBursts: 7,
      avgHr: 156,
    },
    secondHalf: {
      durationSec: 1800,
      distanceM: 2550,
      workRateMPerMin: 85,
      highIntensityM: 350,
      sprintBursts: 3,
      avgHr: 164,
    },
    workRateChangePct: -22.7,
    hrDriftBpm: 8,
    efficiencyChangePct: -26.5,
    peak5Min: {
      minuteStart: 0,
      minuteEnd: 5,
      workRateMPerMin: 112,
      distanceM: 560,
      highIntensityM: 120,
      sprintBursts: 2,
      avgHr: 152,
    },
    fadeStartMin: 35,
    fadeSeverity: 'heavy_fade',
    verdict: 'Heavy late-game fade from min 35.',
    ...overrides,
  };
}

function makeMatch(overrides: Partial<MatchRecord>): MatchRecord {
  return {
    id: overrides.id ?? 'm_test',
    title: overrides.title ?? 'Test Match',
    startTime: overrides.startTime ?? '2026-12-07T19:00:00Z',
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
    hrZones: overrides.hrZones ?? { z1: 10, z2: 20, z3: 30, z4: 25, z5: 15 },
    speedZones: { walk: 30, jog: 35, run: 20, highIntensity: 10, sprint: 5 },
    gpsTrack: [],
    checkIn: overrides.checkIn ?? { rpe: 7, legFreshness: 4, notes: '' },
    importedAt: '2026-12-07T21:00:00Z',
    ...overrides,
  };
}

describe('buildMatchCoachingActions', () => {
  it('emits opening pace target for heavy fade plus recovery guidance when freshness is low, capped at 3', () => {
    const peer = makeMatch({
      id: 'm_peer',
      workRateMPerMin: 86,
      highIntensityDistanceM: 700,
    });
    const heavyFade = makeMatch({
      id: 'm_fade',
      workRateMPerMin: 102,
      highIntensityDistanceM: 1100,
      pacing: makePacing({
        fadeSeverity: 'heavy_fade',
        fadeStartMin: 35,
        hrDriftBpm: 9,
      }),
      checkIn: {
        rpe: 9,
        legFreshness: 2,
        notes: 'Legs heavy late on.',
      },
    });

    const actions = buildMatchCoachingActions(heavyFade, [heavyFade, peer]);
    expect(actions.length).toBeGreaterThanOrEqual(2);
    expect(actions.length).toBeLessThanOrEqual(3);

    const fadeAction = actions.find((a) => a.id === 'match-fade-pacing');
    expect(fadeAction).toBeDefined();
    expect(fadeAction!.tone).toBe('red');
    expect(fadeAction!.detail).toContain('110 m/min');
    expect(fadeAction!.detail).toContain('100 m/min');

    const recAction = actions.find((a) => a.id === 'match-recovery-strain');
    expect(recAction).toBeDefined();
    expect(recAction!.detail).toContain('leg freshness 2/5');
    expect(recAction!.detail).toContain('RPE 9/10');
  });

  it('reinforces strong negative splits and calls out high anaerobic load on indoor matches', () => {
    const strong = makeMatch({
      id: 'm_strong',
      pacing: makePacing({
        fadeSeverity: 'strong_finish',
        workRateChangePct: 11.4,
        hrDriftBpm: 3,
        firstHalf: {
          durationSec: 1800,
          distanceM: 2850,
          workRateMPerMin: 95,
          highIntensityM: 400,
          sprintBursts: 4,
          avgHr: 155,
        },
        secondHalf: {
          durationSec: 1800,
          distanceM: 3180,
          workRateMPerMin: 106,
          highIntensityM: 580,
          sprintBursts: 6,
          avgHr: 158,
        },
        fadeStartMin: null,
      }),
    });

    const strongActions = buildMatchCoachingActions(strong, [strong]);
    expect(
      strongActions.some((a) => a.id === 'match-strong-finish' && a.tone === 'emerald')
    ).toBe(true);

    const indoorHighHr = makeMatch({
      id: 'm_indoor',
      hasGps: false,
      distanceM: 0,
      workRateMPerMin: 0,
      hrZones: { z1: 5, z2: 10, z3: 25, z4: 38, z5: 22 },
      checkIn: { rpe: 8, legFreshness: 3, notes: '' },
    });
    const indoorActions = buildMatchCoachingActions(indoorHighHr, [indoorHighHr]);
    expect(
      indoorActions.some((a) => a.id === 'match-indoor-intensity')
    ).toBe(true);
  });
});

describe('buildDashboardCoachingActions', () => {
  it('returns empty array when no matches exist', () => {
    expect(buildDashboardCoachingActions([])).toEqual([]);
  });

  it('surfaces recurring fades, ACWR guardrail, and leg freshness correlation', () => {
    const ref = new Date('2026-12-10T12:00:00Z');
    const makeDay = (daysAgo: number) =>
      new Date(ref.getTime() - daysAgo * 86_400_000).toISOString();

    const matches: MatchRecord[] = [
      makeMatch({
        id: 'm1',
        startTime: makeDay(1),
        trimp: 180,
        workRateMPerMin: 88,
        highIntensityDistanceM: 1200,
        pacing: makePacing({ fadeSeverity: 'heavy_fade', fadeStartMin: 35 }),
        checkIn: { rpe: 8, legFreshness: 2, position: 'WING', result: 'L', notes: '' },
      }),
      makeMatch({
        id: 'm2',
        startTime: makeDay(3),
        trimp: 175,
        workRateMPerMin: 90,
        highIntensityDistanceM: 1150,
        pacing: makePacing({ fadeSeverity: 'moderate_fade', fadeStartMin: 40 }),
        checkIn: { rpe: 8, legFreshness: 3, position: 'WING', result: 'L', notes: '' },
      }),
      makeMatch({
        id: 'm3',
        startTime: makeDay(12),
        trimp: 100,
        workRateMPerMin: 106,
        highIntensityDistanceM: 800,
        pacing: makePacing({ fadeSeverity: 'strong_finish', workRateChangePct: 10, fadeStartMin: null }),
        checkIn: { rpe: 7, legFreshness: 5, position: 'MID', result: 'W', notes: '' },
      }),
      makeMatch({
        id: 'm4',
        startTime: makeDay(20),
        trimp: 100,
        workRateMPerMin: 104,
        highIntensityDistanceM: 760,
        pacing: makePacing({ fadeSeverity: 'steady', workRateChangePct: 1, fadeStartMin: null }),
        checkIn: { rpe: 7, legFreshness: 4, position: 'MID', result: 'W', notes: '' },
      }),
    ];

    const actions = buildDashboardCoachingActions(matches, ref);
    expect(actions.length).toBeGreaterThanOrEqual(2);
    expect(actions.length).toBeLessThanOrEqual(3);
    expect(actions.some((a) => a.id === 'dash-recurring-fade')).toBe(true);
    expect(
      actions.some((a) => a.id === 'dash-acwr-high-risk' || a.id === 'dash-acwr-spike')
    ).toBe(true);
    // All copy obeys no-em-dash rule
    for (const a of actions) {
      expect(a.title).not.toContain('—');
      expect(a.detail).not.toContain('—');
    }
  });

  it('detects freshness-to-output correlation and diary role/win patterns when workload is steady', () => {
    const ref = new Date('2026-12-10T12:00:00Z');
    const makeDay = (daysAgo: number) =>
      new Date(ref.getTime() - daysAgo * 86_400_000).toISOString();

    const matches: MatchRecord[] = [
      makeMatch({
        id: 's1',
        startTime: makeDay(2),
        trimp: 120,
        workRateMPerMin: 108,
        highIntensityDistanceM: 1200,
        pacing: makePacing({ fadeSeverity: 'steady', workRateChangePct: 2, fadeStartMin: null }),
        checkIn: { rpe: 7, legFreshness: 5, position: 'WING', result: 'W', notes: '' },
      }),
      makeMatch({
        id: 's2',
        startTime: makeDay(9),
        trimp: 120,
        workRateMPerMin: 106,
        highIntensityDistanceM: 1180,
        pacing: makePacing({ fadeSeverity: 'steady', workRateChangePct: 1, fadeStartMin: null }),
        checkIn: { rpe: 7, legFreshness: 4, position: 'WING', result: 'W', notes: '' },
      }),
      makeMatch({
        id: 's3',
        startTime: makeDay(16),
        trimp: 120,
        workRateMPerMin: 86,
        highIntensityDistanceM: 720,
        pacing: makePacing({ fadeSeverity: 'steady', workRateChangePct: -4, fadeStartMin: null }),
        checkIn: { rpe: 8, legFreshness: 2, position: 'DEF', result: 'L', notes: '' },
      }),
      makeMatch({
        id: 's4',
        startTime: makeDay(23),
        trimp: 120,
        workRateMPerMin: 88,
        highIntensityDistanceM: 740,
        pacing: makePacing({ fadeSeverity: 'steady', workRateChangePct: -3, fadeStartMin: null }),
        checkIn: { rpe: 8, legFreshness: 3, position: 'DEF', result: 'L', notes: '' },
      }),
    ];

    const actions = buildDashboardCoachingActions(matches, ref);
    expect(actions.some((a) => a.id === 'dash-acwr-sweet-spot')).toBe(true);
    expect(actions.some((a) => a.id === 'dash-freshness-correlation')).toBe(true);
    expect(actions.some((a) => a.id === 'dash-position-demand')).toBe(true);
  });
});
