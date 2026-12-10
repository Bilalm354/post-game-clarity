import { describe, expect, it } from 'vitest';
import { buildPerformanceSummary } from '../insights';
import { generateSampleMatches } from '../sampleData';
import type { MatchRecord } from '../types';

const REF_DATE = new Date('2026-06-15T12:00:00Z');

function cloneMatchAtOffset(
  template: MatchRecord,
  daysAgo: number,
  overrides: Partial<MatchRecord>
): MatchRecord {
  const startTime = new Date(
    REF_DATE.getTime() - daysAgo * 86_400_000
  ).toISOString();
  return {
    ...template,
    id: `test-match-${daysAgo}-${Math.random().toString(36).slice(2, 7)}`,
    startTime,
    ...overrides,
  };
}

describe('buildPerformanceSummary', () => {
  it('returns clear empty state guidance when no matches are provided', () => {
    const summary = buildPerformanceSummary([], REF_DATE);

    expect(summary.rhythm.badge).toBe('0 matches');
    expect(summary.trends.badge).toBe('No Baseline');
    expect(summary.trends.tone).toBe('slate');
    expect(summary.fitness.badge).toBe('Pending');
    expect(summary.fitness.tone).toBe('slate');
    expect(summary.formatRuleSummary).toContain('78 min');
    expect(summary.formatRuleSummary).toContain('54 min');
  });

  it('summarizes 8 sample matches with weekly rhythm, format split, and format rules', () => {
    const matches = generateSampleMatches(REF_DATE);
    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.headline.length).toBeGreaterThan(0);
    expect(summary.rhythm.badge).toBe('2.0 / wk');
    expect(summary.rhythm.summary).toContain('5-a-side');
    expect(summary.rhythm.summary).toContain('8-a-side');
    expect(summary.formatRuleSummary).toContain('78 min');
    expect(summary.formatRuleSummary).toContain('54 min');
  });

  it('detects improving aerobic efficiency when recent matches hold higher pace at lower HR', () => {
    const template = generateSampleMatches(REF_DATE)[0];
    const matches: MatchRecord[] = [
      cloneMatchAtOffset(template, 21, {
        format: '8-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 90,
        avgHr: 165,
      }),
      cloneMatchAtOffset(template, 14, {
        format: '8-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 92,
        avgHr: 164,
      }),
      cloneMatchAtOffset(template, 7, {
        format: '8-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 108,
        avgHr: 152,
      }),
      cloneMatchAtOffset(template, 1, {
        format: '8-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 110,
        avgHr: 150,
      }),
    ];

    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.fitness.badge).toBe('Improving');
    expect(summary.fitness.tone).toBe('emerald');
    expect(summary.fitness.summary).toContain('in 8-a-side matches');
  });

  it('flags working harder and mentions fatigue when efficiency dips with low leg freshness', () => {
    const template = generateSampleMatches(REF_DATE)[0];
    const matches: MatchRecord[] = [
      cloneMatchAtOffset(template, 21, {
        format: '5-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 110,
        avgHr: 150,
        checkIn: { rpe: 6, legFreshness: 4, notes: '' },
      }),
      cloneMatchAtOffset(template, 14, {
        format: '5-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 108,
        avgHr: 152,
        checkIn: { rpe: 6, legFreshness: 4, notes: '' },
      }),
      cloneMatchAtOffset(template, 7, {
        format: '5-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 90,
        avgHr: 168,
        checkIn: { rpe: 9, legFreshness: 2, notes: '' },
      }),
      cloneMatchAtOffset(template, 1, {
        format: '5-a-side',
        hasGps: true,
        hasHr: true,
        workRateMPerMin: 88,
        avgHr: 170,
        checkIn: { rpe: 9, legFreshness: 2, notes: '' },
      }),
    ];

    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.fitness.badge).toBe('Working Harder');
    expect(summary.fitness.tone).toBe('amber');
    expect(summary.fitness.summary.toLowerCase()).toContain('fatigue');
  });

  it('falls back to HR Baseline Set for indoor-only HR matches without GPS pace', () => {
    const template = generateSampleMatches(REF_DATE)[0];
    const matches: MatchRecord[] = [
      cloneMatchAtOffset(template, 14, {
        hasGps: false,
        workRateMPerMin: 0,
        hasHr: true,
        avgHr: 154,
      }),
      cloneMatchAtOffset(template, 7, {
        hasGps: false,
        workRateMPerMin: 0,
        hasHr: true,
        avgHr: 158,
      }),
      cloneMatchAtOffset(template, 2, {
        hasGps: false,
        workRateMPerMin: 0,
        hasHr: true,
        avgHr: 156,
      }),
    ];

    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.fitness.badge).toBe('HR Baseline Set');
    expect(summary.fitness.tone).toBe('sky');
    expect(summary.fitness.summary).toContain('156 bpm');
  });

  it('uses calm Light Month / Return trend badge instead of High Fatigue Risk when <3 matches exist in 28d', () => {
    const template = generateSampleMatches(REF_DATE)[0];
    const matches: MatchRecord[] = [
      cloneMatchAtOffset(template, 22, { format: '5-a-side', trimp: 130 }),
      cloneMatchAtOffset(template, 2, { format: '8-a-side', trimp: 120 }),
    ];

    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.trends.badge).toBe('Light Month / Return');
    expect(summary.trends.tone).toBe('sky');
    expect(summary.trends.summary.toLowerCase()).toContain('quiet month');
  });

  it('selects the dominant format cohort across mixed multi-month schedules and appends overall cadence', () => {
    const template = generateSampleMatches(REF_DATE)[0];
    const matches: MatchRecord[] = [
      cloneMatchAtOffset(template, 140, { format: '8-a-side', hasGps: true, hasHr: true, workRateMPerMin: 78, avgHr: 156 }),
      cloneMatchAtOffset(template, 120, { format: '8-a-side', hasGps: true, hasHr: true, workRateMPerMin: 80, avgHr: 155 }),
      cloneMatchAtOffset(template, 95, { format: '5-a-side', hasGps: true, hasHr: true, workRateMPerMin: 70, avgHr: 160 }),
      cloneMatchAtOffset(template, 75, { format: '5-a-side', hasGps: true, hasHr: true, workRateMPerMin: 72, avgHr: 158 }),
      cloneMatchAtOffset(template, 60, { format: '5-a-side', hasGps: true, hasHr: true, workRateMPerMin: 74, avgHr: 156 }),
      cloneMatchAtOffset(template, 45, { format: '5-a-side', hasGps: true, hasHr: true, workRateMPerMin: 75, avgHr: 154 }),
      cloneMatchAtOffset(template, 25, { format: '8-a-side', hasGps: true, hasHr: true, workRateMPerMin: 84, avgHr: 148 }),
      cloneMatchAtOffset(template, 10, { format: '8-a-side', hasGps: true, hasHr: true, workRateMPerMin: 86, avgHr: 146 }),
      cloneMatchAtOffset(template, 2, { format: '8-a-side', hasGps: true, hasHr: true, workRateMPerMin: 88, avgHr: 145 }),
    ];

    const summary = buildPerformanceSummary(matches, REF_DATE);

    expect(summary.fitness.summary).toContain('in 8-a-side matches');
    expect(summary.fitness.badge).toBe('Improving');
    expect(summary.rhythm.summary).toContain('overall');
  });
});
