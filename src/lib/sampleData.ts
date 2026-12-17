import { computeMatchMetrics } from './metrics';
import type {
  GpsPoint,
  MatchCheckIn,
  MatchFormat,
  MatchRecord,
  TelemetrySample,
} from './types';

function seededRand(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (Math.imul(1664525, state) + 1013904223) >>> 0;
    return state / 0xffffffff;
  };
}

function getMostRecentWeekdayUtc(
  referenceDate: Date,
  targetUtcDay: number,
  utcHour: number
): Date {
  const d = new Date(
    Date.UTC(
      referenceDate.getUTCFullYear(),
      referenceDate.getUTCMonth(),
      referenceDate.getUTCDate(),
      utcHour,
      0,
      0,
      0
    )
  );
  const diff = (d.getUTCDay() - targetUtcDay + 7) % 7;
  d.setUTCDate(d.getUTCDate() - diff);
  if (d.getTime() > referenceDate.getTime()) {
    d.setUTCDate(d.getUTCDate() - 7);
  }
  return d;
}

type SamplePacingProfile =
  | 'heavy_fade'
  | 'moderate_fade'
  | 'steady'
  | 'strong_finish'
  | 'indoor_hr';

interface SampleMatchSpec {
  weekOffset: number; // 0 = most recent week, 3 = 3 weeks earlier
  weekday: 'tue' | 'thu';
  title: string;
  format: MatchFormat;
  durationMin: number;
  hasGps: boolean;
  baseAvgHr: number;
  peakHr: number;
  baseSpeedKmh: number;
  sprintBurstCount: number;
  pacingProfile: SamplePacingProfile;
  seed: number;
  checkIn: MatchCheckIn;
}

const SAMPLE_SPECS: SampleMatchSpec[] = [
  {
    weekOffset: 3,
    weekday: 'tue',
    title: 'Tuesday 5-a-side Cage',
    format: '5-a-side',
    durationMin: 48,
    hasGps: true,
    baseAvgHr: 158,
    peakHr: 184,
    baseSpeedKmh: 6.8,
    sprintBurstCount: 7,
    pacingProfile: 'strong_finish',
    seed: 101,
    checkIn: {
      rpe: 7,
      legFreshness: 4,
      result: 'W',
      score: '7-5',
      goals: 2,
      assists: 2,
      position: 'MID',
      surface: '3G',
      notes: 'Sharp high-press rotations, calves felt lively throughout.',
    },
  },
  {
    weekOffset: 3,
    weekday: 'thu',
    title: 'Thursday 8-a-side Floodlit',
    format: '8-a-side',
    durationMin: 64,
    hasGps: true,
    baseAvgHr: 154,
    peakHr: 182,
    baseSpeedKmh: 7.1,
    sprintBurstCount: 10,
    pacingProfile: 'steady',
    seed: 202,
    checkIn: {
      rpe: 7,
      legFreshness: 4,
      result: 'W',
      score: '4-2',
      goals: 1,
      assists: 1,
      position: 'MID',
      surface: '3G',
      notes: 'Controlled box-to-box tempo; solid recovery between transitions.',
    },
  },
  {
    weekOffset: 2,
    weekday: 'tue',
    title: 'Tuesday 5-a-side Roof',
    format: '5-a-side',
    durationMin: 50,
    hasGps: true,
    baseAvgHr: 162,
    peakHr: 186,
    baseSpeedKmh: 7.0,
    sprintBurstCount: 8,
    pacingProfile: 'steady',
    seed: 303,
    checkIn: {
      rpe: 8,
      legFreshness: 3,
      result: 'D',
      score: '4-4',
      goals: 1,
      assists: 0,
      position: 'DEF',
      surface: '3G',
      notes: 'Fast small-sided duels; short recovery windows in the middle third.',
    },
  },
  {
    weekOffset: 2,
    weekday: 'thu',
    title: 'Thursday 8-a-side League',
    format: '8-a-side',
    durationMin: 68,
    hasGps: true,
    baseAvgHr: 159,
    peakHr: 188,
    baseSpeedKmh: 7.4,
    sprintBurstCount: 12,
    pacingProfile: 'moderate_fade',
    seed: 404,
    checkIn: {
      rpe: 8,
      legFreshness: 3,
      result: 'L',
      score: '2-3',
      goals: 0,
      assists: 1,
      position: 'WING',
      surface: 'Grass',
      notes: 'Heavy second-half overlap runs down the left channel.',
    },
  },
  {
    weekOffset: 1,
    weekday: 'tue',
    title: 'Tuesday 5-a-side Indoor Dome',
    format: '5-a-side',
    durationMin: 52,
    hasGps: false, // 1 indoor match with no GPS
    baseAvgHr: 166,
    peakHr: 191, // Observed peak HR > 190 default baseline
    baseSpeedKmh: 0,
    sprintBurstCount: 0,
    pacingProfile: 'indoor_hr',
    seed: 505,
    checkIn: {
      rpe: 9,
      legFreshness: 2,
      result: 'W',
      score: '6-4',
      goals: 1,
      assists: 2,
      position: 'Mixed',
      surface: 'Indoor',
      notes: 'Indoor dome session, no GPS signal, non-stop transitions and high HR.',
    },
  },
  {
    weekOffset: 1,
    weekday: 'thu',
    title: 'Thursday 8-a-side Cup',
    format: '8-a-side',
    durationMin: 66,
    hasGps: true,
    baseAvgHr: 160,
    peakHr: 187,
    baseSpeedKmh: 7.3,
    sprintBurstCount: 11,
    pacingProfile: 'strong_finish',
    seed: 606,
    checkIn: {
      rpe: 8,
      legFreshness: 3,
      result: 'W',
      score: '5-3',
      goals: 2,
      assists: 1,
      position: 'MID',
      surface: '3G',
      notes: 'Good aerobic recovery after Tuesday indoor load; strong closing 15 min.',
    },
  },
  {
    weekOffset: 0,
    weekday: 'tue',
    title: 'Tuesday 5-a-side Tempo',
    format: '5-a-side',
    durationMin: 50,
    hasGps: true,
    baseAvgHr: 161,
    peakHr: 185,
    baseSpeedKmh: 7.2,
    sprintBurstCount: 9,
    pacingProfile: 'steady',
    seed: 707,
    checkIn: {
      rpe: 7,
      legFreshness: 4,
      result: 'W',
      score: '6-3',
      goals: 1,
      assists: 1,
      position: 'WING',
      surface: '3G',
      notes: 'Quick 1-2 combinations, high-intensity bursts stayed crisp.',
    },
  },
  {
    weekOffset: 0,
    weekday: 'thu',
    title: 'Thursday 8-a-side Derby',
    format: '8-a-side',
    durationMin: 70,
    hasGps: true,
    baseAvgHr: 164,
    peakHr: 189,
    baseSpeedKmh: 7.6,
    sprintBurstCount: 14,
    pacingProfile: 'heavy_fade',
    seed: 808,
    checkIn: {
      rpe: 8,
      legFreshness: 3,
      result: 'L',
      score: '3-4',
      goals: 1,
      assists: 0,
      position: 'WING',
      surface: '3G',
      notes: 'Went hard early pressing high; legs faded after 40 min and hamstrings felt tight late.',
    },
  },
];

function downsampleSampleTrack(points: GpsPoint[], maxPoints = 480): GpsPoint[] {
  if (points.length <= maxPoints) return points;
  const result: GpsPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    result.push(points[Math.round(i * step)]);
  }
  return result;
}

function getPacingFactor(profile: SamplePacingProfile, progress: number): number {
  switch (profile) {
    case 'heavy_fade':
      if (progress < 0.28) return 1.18;
      if (progress < 0.5) return 1.08;
      if (progress < 0.58) return 0.94;
      if (progress < 0.78) return 0.8;
      return 0.74;
    case 'moderate_fade':
      if (progress < 0.5) return 1.04;
      if (progress < 0.68) return 0.98;
      return 0.86;
    case 'strong_finish':
      if (progress < 0.5) return 0.92;
      if (progress < 0.72) return 1.03;
      return 1.14;
    case 'steady':
    case 'indoor_hr':
    default:
      return 1.0;
  }
}

function buildRealisticTelemetry(spec: SampleMatchSpec): {
  samples: TelemetrySample[];
  gpsTrack: GpsPoint[];
} {
  const rand = seededRand(spec.seed);
  const totalSec = spec.durationMin * 60;
  const stepSec = 2; // 0.5 Hz sampling keeps data lean & fast
  const totalSamples = Math.floor(totalSec / stepSec);

  // Schedule deterministic sprint bursts (>= 4s each = >= 2 samples) shaped by pacing profile
  const sprintWindows = new Set<number>();
  for (let b = 0; b < spec.sprintBurstCount; b += 1) {
    const rawFrac = (b + 0.5) / Math.max(1, spec.sprintBurstCount);
    let warpedFrac = rawFrac;
    if (spec.pacingProfile === 'heavy_fade') {
      // Cluster sprints earlier in the match
      warpedFrac = Math.pow(rawFrac, 1.35) * 0.9;
    } else if (spec.pacingProfile === 'strong_finish') {
      // Save extra sprints for the second half
      warpedFrac = 0.08 + Math.pow(rawFrac, 0.78) * 0.9;
    }
    const center = Math.min(
      totalSamples - 4,
      Math.max(2, Math.floor(warpedFrac * totalSamples))
    );
    sprintWindows.add(center);
    sprintWindows.add(center + 1);
    if (b % 2 === 0) sprintWindows.add(center + 2);
  }

  // Realistic pitch center (slightly rotated urban 5v5 / 8v8 pitch)
  const centerLat = 51.5194;
  const centerLon = -0.0754;
  const halfLenLat = spec.format === '8-a-side' ? 0.00034 : 0.0002;
  const halfWidLon = spec.format === '8-a-side' ? 0.00038 : 0.00022;
  const angleRad = 0.28;

  const samples: TelemetrySample[] = [];
  const rawGpsTrack: GpsPoint[] = [];

  // Stateful box-to-box football movement
  let px = 0;
  let py = 0;

  for (let i = 0; i < totalSamples; i += 1) {
    const tSec = i * stepSec;
    const progress = i / totalSamples;
    const half: 1 | 2 = tSec < totalSec / 2 ? 1 : 2;

    // Heart rate warmup curve + interval oscillations + late drift
    const warmup = Math.min(1, progress / 0.12);
    const wave =
      Math.sin(progress * Math.PI * 14 + spec.seed) * 10 +
      Math.cos(progress * Math.PI * 5) * 6;
    const isSprint = spec.hasGps && sprintWindows.has(i);
    const sprintHrBump = isSprint ? 11 : 0;
    const profileHrDrift =
      spec.pacingProfile === 'heavy_fade'
        ? progress * 12
        : spec.pacingProfile === 'indoor_hr'
        ? progress * 11
        : spec.pacingProfile === 'strong_finish'
        ? progress * 8
        : progress * 5;
    const rawHr =
      105 +
      warmup * (spec.baseAvgHr - 105) +
      wave +
      profileHrDrift +
      sprintHrBump +
      (rand() - 0.5) * 4;
    const hr = Math.round(
      Math.min(spec.peakHr, Math.max(98, i === totalSamples - 15 ? spec.peakHr : rawHr))
    );

    if (!spec.hasGps) {
      samples.push({
        timestampSec: tSec,
        hr,
        speedKmh: null,
        lat: null,
        lon: null,
      });
      continue;
    }

    const pacingFactor = getPacingFactor(spec.pacingProfile, progress);
    let speedKmh: number;
    if (isSprint) {
      speedKmh = (18.8 + rand() * 4.8) * (pacingFactor >= 1 ? 1.02 : 0.97);
    } else {
      const surge = Math.sin(progress * Math.PI * 18 + rand() * 0.4);
      if (surge > 0.78) {
        speedKmh = (15.2 + rand() * 2.5) * pacingFactor;
      } else if (surge > 0.4) {
        speedKmh = (11.2 + rand() * 3.2) * pacingFactor;
      } else if (surge > -0.1) {
        speedKmh = (6.2 + rand() * 3.4) * pacingFactor;
      } else {
        speedKmh = (2.0 + rand() * 2.8) * Math.max(0.85, pacingFactor);
      }
    }
    speedKmh = Math.round(Math.min(26.5, Math.max(1.2, speedKmh)) * 10) / 10;

    // Football movement with subtle 1st vs 2nd half pitch bias (simulates switching ends)
    const halfBiasX = half === 1 ? -0.16 : 0.16;
    const targetX =
      Math.sin(progress * Math.PI * 10 + spec.seed * 0.1) * 0.68 +
      halfBiasX +
      (rand() - 0.5) * 0.34;
    const targetY =
      Math.cos(progress * Math.PI * 7 + spec.seed * 0.2) * 0.72 +
      (rand() - 0.5) * 0.42;
    px = px * 0.72 + Math.max(-0.96, Math.min(0.96, targetX)) * 0.28;
    py = py * 0.72 + Math.max(-0.96, Math.min(0.96, targetY)) * 0.28;

    const rotX = px * Math.cos(angleRad) - py * Math.sin(angleRad);
    const rotY = px * Math.sin(angleRad) + py * Math.cos(angleRad);

    const lat = centerLat + rotX * halfLenLat;
    const lon = centerLon + rotY * halfWidLon;

    samples.push({
      timestampSec: tSec,
      hr,
      speedKmh,
      lat,
      lon,
    });

    if (i % 4 === 0 || isSprint) {
      rawGpsTrack.push({ lat, lon, speedKmh, half });
    }
  }

  return { samples, gpsTrack: downsampleSampleTrack(rawGpsTrack, 480) };
}

/**
 * Generates 8 realistic Tuesday 5-a-side & Thursday 8-a-side matches over 4 weeks
 * (7 outdoor with GPS tracks + 1 indoor with no GPS).
 */
export function generateSampleMatches(
  referenceDate: Date = new Date()
): MatchRecord[] {
  const latestTue = getMostRecentWeekdayUtc(referenceDate, 2, 19);
  const latestThu = getMostRecentWeekdayUtc(referenceDate, 4, 20);

  return SAMPLE_SPECS.map((spec) => {
    const anchor = spec.weekday === 'tue' ? latestTue : latestThu;
    const matchDate = new Date(anchor.getTime());
    matchDate.setUTCDate(matchDate.getUTCDate() - spec.weekOffset * 7);

    const { samples, gpsTrack } = buildRealisticTelemetry(spec);

    return computeMatchMetrics({
      title: spec.title,
      startTime: matchDate,
      durationSec: spec.durationMin * 60,
      source: 'sample',
      format: spec.format,
      samples,
      gpsTrack,
      hasGpsOverride: spec.hasGps,
      peakHrOverride: spec.peakHr,
      totalDistanceOverrideM: spec.hasGps ? undefined : 0,
      checkIn: {
        ...spec.checkIn,
        updatedAt: matchDate.toISOString(),
      },
      importedAt: referenceDate.toISOString(),
    });
  }).sort(
    (a, b) =>
      new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );
}
