import { MATCH_FORMATS } from './constants';
import type { MatchFormat, MatchRecord } from './types';

export type BenchmarkTone = 'emerald' | 'sky' | 'amber' | 'slate';

export interface BenchmarkChip {
  label: string;
  tone: BenchmarkTone;
}

export type PersonalBestKey =
  | 'work_rate'
  | 'top_speed'
  | 'fast_running'
  | 'sprints'
  | 'distance';

export interface PersonalBestTag {
  key: PersonalBestKey;
  label: string;
  valueLabel: string;
}

export interface MatchBenchmark {
  format: MatchFormat;
  formatMatchCount: number;
  peerCount: number;
  deltas: {
    workRatePct: number | null;
    distancePct: number | null;
    highIntensityPct: number | null;
    sprintsDiff: number | null;
    avgHrDiff: number | null;
    secondHalfPctDiff: number | null;
  };
  baselines: {
    avgWorkRateMPerMin: number | null;
    avgDistanceKm: number | null;
    avgHighIntensityM: number | null;
    avgSprints: number | null;
    avgHr: number | null;
  };
  rankInFormat: {
    rank: number;
    total: number;
    metric: 'workRate' | 'trimp';
  } | null;
  pbs: PersonalBestTag[];
  chips: BenchmarkChip[];
  shiftHeadline: string | null;
}

export interface PersonalBestEntry {
  value: number;
  matchId: string;
  dateIso: string;
}

export interface FormatPersonalBests {
  format: MatchFormat;
  matchCount: number;
  gpsMatchCount: number;
  workRateMPerMin: PersonalBestEntry | null;
  maxSpeedKmh: PersonalBestEntry | null;
  highIntensityDistanceM: PersonalBestEntry | null;
  sprintBursts: PersonalBestEntry | null;
  distanceKm: PersonalBestEntry | null;
  peak5MinWorkRate: PersonalBestEntry | null;
  record: {
    wins: number;
    draws: number;
    losses: number;
    goals: number;
    assists: number;
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

function mean(values: number[]): number | null {
  if (values.length === 0) return null;
  return values.reduce((acc, v) => acc + v, 0) / values.length;
}

function pctDelta(targetValue: number, baselineValue: number | null): number | null {
  if (baselineValue == null || !Number.isFinite(baselineValue) || baselineValue <= 0) {
    return null;
  }
  return Math.round(((targetValue - baselineValue) / baselineValue) * 100);
}

export function computeMatchBenchmark(
  target: MatchRecord,
  allMatches: MatchRecord[]
): MatchBenchmark {
  const cohort = [
    target,
    ...allMatches.filter((m) => m.format === target.format && m.id !== target.id),
  ];
  const peers = cohort.filter((m) => m.id !== target.id);

  const peerWrList = peers
    .filter((m) => m.hasGps && m.workRateMPerMin > 0)
    .map((m) => m.workRateMPerMin);
  const peerDistMList = peers
    .filter((m) => m.hasGps && m.distanceM > 0)
    .map((m) => m.distanceM);
  const peerHiMList = peers
    .filter((m) => m.hasGps && m.distanceM > 0)
    .map((m) => m.highIntensityDistanceM);
  const peerSprintList = peers
    .filter((m) => m.hasGps && m.distanceM > 0)
    .map((m) => m.sprintBursts);
  const peerHrList = peers
    .filter((m) => m.hasHr && m.avgHr != null && m.avgHr > 0)
    .map((m) => m.avgHr as number);
  const peerSecondHalfList = peers
    .filter((m) => m.hasGps && m.pacing?.workRateChangePct != null)
    .map((m) => m.pacing!.workRateChangePct as number);

  const rawAvgWr = mean(peerWrList);
  const rawAvgDistM = mean(peerDistMList);
  const rawAvgHiM = mean(peerHiMList);
  const rawAvgSprints = mean(peerSprintList);
  const rawAvgHr = mean(peerHrList);
  const rawAvgSecondHalf = mean(peerSecondHalfList);

  const targetHasGpsDistance = target.hasGps && target.distanceM > 0;
  const targetHasWorkRate = target.hasGps && target.workRateMPerMin > 0;

  const workRatePct = targetHasWorkRate
    ? pctDelta(target.workRateMPerMin, rawAvgWr)
    : null;
  const distancePct = targetHasGpsDistance
    ? pctDelta(target.distanceM, rawAvgDistM)
    : null;
  const highIntensityPct =
    targetHasGpsDistance && target.highIntensityDistanceM >= 0
      ? pctDelta(target.highIntensityDistanceM, rawAvgHiM)
      : null;
  const sprintsDiff =
    targetHasGpsDistance && rawAvgSprints != null
      ? round1(target.sprintBursts - rawAvgSprints)
      : null;
  const avgHrDiff =
    target.hasHr && target.avgHr != null && rawAvgHr != null
      ? Math.round(target.avgHr - rawAvgHr)
      : null;
  const secondHalfPctDiff =
    target.hasGps &&
    target.pacing?.workRateChangePct != null &&
    rawAvgSecondHalf != null
      ? round1(target.pacing.workRateChangePct - rawAvgSecondHalf)
      : null;

  const baselines = {
    avgWorkRateMPerMin: rawAvgWr != null ? round1(rawAvgWr) : null,
    avgDistanceKm: rawAvgDistM != null ? round2(rawAvgDistM / 1000) : null,
    avgHighIntensityM: rawAvgHiM != null ? Math.round(rawAvgHiM) : null,
    avgSprints: rawAvgSprints != null ? round1(rawAvgSprints) : null,
    avgHr: rawAvgHr != null ? Math.round(rawAvgHr) : null,
  };

  // Rank in format: prefer workRate on GPS matches, fall back to TRIMP
  let rankInFormat: MatchBenchmark['rankInFormat'] = null;
  if (targetHasWorkRate) {
    const eligible = cohort.filter((m) => m.hasGps && m.workRateMPerMin > 0);
    if (eligible.length >= 2) {
      const rank =
        1 +
        eligible.filter((m) => m.workRateMPerMin > target.workRateMPerMin).length;
      rankInFormat = {
        rank,
        total: eligible.length,
        metric: 'workRate',
      };
    }
  } else if (target.trimp > 0) {
    const eligible = cohort.filter((m) => m.trimp > 0);
    if (eligible.length >= 2) {
      const rank = 1 + eligible.filter((m) => m.trimp > target.trimp).length;
      rankInFormat = {
        rank,
        total: eligible.length,
        metric: 'trimp',
      };
    }
  }

  // Personal Bests within format (only when >= 2 eligible matches exist and target > 0)
  const pbs: PersonalBestTag[] = [];
  const checkPb = (
    key: PersonalBestKey,
    label: string,
    targetVal: number,
    valueLabel: string,
    eligibleValues: number[]
  ) => {
    if (eligibleValues.length < 2 || targetVal <= 0) return;
    const maxVal = Math.max(...eligibleValues);
    if (targetVal >= maxVal) {
      pbs.push({ key, label, valueLabel });
    }
  };

  if (target.hasGps) {
    checkPb(
      'work_rate',
      'PB Pace',
      target.workRateMPerMin,
      `${target.workRateMPerMin} m/min`,
      cohort.filter((m) => m.hasGps && m.workRateMPerMin > 0).map((m) => m.workRateMPerMin)
    );
    checkPb(
      'top_speed',
      'PB Top Speed',
      target.maxSpeedKmh,
      `${target.maxSpeedKmh} km/h`,
      cohort.filter((m) => m.hasGps && m.maxSpeedKmh > 0).map((m) => m.maxSpeedKmh)
    );
    checkPb(
      'fast_running',
      'PB Fast Run',
      target.highIntensityDistanceM,
      `${Math.round(target.highIntensityDistanceM)} m`,
      cohort
        .filter((m) => m.hasGps && m.highIntensityDistanceM > 0)
        .map((m) => m.highIntensityDistanceM)
    );
    checkPb(
      'sprints',
      'PB Sprints',
      target.sprintBursts,
      `${target.sprintBursts} sprints`,
      cohort.filter((m) => m.hasGps && m.sprintBursts > 0).map((m) => m.sprintBursts)
    );
    checkPb(
      'distance',
      'PB Distance',
      target.distanceM,
      `${(target.distanceM / 1000).toFixed(2)} km`,
      cohort.filter((m) => m.hasGps && m.distanceM > 0).map((m) => m.distanceM)
    );
  }

  // Up to 3 concise high-signal chips: PBs first, then pace/HI deltas, rank, sprints
  const chips: BenchmarkChip[] = [];
  for (const pb of pbs) {
    if (chips.length >= 3) break;
    chips.push({ label: pb.label, tone: 'emerald' });
  }
  if (chips.length < 3 && workRatePct != null && Math.abs(workRatePct) >= 5) {
    chips.push({
      label: `${workRatePct > 0 ? '+' : ''}${workRatePct}% pace`,
      tone: workRatePct > 0 ? 'sky' : 'amber',
    });
  }
  if (
    chips.length < 3 &&
    highIntensityPct != null &&
    Math.abs(highIntensityPct) >= 8
  ) {
    chips.push({
      label: `${highIntensityPct > 0 ? '+' : ''}${highIntensityPct}% fast run`,
      tone: highIntensityPct > 0 ? 'sky' : 'amber',
    });
  }
  if (
    chips.length < 3 &&
    rankInFormat != null &&
    rankInFormat.rank <= 2 &&
    rankInFormat.total >= 3
  ) {
    chips.push({
      label: `#${rankInFormat.rank} of ${rankInFormat.total} ${target.format}`,
      tone: rankInFormat.rank === 1 ? 'emerald' : 'sky',
    });
  }
  if (chips.length < 3 && sprintsDiff != null && Math.abs(sprintsDiff) >= 2) {
    const roundedDiff = Math.round(sprintsDiff);
    if (roundedDiff !== 0) {
      chips.push({
        label: `${roundedDiff > 0 ? '+' : ''}${roundedDiff} sprints`,
        tone: roundedDiff > 0 ? 'sky' : 'amber',
      });
    }
  }

  let shiftHeadline: string | null = null;
  if (peers.length === 0) {
    shiftHeadline = `First ${target.format} match logged (baseline set)`;
  } else if (rankInFormat && rankInFormat.rank === 1) {
    if (rankInFormat.metric === 'workRate' && workRatePct != null) {
      shiftHeadline = `Best pace across ${rankInFormat.total} ${target.format} games (${
        workRatePct > 0 ? '+' : ''
      }${workRatePct}% vs avg)`;
    } else {
      shiftHeadline = `Highest ${target.format} workload across ${rankInFormat.total} games`;
    }
  } else if (workRatePct != null) {
    if (workRatePct >= 5) {
      shiftHeadline = `Stronger shift: +${workRatePct}% pace vs your ${target.format} average`;
    } else if (workRatePct <= -5) {
      shiftHeadline = `${workRatePct}% pace vs your ${target.format} average`;
    } else {
      shiftHeadline = `Right on your ${target.format} pace average`;
    }
  } else if (avgHrDiff != null) {
    shiftHeadline = `Avg HR ${avgHrDiff > 0 ? '+' : ''}${avgHrDiff} bpm vs your ${
      target.format
    } average`;
  }

  return {
    format: target.format,
    formatMatchCount: cohort.length,
    peerCount: peers.length,
    deltas: {
      workRatePct,
      distancePct,
      highIntensityPct,
      sprintsDiff,
      avgHrDiff,
      secondHalfPctDiff,
    },
    baselines,
    rankInFormat,
    pbs,
    chips,
    shiftHeadline,
  };
}

function pickBestEntry(
  matches: MatchRecord[],
  extractor: (m: MatchRecord) => number
): PersonalBestEntry | null {
  let best: PersonalBestEntry | null = null;

  for (const m of matches) {
    const val = extractor(m);
    if (!Number.isFinite(val) || val <= 0) continue;

    if (
      !best ||
      val > best.value ||
      (val === best.value &&
        new Date(m.startTime).getTime() > new Date(best.dateIso).getTime())
    ) {
      best = {
        value: val,
        matchId: m.id,
        dateIso: m.startTime,
      };
    }
  }

  return best;
}

export function computeFormatPersonalBests(
  matches: MatchRecord[]
): FormatPersonalBests[] {
  const results: FormatPersonalBests[] = [];

  for (const format of MATCH_FORMATS) {
    const subset = matches.filter((m) => m.format === format);
    if (subset.length === 0) continue;

    const gpsSubset = subset.filter((m) => m.hasGps);

    let wins = 0;
    let draws = 0;
    let losses = 0;
    let goals = 0;
    let assists = 0;

    for (const m of subset) {
      if (m.checkIn.result === 'W') wins += 1;
      else if (m.checkIn.result === 'D') draws += 1;
      else if (m.checkIn.result === 'L') losses += 1;

      if (m.checkIn.goals != null && Number.isFinite(m.checkIn.goals)) {
        goals += Math.max(0, m.checkIn.goals);
      }
      if (m.checkIn.assists != null && Number.isFinite(m.checkIn.assists)) {
        assists += Math.max(0, m.checkIn.assists);
      }
    }

    results.push({
      format,
      matchCount: subset.length,
      gpsMatchCount: gpsSubset.length,
      workRateMPerMin: pickBestEntry(gpsSubset, (m) => m.workRateMPerMin),
      maxSpeedKmh: pickBestEntry(gpsSubset, (m) => m.maxSpeedKmh),
      highIntensityDistanceM: pickBestEntry(gpsSubset, (m) =>
        Math.round(m.highIntensityDistanceM)
      ),
      sprintBursts: pickBestEntry(gpsSubset, (m) => m.sprintBursts),
      distanceKm: pickBestEntry(gpsSubset, (m) => round2(m.distanceM / 1000)),
      peak5MinWorkRate: pickBestEntry(
        gpsSubset,
        (m) => m.pacing?.peak5Min?.workRateMPerMin ?? 0
      ),
      record: { wins, draws, losses, goals, assists },
    });
  }

  return results;
}
