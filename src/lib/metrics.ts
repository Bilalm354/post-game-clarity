import {
  DEFAULT_MAX_HR,
  GPS_SPIKE_SPEED_KMH,
  HIGH_INTENSITY_SPEED_KMH,
  MAX_GAP_SEC,
  RESTING_HR,
  SPRINT_MIN_DURATION_SEC,
  SPRINT_SPEED_KMH,
} from './constants';
import { generateMatchId } from './dedup';
import { computeMatchPacing } from './pacing';
import type {
  GpsPoint,
  HrZones,
  MatchCheckIn,
  MatchFormat,
  MatchRecord,
  MatchSource,
  PitchFootprint,
  SpeedZones,
  TelemetrySample,
} from './types';

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

/**
 * Normalizes an array of non-negative weights into integer percentages that sum to 100
 * using largest-remainder rounding. Returns all zeros if total weight <= 0.
 */
function normalizeToPercentages(weights: readonly number[]): number[] {
  const total = weights.reduce((acc, w) => acc + (w > 0 ? w : 0), 0);
  if (total <= 0) {
    return weights.map(() => 0);
  }

  const raw = weights.map((w) => ((w > 0 ? w : 0) / total) * 100);
  const floored = raw.map((v) => Math.floor(v));
  let remainder = 100 - floored.reduce((acc, v) => acc + v, 0);

  const order = raw
    .map((v, idx) => ({ idx, frac: v - floored[idx] }))
    .sort((a, b) => b.frac - a.frac);

  for (let i = 0; i < order.length && remainder > 0; i += 1) {
    floored[order[i].idx] += 1;
    remainder -= 1;
  }

  return floored;
}

export function getEffectiveMaxHr(observedPeakHr?: number | null): number {
  if (
    observedPeakHr != null &&
    Number.isFinite(observedPeakHr) &&
    observedPeakHr > 0
  ) {
    return Math.max(DEFAULT_MAX_HR, Math.round(observedPeakHr));
  }
  return DEFAULT_MAX_HR;
}

export function calculateBanisterTrimp(
  durationSec: number,
  avgHr: number | null | undefined,
  effectiveMaxHr: number = DEFAULT_MAX_HR,
  fallbackWorkRateMPerMin?: number | null
): { trimp: number; estimated: boolean } {
  if (!Number.isFinite(durationSec) || durationSec <= 0) {
    return {
      trimp: 0,
      estimated: !(avgHr != null && Number.isFinite(avgHr) && avgHr > 0),
    };
  }

  const durationMin = durationSec / 60;

  if (avgHr != null && Number.isFinite(avgHr) && avgHr > 0) {
    const denom = Math.max(1, effectiveMaxHr - RESTING_HR);
    const hrRatio = clamp((avgHr - RESTING_HR) / denom, 0, 1);
    const trimp = durationMin * hrRatio * 0.64 * Math.exp(1.92 * hrRatio);
    return {
      trimp: round1(trimp),
      estimated: false,
    };
  }

  const fallbackRatio =
    fallbackWorkRateMPerMin != null &&
    Number.isFinite(fallbackWorkRateMPerMin) &&
    fallbackWorkRateMPerMin > 0
      ? clamp(0.55 + (fallbackWorkRateMPerMin - 70) * 0.003, 0.5, 0.85)
      : 0.7;

  const estimatedTrimp =
    durationMin * fallbackRatio * 0.64 * Math.exp(1.92 * fallbackRatio);

  return {
    trimp: round1(estimatedTrimp),
    estimated: true,
  };
}

export interface SpeedMetricsResult {
  sprintBursts: number;
  gpsSpikesFiltered: number;
  maxSpeedKmh: number;
  steadyDistanceM: number;
  highIntensityDistanceM: number;
  sprintDistanceM: number;
  totalSpeedDistanceM: number;
  speedZones: SpeedZones;
}

export function detectSprintBurstsAndSpeedMetrics(
  samples: TelemetrySample[]
): SpeedMetricsResult {
  if (samples.length === 0) {
    return {
      sprintBursts: 0,
      gpsSpikesFiltered: 0,
      maxSpeedKmh: 0,
      steadyDistanceM: 0,
      highIntensityDistanceM: 0,
      sprintDistanceM: 0,
      totalSpeedDistanceM: 0,
      speedZones: {
        walk: 0,
        jog: 0,
        run: 0,
        highIntensity: 0,
        sprint: 0,
        distanceM: { walk: 0, jog: 0, run: 0, highIntensity: 0, sprint: 0 },
      },
    };
  }

  const sorted = [...samples].sort((a, b) => a.timestampSec - b.timestampSec);

  let sprintBursts = 0;
  let gpsSpikesFiltered = 0;
  let maxSpeedKmh = 0;
  let activeSprintSec = 0;

  let walkM = 0;
  let jogM = 0;
  let runM = 0;
  let highIntensityM = 0;
  let sprintM = 0;

  const firstSpeed = sorted[0]?.speedKmh;
  if (firstSpeed != null && Number.isFinite(firstSpeed) && firstSpeed >= 0) {
    if (firstSpeed > GPS_SPIKE_SPEED_KMH) {
      gpsSpikesFiltered += 1;
    } else if (firstSpeed > maxSpeedKmh) {
      maxSpeedKmh = firstSpeed;
    }
  }

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dt = curr.timestampSec - prev.timestampSec;

    if (!Number.isFinite(dt) || dt <= 0) {
      continue;
    }

    if (dt > MAX_GAP_SEC) {
      if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
        sprintBursts += 1;
      }
      activeSprintSec = 0;
      const currSpeed = curr.speedKmh;
      if (
        currSpeed != null &&
        Number.isFinite(currSpeed) &&
        currSpeed > GPS_SPIKE_SPEED_KMH
      ) {
        gpsSpikesFiltered += 1;
      } else if (
        currSpeed != null &&
        Number.isFinite(currSpeed) &&
        currSpeed > maxSpeedKmh
      ) {
        maxSpeedKmh = currSpeed;
      }
      continue;
    }

    const rawSpeed = curr.speedKmh;
    if (rawSpeed == null || !Number.isFinite(rawSpeed) || rawSpeed < 0) {
      if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
        sprintBursts += 1;
      }
      activeSprintSec = 0;
      continue;
    }

    if (rawSpeed > GPS_SPIKE_SPEED_KMH) {
      gpsSpikesFiltered += 1;
      if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
        sprintBursts += 1;
      }
      activeSprintSec = 0;
      continue;
    }

    if (rawSpeed > maxSpeedKmh) {
      maxSpeedKmh = rawSpeed;
    }

    const segDistM = (rawSpeed / 3.6) * dt;

    if (rawSpeed < 7) {
      walkM += segDistM;
    } else if (rawSpeed < 12) {
      jogM += segDistM;
    } else if (rawSpeed <= HIGH_INTENSITY_SPEED_KMH) {
      runM += segDistM;
    } else if (rawSpeed <= SPRINT_SPEED_KMH) {
      highIntensityM += segDistM;
    } else {
      sprintM += segDistM;
    }

    if (rawSpeed > SPRINT_SPEED_KMH) {
      activeSprintSec += dt;
    } else {
      if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
        sprintBursts += 1;
      }
      activeSprintSec = 0;
    }
  }

  if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
    sprintBursts += 1;
  }

  const steadyDistanceM = round1(walkM + jogM + runM);
  const highIntensityDistanceM = round1(highIntensityM + sprintM);
  const sprintDistanceM = round1(sprintM);
  const totalSpeedDistanceM = round1(steadyDistanceM + highIntensityDistanceM);

  const [walkPct, jogPct, runPct, hiPct, sprintPct] = normalizeToPercentages([
    walkM,
    jogM,
    runM,
    highIntensityM,
    sprintM,
  ]);

  return {
    sprintBursts,
    gpsSpikesFiltered,
    maxSpeedKmh: round1(maxSpeedKmh),
    steadyDistanceM,
    highIntensityDistanceM,
    sprintDistanceM,
    totalSpeedDistanceM,
    speedZones: {
      walk: walkPct,
      jog: jogPct,
      run: runPct,
      highIntensity: hiPct,
      sprint: sprintPct,
      distanceM: {
        walk: Math.round(walkM),
        jog: Math.round(jogM),
        run: Math.round(runM),
        highIntensity: Math.round(highIntensityM),
        sprint: Math.round(sprintM),
      },
    },
  };
}

export function computeHrZonesFromSamples(
  samples: TelemetrySample[],
  effectiveMaxHr: number
): {
  hasHr: boolean;
  avgHr: number | null;
  peakHr: number | null;
  hrZones: HrZones;
} {
  const hrValues: number[] = [];
  for (const s of samples) {
    if (s.hr != null && Number.isFinite(s.hr) && s.hr > 25 && s.hr < 245) {
      hrValues.push(s.hr);
    }
  }

  if (hrValues.length === 0) {
    return {
      hasHr: false,
      avgHr: null,
      peakHr: null,
      hrZones: {
        z1: 0,
        z2: 0,
        z3: 0,
        z4: 0,
        z5: 0,
        seconds: { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 },
      },
    };
  }

  const sorted = [...samples].sort((a, b) => a.timestampSec - b.timestampSec);
  const zoneSec = [0, 0, 0, 0, 0];
  let weightedHrSum = 0;
  let totalHrTimeSec = 0;
  let peakHr = 0;

  for (const hr of hrValues) {
    if (hr > peakHr) peakHr = hr;
  }

  for (let i = 0; i < sorted.length; i += 1) {
    const curr = sorted[i];
    const hr = curr.hr;
    if (hr == null || !Number.isFinite(hr) || hr <= 25 || hr >= 245) {
      continue;
    }

    let dt = 1;
    if (i > 0) {
      const diff = curr.timestampSec - sorted[i - 1].timestampSec;
      if (Number.isFinite(diff) && diff > 0 && diff <= MAX_GAP_SEC) {
        dt = diff;
      }
    }

    const ratio = hr / Math.max(1, effectiveMaxHr);
    if (ratio < 0.6) {
      zoneSec[0] += dt;
    } else if (ratio < 0.7) {
      zoneSec[1] += dt;
    } else if (ratio < 0.8) {
      zoneSec[2] += dt;
    } else if (ratio < 0.9) {
      zoneSec[3] += dt;
    } else {
      zoneSec[4] += dt;
    }

    weightedHrSum += hr * dt;
    totalHrTimeSec += dt;
  }

  const avgHr =
    totalHrTimeSec > 0
      ? Math.round(weightedHrSum / totalHrTimeSec)
      : Math.round(
          hrValues.reduce((acc, v) => acc + v, 0) / hrValues.length
        );

  const [z1, z2, z3, z4, z5] = normalizeToPercentages(zoneSec);

  return {
    hasHr: true,
    avgHr,
    peakHr: Math.round(peakHr),
    hrZones: {
      z1,
      z2,
      z3,
      z4,
      z5,
      seconds: {
        z1: Math.round(zoneSec[0]),
        z2: Math.round(zoneSec[1]),
        z3: Math.round(zoneSec[2]),
        z4: Math.round(zoneSec[3]),
        z5: Math.round(zoneSec[4]),
      },
    },
  };
}

export function estimateHrZonesFromSummary(
  avgHr: number | null,
  peakHr: number | null,
  effectiveMaxHr: number,
  durationSec: number
): HrZones {
  if (avgHr == null || !Number.isFinite(avgHr) || avgHr <= 0) {
    return { z1: 0, z2: 0, z3: 0, z4: 0, z5: 0 };
  }

  const centers = [0.55, 0.65, 0.75, 0.85, 0.94];
  const avgRatio = avgHr / Math.max(1, effectiveMaxHr);
  const peakRatio =
    peakHr != null && peakHr > 0
      ? peakHr / Math.max(1, effectiveMaxHr)
      : avgRatio + 0.08;
  const sigma = 0.085;

  const weights = centers.map((c, idx) => {
    const base = Math.exp(-Math.pow(c - avgRatio, 2) / (2 * sigma * sigma));
    // Suppress zones clearly above observed peak HR
    if (idx === 4 && peakRatio < 0.89) {
      return base * 0.05;
    }
    if (idx === 3 && peakRatio < 0.79) {
      return base * 0.1;
    }
    return base;
  });

  const [z1, z2, z3, z4, z5] = normalizeToPercentages(weights);
  const safeDur = Math.max(0, Math.round(durationSec));
  return {
    z1,
    z2,
    z3,
    z4,
    z5,
    seconds: {
      z1: Math.round((safeDur * z1) / 100),
      z2: Math.round((safeDur * z2) / 100),
      z3: Math.round((safeDur * z3) / 100),
      z4: Math.round((safeDur * z4) / 100),
      z5: Math.round((safeDur * z5) / 100),
    },
  };
}

export function estimateSpeedZonesFromSummary(
  distanceM: number,
  durationSec: number,
  avgSpeedKmh: number,
  maxSpeedKmh: number
): SpeedZones {
  if (distanceM <= 0 || durationSec <= 0) {
    return { walk: 0, jog: 0, run: 0, highIntensity: 0, sprint: 0 };
  }

  const centers = [5.2, 9.5, 13.5, 16.5, 20.5];
  const sigma = 3.6;
  const effectiveAvg = avgSpeedKmh > 0 ? avgSpeedKmh : (distanceM / durationSec) * 3.6;
  const effectiveMax = maxSpeedKmh > 0 ? maxSpeedKmh : effectiveAvg * 2.1;

  const weights = centers.map((c, idx) => {
    const base = Math.exp(-Math.pow(c - effectiveAvg, 2) / (2 * sigma * sigma));
    if (idx === 4 && effectiveMax <= SPRINT_SPEED_KMH) {
      return 0;
    }
    if (idx === 3 && effectiveMax <= HIGH_INTENSITY_SPEED_KMH) {
      return 0;
    }
    return base;
  });

  const [walk, jog, run, highIntensity, sprint] = normalizeToPercentages(weights);

  return {
    walk,
    jog,
    run,
    highIntensity,
    sprint,
    distanceM: {
      walk: Math.round((distanceM * walk) / 100),
      jog: Math.round((distanceM * jog) / 100),
      run: Math.round((distanceM * run) / 100),
      highIntensity: Math.round((distanceM * highIntensity) / 100),
      sprint: Math.round((distanceM * sprint) / 100),
    },
  };
}

function percentileSorted(sorted: number[], p: number): number {
  if (sorted.length === 0) return 0;
  const idx = Math.min(
    sorted.length - 1,
    Math.max(0, Math.floor((sorted.length - 1) * p))
  );
  return sorted[idx];
}

export function estimatePitchFootprint(
  gpsTrack: GpsPoint[]
): PitchFootprint | null {
  const valid = gpsTrack.filter(
    (pt) =>
      Number.isFinite(pt.lat) &&
      Number.isFinite(pt.lon) &&
      Math.abs(pt.lat) <= 90 &&
      Math.abs(pt.lon) <= 180 &&
      (Math.abs(pt.lat) >= 0.001 || Math.abs(pt.lon) >= 0.001)
  );
  const active = valid.filter((pt) => pt.speedKmh >= 4.5);
  const src = active.length >= 40 ? active : valid;
  if (src.length < 20) return null;

  const lats = src.map((p) => p.lat).sort((a, b) => a - b);
  const lons = src.map((p) => p.lon).sort((a, b) => a - b);
  const lat0 = percentileSorted(lats, 0.5);
  const lon0 = percentileSorted(lons, 0.5);
  const cosLat = Math.cos((lat0 * Math.PI) / 180) || 1;

  const xy: Array<[number, number]> = src.map((p) => [
    (p.lon - lon0) * 111_320 * cosLat,
    (p.lat - lat0) * 111_320,
  ]);

  const radii = xy.map(([x, y]) => Math.hypot(x, y)).sort((a, b) => a - b);
  const rCap = Math.max(45, percentileSorted(radii, 0.8) * 2.2);
  const inField = xy.filter(([x, y]) => Math.hypot(x, y) <= rCap);
  if (inField.length < 20) return null;

  const mx = inField.reduce((s, p) => s + p[0], 0) / inField.length;
  const my = inField.reduce((s, p) => s + p[1], 0) / inField.length;

  let cxx = 0;
  let cxy = 0;
  let cyy = 0;
  for (const [x, y] of inField) {
    const dx = x - mx;
    const dy = y - my;
    cxx += dx * dx;
    cxy += dx * dy;
    cyy += dy * dy;
  }

  const theta = 0.5 * Math.atan2(2 * cxy, cxx - cyy);
  const cosT = Math.cos(theta);
  const sinT = Math.sin(theta);

  const us = inField
    .map(([x, y]) => (x - mx) * cosT + (y - my) * sinT)
    .sort((a, b) => a - b);
  const vs = inField
    .map(([x, y]) => -(x - mx) * sinT + (y - my) * cosT)
    .sort((a, b) => a - b);

  const spanU = percentileSorted(us, 0.96) - percentileSorted(us, 0.04);
  const spanV = percentileSorted(vs, 0.96) - percentileSorted(vs, 0.04);

  const lengthM = Math.round(Math.max(spanU, spanV));
  const widthM = Math.round(Math.min(spanU, spanV));
  const areaM2 = Math.round(lengthM * widthM);

  if (lengthM < 18 || lengthM > 140 || widthM < 12 || widthM > 100) {
    return null;
  }

  return { lengthM, widthM, areaM2 };
}

export function inferMatchFormat(opts: {
  fileName?: string;
  title?: string;
  durationSec: number;
  distanceM: number;
  pitchFootprint?: PitchFootprint | null;
}): MatchFormat {
  const haystack = `${opts.title ?? ''} ${opts.fileName ?? ''}`.toLowerCase();

  if (/(11\s*-?\s*a\s*-?\s*side|11v11|full\s*pitch|full-pitch)/i.test(haystack)) {
    return '11-a-side';
  }
  if (/(8\s*-?\s*a\s*-?\s*side|8v8|7\s*-?\s*a\s*-?\s*side|7v7|9\s*-?\s*a\s*-?\s*side|9v9)/i.test(haystack)) {
    return '8-a-side';
  }
  if (/(5\s*-?\s*a\s*-?\s*side|5v5|futsal|indoor|6\s*-?\s*a\s*-?\s*side|6v6)/i.test(haystack)) {
    return '5-a-side';
  }

  const fp = opts.pitchFootprint;
  if (fp) {
    if ((fp.lengthM >= 80 && fp.widthM >= 45) || fp.areaM2 >= 3800) {
      return '11-a-side';
    }
    if (fp.lengthM >= 46 || fp.areaM2 >= 1350) {
      return '8-a-side';
    }
    return '5-a-side';
  }

  const durationMin = opts.durationSec / 60;
  if (durationMin >= 78 || opts.distanceM >= 7800) {
    return '11-a-side';
  }
  if (durationMin >= 54 || opts.distanceM >= 4600) {
    return '8-a-side';
  }
  return '5-a-side';
}

export interface ComputeMatchMetricsInput {
  title: string;
  startTime: Date | string;
  durationSec: number;
  source: MatchSource;
  sourceFileName?: string;
  format?: MatchFormat;
  samples?: TelemetrySample[];
  gpsTrack?: GpsPoint[];
  hasGpsOverride?: boolean;
  totalDistanceOverrideM?: number | null;
  avgHrOverride?: number | null;
  peakHrOverride?: number | null;
  avgSpeedOverrideKmh?: number | null;
  maxSpeedOverrideKmh?: number | null;
  extraSpikesFiltered?: number;
  garminActivityId?: string;
  checkIn?: MatchCheckIn;
  importedAt?: string;
}

export function computeMatchMetrics(input: ComputeMatchMetricsInput): MatchRecord {
  const startDate =
    input.startTime instanceof Date
      ? input.startTime
      : new Date(input.startTime);
  const validStart = Number.isFinite(startDate.getTime())
    ? startDate
    : new Date(0);

  const durationSec = Math.max(1, Math.round(input.durationSec));
  const samples = input.samples ?? [];

  // 1. Speed & sprint metrics from samples
  const speedMetrics = detectSprintBurstsAndSpeedMetrics(samples);
  const extraSpikes = input.extraSpikesFiltered ?? 0;
  const gpsSpikesFiltered = speedMetrics.gpsSpikesFiltered + extraSpikes;

  // 2. GPS track & pitch footprint determination
  const gpsTrack = input.gpsTrack ?? [];
  const hasGps =
    input.hasGpsOverride !== undefined
      ? input.hasGpsOverride
      : gpsTrack.length >= 10;
  const pitchFootprint = hasGps ? estimatePitchFootprint(gpsTrack) : null;

  // 3. Distance reconciliation
  let distanceM = 0;
  let steadyDistanceM = speedMetrics.steadyDistanceM;
  let highIntensityDistanceM = speedMetrics.highIntensityDistanceM;
  let sprintDistanceM = speedMetrics.sprintDistanceM;
  let speedZones = speedMetrics.speedZones;

  const overrideDist =
    input.totalDistanceOverrideM != null &&
    Number.isFinite(input.totalDistanceOverrideM) &&
    input.totalDistanceOverrideM > 0
      ? input.totalDistanceOverrideM
      : null;

  let distanceScale = 1;

  if (samples.length > 1 && speedMetrics.totalSpeedDistanceM > 0) {
    if (overrideDist != null && gpsSpikesFiltered === 0) {
      const scale = overrideDist / speedMetrics.totalSpeedDistanceM;
      // Use session distance when consistent (within 25%) to align cleanly with Garmin Connect summary
      if (scale >= 0.75 && scale <= 1.25) {
        distanceScale = scale;
        distanceM = Math.round(overrideDist);
        steadyDistanceM = Math.round(speedMetrics.steadyDistanceM * scale);
        highIntensityDistanceM = Math.max(0, distanceM - steadyDistanceM);
        sprintDistanceM = Math.min(
          highIntensityDistanceM,
          Math.round(speedMetrics.sprintDistanceM * scale)
        );
        if (speedZones.distanceM) {
          speedZones = {
            ...speedZones,
            distanceM: {
              walk: Math.round(speedZones.distanceM.walk * scale),
              jog: Math.round(speedZones.distanceM.jog * scale),
              run: Math.round(speedZones.distanceM.run * scale),
              highIntensity: Math.round(
                speedZones.distanceM.highIntensity * scale
              ),
              sprint: Math.round(speedZones.distanceM.sprint * scale),
            },
          };
        }
      } else {
        distanceM = Math.round(speedMetrics.totalSpeedDistanceM);
      }
    } else {
      distanceM = Math.round(speedMetrics.totalSpeedDistanceM);
    }
  } else if (overrideDist != null) {
    distanceM = Math.round(overrideDist);
    const estZones = estimateSpeedZonesFromSummary(
      distanceM,
      durationSec,
      input.avgSpeedOverrideKmh ?? (distanceM / durationSec) * 3.6,
      input.maxSpeedOverrideKmh ?? 0
    );
    speedZones = estZones;
    highIntensityDistanceM = Math.round(
      ((estZones.highIntensity + estZones.sprint) / 100) * distanceM
    );
    sprintDistanceM = Math.round((estZones.sprint / 100) * distanceM);
    steadyDistanceM = Math.max(0, distanceM - highIntensityDistanceM);
  }

  // Indoor matches with no GPS and no footpod distance safely keep distanceM = 0
  const durationMin = durationSec / 60;
  const workRateMPerMin =
    distanceM > 0 && durationMin > 0 ? round1(distanceM / durationMin) : 0;

  const avgSpeedKmh =
    input.avgSpeedOverrideKmh != null &&
    Number.isFinite(input.avgSpeedOverrideKmh) &&
    input.avgSpeedOverrideKmh > 0 &&
    input.avgSpeedOverrideKmh <= GPS_SPIKE_SPEED_KMH
      ? round1(input.avgSpeedOverrideKmh)
      : distanceM > 0
      ? round1((distanceM / durationSec) * 3.6)
      : 0;

  const candidateMaxSpeed =
    speedMetrics.maxSpeedKmh > 0
      ? speedMetrics.maxSpeedKmh
      : input.maxSpeedOverrideKmh != null &&
        Number.isFinite(input.maxSpeedOverrideKmh) &&
        input.maxSpeedOverrideKmh <= GPS_SPIKE_SPEED_KMH
      ? round1(input.maxSpeedOverrideKmh)
      : 0;

  const maxSpeedKmh = Math.min(GPS_SPIKE_SPEED_KMH, candidateMaxSpeed);

  // 4. Heart rate & observed peak HR baseline
  const rawSamplePeakHr = samples.reduce<number | null>((acc, s) => {
    if (s.hr != null && Number.isFinite(s.hr) && s.hr > 25 && s.hr < 245) {
      return acc == null ? s.hr : Math.max(acc, s.hr);
    }
    return acc;
  }, null);

  const overridePeakHr =
    input.peakHrOverride != null &&
    Number.isFinite(input.peakHrOverride) &&
    input.peakHrOverride > 25 &&
    input.peakHrOverride < 245
      ? Math.round(input.peakHrOverride)
      : null;

  const peakHrCandidate =
    rawSamplePeakHr != null && overridePeakHr != null
      ? Math.max(Math.round(rawSamplePeakHr), overridePeakHr)
      : rawSamplePeakHr != null
      ? Math.round(rawSamplePeakHr)
      : overridePeakHr;

  const effectiveMaxHr = getEffectiveMaxHr(peakHrCandidate);

  const hrFromSamples = computeHrZonesFromSamples(samples, effectiveMaxHr);

  let hasHr = hrFromSamples.hasHr;
  let avgHr = hrFromSamples.avgHr;
  let peakHr = hrFromSamples.peakHr ?? peakHrCandidate;
  let hrZones = hrFromSamples.hrZones;

  if (!hasHr) {
    const validAvgOverride =
      input.avgHrOverride != null &&
      Number.isFinite(input.avgHrOverride) &&
      input.avgHrOverride > 25 &&
      input.avgHrOverride < 245
        ? Math.round(input.avgHrOverride)
        : null;

    if (validAvgOverride != null) {
      hasHr = true;
      avgHr = validAvgOverride;
      peakHr = peakHr ?? validAvgOverride;
      hrZones = estimateHrZonesFromSummary(
        avgHr,
        peakHr,
        effectiveMaxHr,
        durationSec
      );
    }
  } else if (
    input.avgHrOverride != null &&
    Number.isFinite(input.avgHrOverride) &&
    input.avgHrOverride > 25 &&
    avgHr == null
  ) {
    avgHr = Math.round(input.avgHrOverride);
  }

  // 5. Banister TRIMP (with safe fallback when HR is missing)
  const { trimp, estimated: trimpEstimated } = calculateBanisterTrimp(
    durationSec,
    avgHr,
    effectiveMaxHr,
    workRateMPerMin
  );

  // 6. Format & deterministic ID
  const format =
    input.format ??
    inferMatchFormat({
      fileName: input.sourceFileName,
      title: input.title,
      durationSec,
      distanceM,
      pitchFootprint,
    });

  const id = generateMatchId(validStart, durationSec);
  const pacing = computeMatchPacing(samples, distanceScale);

  return {
    id,
    title: input.title.trim() || `${format} Match`,
    startTime: validStart.toISOString(),
    durationSec,
    format,
    source: input.source,
    sourceFileName: input.sourceFileName,
    ...(input.garminActivityId
      ? { garminActivityId: input.garminActivityId }
      : {}),
    hasGps,
    ...(pitchFootprint ? { pitchFootprint } : {}),
    distanceM,
    steadyDistanceM,
    highIntensityDistanceM,
    sprintDistanceM,
    sprintBursts: speedMetrics.sprintBursts,
    gpsSpikesFiltered,
    workRateMPerMin,
    maxSpeedKmh,
    avgSpeedKmh,
    hasHr,
    avgHr,
    peakHr,
    effectiveMaxHr,
    trimp,
    trimpEstimated,
    hrZones,
    speedZones,
    gpsTrack,
    ...(pacing ? { pacing } : {}),
    checkIn: input.checkIn ?? {
      rpe: null,
      legFreshness: null,
      notes: '',
    },
    importedAt: input.importedAt ?? new Date().toISOString(),
  };
}
