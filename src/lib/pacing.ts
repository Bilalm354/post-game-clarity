import {
  FADE_MIN_DURATION_SEC,
  FADE_WORK_RATE_DROP_PCT,
  GPS_SPIKE_SPEED_KMH,
  HIGH_INTENSITY_SPEED_KMH,
  MAX_GAP_SEC,
  PACING_BIN_SEC,
  PACING_MIN_SPAN_SEC,
  SPRINT_MIN_DURATION_SEC,
  SPRINT_SPEED_KMH,
} from './constants';
import type {
  FadeSeverity,
  HalfSplitMetrics,
  MatchPacingProfile,
  PacingBin,
  PeakSpellSummary,
  TelemetrySample,
} from './types';

interface BucketAccumulator {
  speedTimeSec: number;
  distanceM: number;
  highIntensityM: number;
  sprintBursts: number;
  hrWeightedSum: number;
  hrTimeSec: number;
}

function createAccumulator(): BucketAccumulator {
  return {
    speedTimeSec: 0,
    distanceM: 0,
    highIntensityM: 0,
    sprintBursts: 0,
    hrWeightedSum: 0,
    hrTimeSec: 0,
  };
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function isValidHr(hr: number | null | undefined): hr is number {
  return hr != null && Number.isFinite(hr) && hr > 25 && hr < 245;
}

function isValidSpeed(speed: number | null | undefined): speed is number {
  return (
    speed != null &&
    Number.isFinite(speed) &&
    speed >= 0 &&
    speed <= GPS_SPIKE_SPEED_KMH
  );
}

function finalizeHalf(
  acc: BucketAccumulator,
  minSpeedSec: number
): HalfSplitMetrics {
  const durationSec = Math.round(
    acc.speedTimeSec > 0 ? acc.speedTimeSec : acc.hrTimeSec
  );
  const workRateMPerMin =
    acc.speedTimeSec >= minSpeedSec
      ? round1(acc.distanceM / (acc.speedTimeSec / 60))
      : 0;
  const avgHr =
    acc.hrTimeSec > 0 ? Math.round(acc.hrWeightedSum / acc.hrTimeSec) : null;

  return {
    durationSec,
    distanceM: Math.round(acc.distanceM),
    workRateMPerMin,
    highIntensityM: Math.round(acc.highIntensityM),
    sprintBursts: acc.sprintBursts,
    avgHr,
  };
}

export function computeMatchPacing(
  samples: TelemetrySample[],
  distanceScale: number = 1
): MatchPacingProfile | undefined {
  if (samples.length < 20) {
    return undefined;
  }

  const safeScale =
    Number.isFinite(distanceScale) && distanceScale > 0 ? distanceScale : 1;

  const sorted = [...samples].sort((a, b) => a.timestampSec - b.timestampSec);
  const minTs = sorted[0]?.timestampSec;
  const maxTs = sorted[sorted.length - 1]?.timestampSec;

  if (
    minTs == null ||
    maxTs == null ||
    !Number.isFinite(minTs) ||
    !Number.isFinite(maxTs)
  ) {
    return undefined;
  }

  const spanSec = maxTs - minTs;
  if (!Number.isFinite(spanSec) || spanSec < PACING_MIN_SPAN_SEC) {
    return undefined;
  }

  const halfSplitSec = minTs + spanSec / 2;
  const rawBins = Math.ceil(spanSec / PACING_BIN_SEC);
  const trailingSec = spanSec - (rawBins - 1) * PACING_BIN_SEC;
  const binCount = rawBins > 1 && trailingSec < 60 ? rawBins - 1 : rawBins;

  const binAccs: BucketAccumulator[] = Array.from({ length: binCount }, () =>
    createAccumulator()
  );
  const h1 = createAccumulator();
  const h2 = createAccumulator();

  // Include initial sample HR with 1s weight so first bin/half isn't missed
  const firstHr = sorted[0]?.hr;
  if (isValidHr(firstHr)) {
    binAccs[0].hrWeightedSum += firstHr;
    binAccs[0].hrTimeSec += 1;
    h1.hrWeightedSum += firstHr;
    h1.hrTimeSec += 1;
  }

  let activeSprintSec = 0;
  let sprintStartBinIdx = 0;
  let sprintStartHalf: 1 | 2 = 1;

  const flushSprint = () => {
    if (activeSprintSec >= SPRINT_MIN_DURATION_SEC) {
      binAccs[sprintStartBinIdx].sprintBursts += 1;
      if (sprintStartHalf === 1) {
        h1.sprintBursts += 1;
      } else {
        h2.sprintBursts += 1;
      }
    }
    activeSprintSec = 0;
  };

  for (let i = 1; i < sorted.length; i += 1) {
    const prev = sorted[i - 1];
    const curr = sorted[i];
    const dt = curr.timestampSec - prev.timestampSec;

    if (!Number.isFinite(dt) || dt <= 0) {
      continue;
    }

    if (dt > MAX_GAP_SEC) {
      flushSprint();
      continue;
    }

    const binIdx = Math.min(
      binCount - 1,
      Math.max(0, Math.floor((curr.timestampSec - minTs) / PACING_BIN_SEC))
    );
    const half: 1 | 2 = curr.timestampSec < halfSplitSec ? 1 : 2;
    const binAcc = binAccs[binIdx];
    const halfAcc = half === 1 ? h1 : h2;

    if (isValidSpeed(curr.speedKmh)) {
      const segDistM = (curr.speedKmh / 3.6) * dt * safeScale;
      binAcc.speedTimeSec += dt;
      binAcc.distanceM += segDistM;
      halfAcc.speedTimeSec += dt;
      halfAcc.distanceM += segDistM;

      if (curr.speedKmh > HIGH_INTENSITY_SPEED_KMH) {
        binAcc.highIntensityM += segDistM;
        halfAcc.highIntensityM += segDistM;
      }

      if (curr.speedKmh > SPRINT_SPEED_KMH) {
        if (activeSprintSec === 0) {
          sprintStartBinIdx = binIdx;
          sprintStartHalf = half;
        }
        activeSprintSec += dt;
      } else {
        flushSprint();
      }
    } else {
      flushSprint();
    }

    if (isValidHr(curr.hr)) {
      binAcc.hrWeightedSum += curr.hr * dt;
      binAcc.hrTimeSec += dt;
      halfAcc.hrWeightedSum += curr.hr * dt;
      halfAcc.hrTimeSec += dt;
    }
  }

  flushSprint();

  const totalSpanMin = spanSec / 60;
  const binSpeedTimeSec: number[] = [];

  const bins: PacingBin[] = binAccs.map((acc, idx) => {
    const minuteStart = idx * 5;
    const minuteEnd =
      idx === binCount - 1
        ? Math.max(minuteStart + 1, Math.round(totalSpanMin))
        : (idx + 1) * 5;
    const midMin = (minuteStart + minuteEnd) / 2;
    const half: 1 | 2 = midMin <= totalSpanMin / 2 ? 1 : 2;
    const durationSec = Math.round(
      acc.speedTimeSec > 0 ? acc.speedTimeSec : acc.hrTimeSec
    );
    const workRateMPerMin =
      acc.speedTimeSec >= 30
        ? round1(acc.distanceM / (acc.speedTimeSec / 60))
        : 0;
    const avgHr =
      acc.hrTimeSec > 0 ? Math.round(acc.hrWeightedSum / acc.hrTimeSec) : null;

    binSpeedTimeSec.push(acc.speedTimeSec);

    return {
      minuteStart,
      minuteEnd,
      half,
      durationSec,
      distanceM: Math.round(acc.distanceM),
      workRateMPerMin,
      highIntensityM: Math.round(acc.highIntensityM),
      sprintBursts: acc.sprintBursts,
      avgHr,
    };
  });

  const firstHalf = finalizeHalf(h1, 60);
  const secondHalf = finalizeHalf(h2, 60);

  // Peak 5-minute spell (require >= 3 min of GPS coverage inside bin)
  let peak5Min: PeakSpellSummary | null = null;
  for (let i = 0; i < bins.length; i += 1) {
    if (binSpeedTimeSec[i] < 180 || bins[i].workRateMPerMin <= 0) {
      continue;
    }
    const candidate = bins[i];
    if (
      !peak5Min ||
      candidate.workRateMPerMin > peak5Min.workRateMPerMin ||
      (candidate.workRateMPerMin === peak5Min.workRateMPerMin &&
        (candidate.highIntensityM > peak5Min.highIntensityM ||
          (candidate.highIntensityM === peak5Min.highIntensityM &&
            candidate.sprintBursts > peak5Min.sprintBursts)))
    ) {
      peak5Min = {
        minuteStart: candidate.minuteStart,
        minuteEnd: candidate.minuteEnd,
        workRateMPerMin: candidate.workRateMPerMin,
        distanceM: candidate.distanceM,
        highIntensityM: candidate.highIntensityM,
        sprintBursts: candidate.sprintBursts,
        avgHr: candidate.avgHr,
      };
    }
  }

  const hasHalfSpeed =
    spanSec >= FADE_MIN_DURATION_SEC &&
    h1.speedTimeSec >= 180 &&
    h2.speedTimeSec >= 180 &&
    firstHalf.workRateMPerMin > 20 &&
    secondHalf.workRateMPerMin > 0;

  const workRateChangePct = hasHalfSpeed
    ? round1(
        ((secondHalf.workRateMPerMin - firstHalf.workRateMPerMin) /
          firstHalf.workRateMPerMin) *
          100
      )
    : null;

  const hrDriftBpm =
    firstHalf.avgHr != null && secondHalf.avgHr != null
      ? secondHalf.avgHr - firstHalf.avgHr
      : null;

  let efficiencyChangePct: number | null = null;
  if (
    hasHalfSpeed &&
    firstHalf.avgHr != null &&
    firstHalf.avgHr > 0 &&
    secondHalf.avgHr != null &&
    secondHalf.avgHr > 0
  ) {
    const eff1 = firstHalf.workRateMPerMin / firstHalf.avgHr;
    const eff2 = secondHalf.workRateMPerMin / secondHalf.avgHr;
    if (eff1 > 0) {
      efficiencyChangePct = round1(((eff2 - eff1) / eff1) * 100);
    }
  }

  // Sustained fade detection in second half
  let fadeStartMin: number | null = null;
  if (hasHalfSpeed) {
    const fadeThreshold =
      firstHalf.workRateMPerMin * (1 - FADE_WORK_RATE_DROP_PCT / 100);
    const secondHalfStartThresholdMin = totalSpanMin * 0.45;

    for (let k = 0; k < bins.length; k += 1) {
      if (
        bins[k].minuteStart < secondHalfStartThresholdMin ||
        binSpeedTimeSec[k] < 120 ||
        bins[k].workRateMPerMin > fadeThreshold
      ) {
        continue;
      }

      // Compute aggregate work rate across all GPS bins from k to the end
      let remDistM = 0;
      let remTimeSec = 0;
      for (let j = k; j < bins.length; j += 1) {
        if (binSpeedTimeSec[j] >= 30) {
          remDistM += binAccs[j].distanceM;
          remTimeSec += binSpeedTimeSec[j];
        }
      }
      const remainingWorkRate =
        remTimeSec > 0 ? remDistM / (remTimeSec / 60) : bins[k].workRateMPerMin;

      if (remainingWorkRate <= fadeThreshold) {
        fadeStartMin = bins[k].minuteStart;
        for (let j = k; j < bins.length; j += 1) {
          if (
            binSpeedTimeSec[j] >= 30 &&
            bins[j].workRateMPerMin <= fadeThreshold
          ) {
            bins[j].isFadeBin = true;
          }
        }
        break;
      }
    }
  }

  let fadeSeverity: FadeSeverity = 'insufficient';
  if (hasHalfSpeed && workRateChangePct != null) {
    if (workRateChangePct >= 5) {
      fadeSeverity = 'strong_finish';
    } else if (
      workRateChangePct <= -20 ||
      (fadeStartMin != null && workRateChangePct <= -16)
    ) {
      fadeSeverity = 'heavy_fade';
    } else if (workRateChangePct <= -10 || fadeStartMin != null) {
      fadeSeverity = 'moderate_fade';
    } else {
      fadeSeverity = 'steady';
    }
  }

  const hrDriftNote =
    hrDriftBpm != null && hrDriftBpm >= 4
      ? ` while avg HR drifted +${hrDriftBpm} bpm`
      : hrDriftBpm != null && hrDriftBpm <= -4
      ? ` with avg HR ${Math.abs(hrDriftBpm)} bpm lower`
      : '';

  let verdict: string;
  if (!hasHalfSpeed || workRateChangePct == null) {
    if (firstHalf.avgHr != null && secondHalf.avgHr != null && hrDriftBpm != null) {
      if (hrDriftBpm >= 5) {
        verdict = `Heart rate climbed +${hrDriftBpm} bpm after halftime (${firstHalf.avgHr} → ${secondHalf.avgHr} bpm), showing rising cardiovascular strain.`;
      } else if (hrDriftBpm <= -3) {
        verdict = `Heart rate settled ${Math.abs(hrDriftBpm)} bpm lower in the second half (${firstHalf.avgHr} → ${secondHalf.avgHr} bpm).`;
      } else {
        verdict = `Steady heart rate across both halves (${firstHalf.avgHr} → ${secondHalf.avgHr} bpm) with no GPS speed track.`;
      }
    } else {
      verdict =
        'At least 20 minutes of telemetry across both halves is needed for half-by-half fade analysis.';
    }
  } else if (fadeSeverity === 'strong_finish') {
    verdict = `Finished stronger than you started: +${workRateChangePct}% work rate after halftime (${firstHalf.workRateMPerMin} → ${secondHalf.workRateMPerMin} m/min)${hrDriftNote}.`;
  } else if (fadeSeverity === 'heavy_fade') {
    const startLabel =
      fadeStartMin != null
        ? `from min ${fadeStartMin}`
        : 'after halftime';
    verdict = `Heavy late-game fade ${startLabel}: pace dropped ${Math.abs(
      workRateChangePct
    )}% in the second half (${firstHalf.workRateMPerMin} → ${secondHalf.workRateMPerMin} m/min)${hrDriftNote}.`;
  } else if (fadeSeverity === 'moderate_fade') {
    const changeLabel = `${workRateChangePct > 0 ? `+${workRateChangePct}` : workRateChangePct}%`;
    verdict =
      fadeStartMin != null
        ? `Pace dipped from min ${fadeStartMin} (${changeLabel} in the second half: ${firstHalf.workRateMPerMin} → ${secondHalf.workRateMPerMin} m/min)${hrDriftNote}.`
        : `Modest second-half fade (${changeLabel}: ${firstHalf.workRateMPerMin} → ${secondHalf.workRateMPerMin} m/min)${hrDriftNote}.`;
  } else {
    const changeLabel = `${workRateChangePct >= 0 ? `+${workRateChangePct}` : workRateChangePct}%`;
    verdict = `Even pacing across both halves (${firstHalf.workRateMPerMin} → ${secondHalf.workRateMPerMin} m/min, ${changeLabel})${hrDriftNote}.`;
  }

  return {
    binMinutes: 5,
    bins,
    firstHalf,
    secondHalf,
    workRateChangePct,
    hrDriftBpm,
    efficiencyChangePct,
    peak5Min,
    fadeStartMin,
    fadeSeverity,
    verdict,
  };
}
