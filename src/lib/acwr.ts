import { ACWR_THRESHOLDS, DEFAULT_MAX_HR } from './constants';
import type {
  AcwrResult,
  AcwrStatus,
  MatchRecord,
  OverviewKpis,
  WeeklyVolumePoint,
} from './types';

const DAY_MS = 86_400_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function round2(value: number): number {
  return Math.round(value * 100) / 100;
}

export function classifyAcwr(ratio: number | null): {
  status: AcwrStatus;
  label: string;
} {
  if (ratio === null || !Number.isFinite(ratio)) {
    return { status: 'insufficient', label: 'No Baseline' };
  }
  if (ratio < ACWR_THRESHOLDS.lowMax) {
    return { status: 'low', label: 'Low' };
  }
  if (ratio <= ACWR_THRESHOLDS.sweetSpotMax) {
    return { status: 'sweet_spot', label: 'Sweet Spot' };
  }
  if (ratio <= ACWR_THRESHOLDS.spikeMax) {
    return { status: 'spike', label: 'Spike' };
  }
  return { status: 'high_risk', label: 'High Risk' };
}

export function calculateACWR(
  matches: MatchRecord[],
  referenceDate: Date = new Date(),
  options: { anchorToLatestIfStale?: boolean } = {}
): AcwrResult {
  const { anchorToLatestIfStale = true } = options;

  let refMs = referenceDate.getTime();
  let anchoredToLatest = false;

  const validMatches = matches.filter((m) => {
    const ms = new Date(m.startTime).getTime();
    return Number.isFinite(ms);
  });

  if (anchorToLatestIfStale && validMatches.length > 0) {
    const anyIn28d = validMatches.some((m) => {
      const diff = refMs - new Date(m.startTime).getTime();
      return diff >= 0 && diff <= 28 * DAY_MS;
    });

    if (!anyIn28d) {
      const latestMs = Math.max(
        ...validMatches.map((m) => new Date(m.startTime).getTime())
      );
      refMs = latestMs;
      anchoredToLatest = true;
    }
  }

  let acuteLoad = 0;
  let total28dLoad = 0;
  let acuteMatchCount = 0;
  let chronicMatchCount = 0;

  for (const m of validMatches) {
    const matchMs = new Date(m.startTime).getTime();
    const ageMs = refMs - matchMs;
    if (ageMs < 0) continue;

    if (ageMs <= 7 * DAY_MS) {
      acuteLoad += m.trimp;
      acuteMatchCount += 1;
    }
    if (ageMs <= 28 * DAY_MS) {
      total28dLoad += m.trimp;
      chronicMatchCount += 1;
    }
  }

  const chronicLoad = total28dLoad / 4;
  const ratio = chronicLoad > 0 ? round2(acuteLoad / chronicLoad) : null;
  const { status, label } = classifyAcwr(ratio);

  return {
    ratio,
    status,
    label,
    lowBaseline: chronicMatchCount > 0 && chronicMatchCount < 3,
    acuteLoad: round1(acuteLoad),
    chronicLoad: round1(chronicLoad),
    total28dLoad: round1(total28dLoad),
    acuteMatchCount,
    chronicMatchCount,
    anchoredToLatest,
    windowEndIso: new Date(refMs).toISOString(),
  };
}

export function computeOverviewKpis(
  matches: MatchRecord[],
  referenceDate: Date = new Date()
): OverviewKpis {
  const acwr = calculateACWR(matches, referenceDate, {
    anchorToLatestIfStale: true,
  });
  const refMs = new Date(acwr.windowEndIso).getTime();

  let dist7dM = 0;
  let dist28dM = 0;
  let hiDist28dM = 0;
  let sec7d = 0;
  let sec28d = 0;
  let matchCount7d = 0;
  let matchCount28d = 0;

  for (const m of matches) {
    const ms = new Date(m.startTime).getTime();
    if (!Number.isFinite(ms)) continue;
    const ageMs = refMs - ms;
    if (ageMs < 0) continue;

    if (ageMs <= 7 * DAY_MS) {
      dist7dM += m.distanceM;
      sec7d += m.durationSec;
      matchCount7d += 1;
    }
    if (ageMs <= 28 * DAY_MS) {
      dist28dM += m.distanceM;
      hiDist28dM += m.highIntensityDistanceM;
      sec28d += m.durationSec;
      matchCount28d += 1;
    }
  }

  const gpsMatches = matches.filter((m) => m.workRateMPerMin > 0);
  const avgWorkRateMPerMin =
    gpsMatches.length > 0
      ? round1(
          gpsMatches.reduce((acc, m) => acc + m.workRateMPerMin, 0) /
            gpsMatches.length
        )
      : 0;

  const hrMatches = matches.filter((m) => m.hasHr && m.avgHr != null);
  const avgHr =
    hrMatches.length > 0
      ? Math.round(
          hrMatches.reduce((acc, m) => acc + (m.avgHr ?? 0), 0) /
            hrMatches.length
        )
      : null;

  const peakHrs = matches
    .map((m) => m.peakHr)
    .filter((v): v is number => v != null && v > 0);
  const peakHr = peakHrs.length > 0 ? Math.max(...peakHrs) : null;
  const effectiveMaxHr = Math.max(DEFAULT_MAX_HR, peakHr ?? 0);

  const highIntensityShare28dPct =
    dist28dM > 0 ? round1((hiDist28dM / dist28dM) * 100) : 0;

  return {
    distance7dKm: round1(dist7dM / 1000),
    distance28dKm: round1(dist28dM / 1000),
    highIntensityShare28dPct,
    minutes7d: Math.round(sec7d / 60),
    minutes28d: Math.round(sec28d / 60),
    matchCount7d,
    matchCount28d,
    avgWorkRateMPerMin,
    avgHr,
    peakHr,
    effectiveMaxHr,
    acwr,
  };
}

function getMondayWeekStartUtc(date: Date): Date {
  const d = new Date(
    Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate())
  );
  const day = d.getUTCDay(); // 0 = Sun, 1 = Mon, ...
  const diffToMonday = day === 0 ? -6 : 1 - day;
  d.setUTCDate(d.getUTCDate() + diffToMonday);
  return d;
}

export function computeWeeklyVolumeSeries(
  matches: MatchRecord[]
): WeeklyVolumePoint[] {
  const buckets = new Map<
    string,
    {
      weekKey: string;
      weekLabel: string;
      steadyM: number;
      highIntensityM: number;
      matchCount: number;
    }
  >();

  for (const m of matches) {
    const d = new Date(m.startTime);
    if (!Number.isFinite(d.getTime())) continue;
    const monday = getMondayWeekStartUtc(d);
    const weekKey = monday.toISOString().slice(0, 10);
    const monthNames = [
      'Jan',
      'Feb',
      'Mar',
      'Apr',
      'May',
      'Jun',
      'Jul',
      'Aug',
      'Sep',
      'Oct',
      'Nov',
      'Dec',
    ];
    const weekLabel = `${monthNames[monday.getUTCMonth()]} ${monday.getUTCDate()}`;

    const existing = buckets.get(weekKey) ?? {
      weekKey,
      weekLabel,
      steadyM: 0,
      highIntensityM: 0,
      matchCount: 0,
    };

    existing.steadyM += m.steadyDistanceM;
    existing.highIntensityM += m.highIntensityDistanceM;
    existing.matchCount += 1;
    buckets.set(weekKey, existing);
  }

  return Array.from(buckets.values())
    .sort((a, b) => a.weekKey.localeCompare(b.weekKey))
    .map((b) => {
      const steadyKm = round2(b.steadyM / 1000);
      const highIntensityKm = round2(b.highIntensityM / 1000);
      return {
        weekKey: b.weekKey,
        weekLabel: b.weekLabel,
        steadyKm,
        highIntensityKm,
        totalKm: round2(steadyKm + highIntensityKm),
        matchCount: b.matchCount,
      };
    });
}
