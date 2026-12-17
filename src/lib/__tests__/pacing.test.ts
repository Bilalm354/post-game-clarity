import { describe, expect, it } from 'vitest';
import { computeMatchPacing } from '../pacing';
import type { TelemetrySample } from '../types';

function makeBinSamples(
  bins: Array<{
    durationSec?: number;
    speedKmh: number;
    hr?: number | null;
    sprintAtStart?: boolean;
  }>,
  stepSec = 2
): TelemetrySample[] {
  const samples: TelemetrySample[] = [];
  let t = 0;

  for (const b of bins) {
    const dur = b.durationSec ?? 300;
    const steps = Math.floor(dur / stepSec);
    for (let s = 0; s < steps; s += 1) {
      const isSprint = b.sprintAtStart && s >= 2 && s <= 4;
      samples.push({
        timestampSec: t,
        speedKmh: isSprint ? 20.5 : b.speedKmh,
        hr: b.hr ?? null,
      });
      t += stepSec;
    }
  }

  // Push final endpoint at exact total span
  const last = bins[bins.length - 1];
  samples.push({
    timestampSec: t,
    speedKmh: last.speedKmh,
    hr: last.hr ?? null,
  });

  return samples;
}

describe('computeMatchPacing', () => {
  it('computes 5-min bins, 1st/2nd half splits, peak 5-min spell, and preserves distanceScale', () => {
    // 40-min match (8 x 5-min bins)
    // Bin 2 (mins 10-15) is clearly the peak 5-min spell with high-intensity running & sprint burst
    const samples = makeBinSamples([
      { speedKmh: 6.0, hr: 145 },
      { speedKmh: 6.6, hr: 150 },
      { speedKmh: 16.2, hr: 168, sprintAtStart: true }, // >15 km/h peak block
      { speedKmh: 6.0, hr: 154 },
      { speedKmh: 6.0, hr: 155 },
      { speedKmh: 6.0, hr: 156 },
      { speedKmh: 6.0, hr: 157 },
      { speedKmh: 6.0, hr: 158 },
    ]);

    const scale = 1.08;
    const pacing = computeMatchPacing(samples, scale);
    expect(pacing).toBeDefined();
    expect(pacing!.binMinutes).toBe(5);
    expect(pacing!.bins).toHaveLength(8);

    // Peak 5-min spell detected at 10-15 min
    expect(pacing!.peak5Min).not.toBeNull();
    expect(pacing!.peak5Min!.minuteStart).toBe(10);
    expect(pacing!.peak5Min!.minuteEnd).toBe(15);
    expect(pacing!.peak5Min!.sprintBursts).toBe(1);
    expect(pacing!.peak5Min!.highIntensityM).toBeGreaterThan(1000);

    // Distance conservation across scaled bins (~1.08x raw distance)
    const rawNoScale = computeMatchPacing(samples, 1)!;
    const totalRaw = rawNoScale.bins.reduce((a, b) => a + b.distanceM, 0);
    const totalScaled = pacing!.bins.reduce((a, b) => a + b.distanceM, 0);
    expect(totalScaled).toBeCloseTo(totalRaw * scale, -1);
    expect(pacing!.firstHalf.distanceM + pacing!.secondHalf.distanceM).toBeCloseTo(
      totalScaled,
      -1
    );
  });

  it('detects heavy late-game fade, pinpoints fadeStartMin, marks fade bins, and computes HR drift & efficiency drop', () => {
    // 60-min match (12 x 5-min bins):
    // 1st half (0-30 min): ~7.5 km/h (125 m/min), 152 bpm
    // 2nd half: bin 6 (30-35) 115 m/min, then min 35 onward drops to ~4.8 km/h (80 m/min, >15% drop) with HR drifting to 164 bpm
    const samples = makeBinSamples([
      { speedKmh: 7.5, hr: 150, sprintAtStart: true },
      { speedKmh: 7.5, hr: 152 },
      { speedKmh: 7.5, hr: 153 },
      { speedKmh: 7.5, hr: 152 },
      { speedKmh: 7.5, hr: 154 },
      { speedKmh: 7.5, hr: 153 },
      { speedKmh: 6.9, hr: 158 }, // min 30-35 (115 m/min, not yet <= 106.25 fade threshold)
      { speedKmh: 4.8, hr: 162 }, // min 35-40 (80 m/min -> fade starts min 35)
      { speedKmh: 4.7, hr: 164 },
      { speedKmh: 4.6, hr: 165 },
      { speedKmh: 4.5, hr: 166 },
      { speedKmh: 4.5, hr: 167 },
    ]);

    const pacing = computeMatchPacing(samples)!;
    expect(pacing.fadeSeverity).toBe('heavy_fade');
    expect(pacing.fadeStartMin).toBe(35);
    expect(pacing.workRateChangePct).toBeLessThan(-20);
    expect(pacing.hrDriftBpm).toBeGreaterThan(5);
    expect(pacing.efficiencyChangePct).toBeLessThan(-20);

    expect(pacing.bins[6].isFadeBin).toBeUndefined();
    expect(pacing.bins[7].isFadeBin).toBe(true);
    expect(pacing.bins[11].isFadeBin).toBe(true);
    expect(pacing.verdict.toLowerCase()).toContain('fade');
    expect(pacing.verdict).toContain('min 35');
  });

  it('does not trigger false fade on a brief mid-game breather followed by a strong finish', () => {
    // 40-min match (8 x 5-min bins):
    // 1st half: 6.0 km/h (100 m/min)
    // Bin 4 (20-25 min): brief dip to 4.5 km/h (75 m/min), then bins 5-7 surge to 7.8 km/h (130 m/min)
    const samples = makeBinSamples([
      { speedKmh: 6.0, hr: 150 },
      { speedKmh: 6.0, hr: 152 },
      { speedKmh: 6.0, hr: 153 },
      { speedKmh: 6.0, hr: 154 },
      { speedKmh: 4.5, hr: 148 }, // brief breather
      { speedKmh: 7.5, hr: 160 },
      { speedKmh: 7.8, hr: 165 },
      { speedKmh: 8.1, hr: 168 },
    ]);

    const pacing = computeMatchPacing(samples)!;
    expect(pacing.fadeStartMin).toBeNull();
    expect(pacing.fadeSeverity).toBe('strong_finish');
    expect(pacing.workRateChangePct).toBeGreaterThanOrEqual(5);
    expect(pacing.bins.some((b) => b.isFadeBin)).toBe(false);
  });

  it('classifies consistent halves as steady with no fadeStartMin', () => {
    const samples = makeBinSamples([
      { speedKmh: 6.6, hr: 154 },
      { speedKmh: 6.8, hr: 156 },
      { speedKmh: 6.7, hr: 157 },
      { speedKmh: 6.5, hr: 155 },
      { speedKmh: 6.6, hr: 156 },
      { speedKmh: 6.5, hr: 157 },
      { speedKmh: 6.6, hr: 158 },
      { speedKmh: 6.7, hr: 158 },
    ]);

    const pacing = computeMatchPacing(samples)!;
    expect(pacing.fadeSeverity).toBe('steady');
    expect(pacing.fadeStartMin).toBeNull();
    expect(Math.abs(pacing.workRateChangePct ?? 99)).toBeLessThan(5);
  });

  it('handles indoor no-GPS HR-only sessions with 5-min HR bins and HR drift verdict', () => {
    const samples: TelemetrySample[] = [];
    for (let t = 0; t <= 3000; t += 10) {
      // 50 minutes (301 samples): 1st half ~154 bpm, 2nd half ~166 bpm
      const hr = t < 1500 ? 154 : 166;
      samples.push({ timestampSec: t, hr, speedKmh: null });
    }

    const pacing = computeMatchPacing(samples)!;
    expect(pacing).toBeDefined();
    expect(pacing.bins).toHaveLength(10);
    expect(pacing.peak5Min).toBeNull();
    expect(pacing.workRateChangePct).toBeNull();
    expect(pacing.fadeSeverity).toBe('insufficient');
    expect(pacing.hrDriftBpm).toBe(12);
    expect(pacing.verdict).toContain('+12 bpm');
  });

  it('returns undefined for sessions shorter than 10 minutes or fewer than 20 samples', () => {
    const shortSamples = makeBinSamples([{ durationSec: 480, speedKmh: 7.0, hr: 155 }]);
    expect(computeMatchPacing(shortSamples)).toBeUndefined();

    const sparseSamples: TelemetrySample[] = Array.from({ length: 15 }, (_, idx) => ({
      timestampSec: idx * 60,
      speedKmh: 7.0,
      hr: 155,
    }));
    expect(computeMatchPacing(sparseSamples)).toBeUndefined();
  });

  it('excludes GPS spikes (>38 km/h) and >15s pause gaps from bin distances and sprints', () => {
    const samples: TelemetrySample[] = [];
    // 22 minutes of 2s samples, with 1s sprint blips flanking a 60s gap at t=600..660 and a 48 km/h spike at t=100
    for (let t = 0; t <= 1320; t += 2) {
      if (t >= 600 && t <= 662) continue;
      if (t === 100) {
        samples.push({ timestampSec: t, speedKmh: 48.0, hr: 155 }); // GPS spike
      } else {
        samples.push({ timestampSec: t, speedKmh: 7.2, hr: 155 });
      }
    }

    // 1s samples flanking the 60s gap (1s high-speed before gap + 1s high-speed after gap)
    samples.push(
      { timestampSec: 599, speedKmh: 7.2, hr: 155 },
      { timestampSec: 600, speedKmh: 21.0, hr: 162 },
      { timestampSec: 660, speedKmh: 7.2, hr: 155 },
      { timestampSec: 661, speedKmh: 21.0, hr: 162 },
      { timestampSec: 662, speedKmh: 7.2, hr: 155 }
    );

    const pacing = computeMatchPacing(samples)!;
    expect(pacing).toBeDefined();
    // Bin 0 (0-5 min) should have 0 sprint bursts and realistic distance (~600m minus 2s spike interval)
    expect(pacing.bins[0].sprintBursts).toBe(0);
    expect(pacing.bins[0].distanceM).toBeGreaterThan(550);
    expect(pacing.bins[0].distanceM).toBeLessThan(620);
    // Gap at t=600..660 must break sprint continuity -> 0 sprint bursts across match
    expect(pacing.firstHalf.sprintBursts).toBe(0);
    expect(pacing.secondHalf.sprintBursts).toBe(0);
  });
});
