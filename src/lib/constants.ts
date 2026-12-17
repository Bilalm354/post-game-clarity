import type {
  MatchFormat,
  MatchResult,
  PitchSurface,
  PlayerPosition,
} from './types';

export const DEFAULT_MAX_HR = 190;
export const RESTING_HR = 55;

export const HIGH_INTENSITY_SPEED_KMH = 15; // strictly > 15 km/h
export const SPRINT_SPEED_KMH = 18; // strictly > 18 km/h
export const SPRINT_MIN_DURATION_SEC = 2; // sustained >= 2s
export const GPS_SPIKE_SPEED_KMH = 38; // strictly > 38 km/h filtered as GPS spikes
export const MAX_GAP_SEC = 15; // pause/gap threshold breaking sprint continuity

export const PACING_BIN_SEC = 300; // 5-minute pacing blocks
export const PACING_MIN_SPAN_SEC = 600; // require >= 10 min of recorded telemetry
export const FADE_MIN_DURATION_SEC = 1200; // require >= 20 min for half/fade verdict
export const FADE_WORK_RATE_DROP_PCT = 15; // >= 15% drop vs 1st half baseline

export const ACWR_THRESHOLDS = {
  lowMax: 0.8,
  sweetSpotMax: 1.3,
  spikeMax: 1.5,
} as const;

export const MATCH_FORMATS: readonly MatchFormat[] = [
  '5-a-side',
  '8-a-side',
  '11-a-side',
] as const;

export const MATCH_RESULTS: readonly MatchResult[] = ['W', 'D', 'L'] as const;

export const PLAYER_POSITIONS: readonly PlayerPosition[] = [
  'DEF',
  'MID',
  'WING',
  'FWD',
  'Mixed',
] as const;

export const PITCH_SURFACES: readonly PitchSurface[] = [
  '3G',
  'Grass',
  'Indoor',
] as const;

export const HR_ZONE_META = [
  { key: 'z1', label: 'Z1 Recovery', range: '<60% HRmax', color: '#64748b' },
  { key: 'z2', label: 'Z2 Aerobic', range: '60–70% HRmax', color: '#38bdf8' },
  { key: 'z3', label: 'Z3 Tempo', range: '70–80% HRmax', color: '#10b981' },
  { key: 'z4', label: 'Z4 Threshold', range: '80–90% HRmax', color: '#f59e0b' },
  { key: 'z5', label: 'Z5 Anaerobic', range: '≥90% HRmax', color: '#ef4444' },
] as const;

export const SPEED_ZONE_META = [
  { key: 'walk', label: 'Walk', range: '<7 km/h', color: '#64748b' },
  { key: 'jog', label: 'Jog', range: '7–12 km/h', color: '#2563eb' },
  { key: 'run', label: 'Run', range: '12–15 km/h', color: '#10b981' },
  {
    key: 'highIntensity',
    label: 'High-Intensity',
    range: '>15–18 km/h',
    color: '#38bdf8',
  },
  { key: 'sprint', label: 'Sprint', range: '>18–38 km/h', color: '#f59e0b' },
] as const;

export const FORMAT_COLORS: Record<MatchFormat, string> = {
  '5-a-side': '#38bdf8',
  '8-a-side': '#3b82f6',
  '11-a-side': '#10b981',
};
