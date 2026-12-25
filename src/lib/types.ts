export type MatchFormat = '5-a-side' | '8-a-side' | '11-a-side';

export type FormatFilter = 'all' | MatchFormat;

export type MatchSource = 'fit' | 'csv' | 'sample' | 'garmin';

export interface GpsPoint {
  lat: number;
  lon: number;
  speedKmh: number;
  half?: 1 | 2;
}

export interface PacingBin {
  minuteStart: number;
  minuteEnd: number;
  half: 1 | 2;
  durationSec: number;
  distanceM: number;
  workRateMPerMin: number;
  highIntensityM: number;
  sprintBursts: number;
  avgHr: number | null;
  isFadeBin?: boolean;
}

export interface HalfSplitMetrics {
  durationSec: number;
  distanceM: number;
  workRateMPerMin: number;
  highIntensityM: number;
  sprintBursts: number;
  avgHr: number | null;
}

export interface PeakSpellSummary {
  minuteStart: number;
  minuteEnd: number;
  workRateMPerMin: number;
  distanceM: number;
  highIntensityM: number;
  sprintBursts: number;
  avgHr: number | null;
}

export type FadeSeverity =
  | 'strong_finish'
  | 'steady'
  | 'moderate_fade'
  | 'heavy_fade'
  | 'insufficient';

export interface MatchPacingProfile {
  binMinutes: number;
  bins: PacingBin[];
  firstHalf: HalfSplitMetrics;
  secondHalf: HalfSplitMetrics;
  workRateChangePct: number | null;
  hrDriftBpm: number | null;
  efficiencyChangePct: number | null;
  peak5Min: PeakSpellSummary | null;
  fadeStartMin: number | null;
  fadeSeverity: FadeSeverity;
  verdict: string;
}

export interface HrZoneSeconds {
  z1: number;
  z2: number;
  z3: number;
  z4: number;
  z5: number;
}

export interface HrZones {
  z1: number;
  z2: number;
  z3: number;
  z4: number;
  z5: number;
  seconds?: HrZoneSeconds;
}

export interface SpeedZoneDistances {
  walk: number;
  jog: number;
  run: number;
  highIntensity: number;
  sprint: number;
}

export interface SpeedZones {
  walk: number;
  jog: number;
  run: number;
  highIntensity: number;
  sprint: number;
  distanceM?: SpeedZoneDistances;
}

export type MatchResult = 'W' | 'D' | 'L';

export type PlayerPosition = 'DEF' | 'MID' | 'WING' | 'FWD' | 'Mixed';

export type PitchSurface = '3G' | 'Grass' | 'Indoor';

export interface MatchCheckIn {
  rpe: number | null; // 1-10
  legFreshness: number | null; // 1-5
  notes: string;
  result?: MatchResult | null;
  score?: string;
  goals?: number | null;
  assists?: number | null;
  position?: PlayerPosition | null;
  surface?: PitchSurface | null;
  updatedAt?: string;
}

export interface PitchFootprint {
  lengthM: number;
  widthM: number;
  areaM2: number;
}

export interface MatchRecord {
  id: string;
  title: string;
  startTime: string; // ISO 8601 UTC timestamp
  durationSec: number;
  format: MatchFormat;
  formatLocked?: boolean;
  source: MatchSource;
  sourceFileName?: string;
  garminActivityId?: string;
  hasGps: boolean;
  pitchFootprint?: PitchFootprint;
  distanceM: number;
  steadyDistanceM: number;
  highIntensityDistanceM: number;
  sprintDistanceM: number;
  sprintBursts: number;
  gpsSpikesFiltered: number;
  workRateMPerMin: number;
  maxSpeedKmh: number;
  avgSpeedKmh: number;
  hasHr: boolean;
  avgHr: number | null;
  peakHr: number | null;
  effectiveMaxHr: number;
  trimp: number;
  trimpEstimated: boolean;
  hrZones: HrZones;
  speedZones: SpeedZones;
  gpsTrack: GpsPoint[];
  pacing?: MatchPacingProfile;
  checkIn: MatchCheckIn;
  importedAt: string;
}

export interface TelemetrySample {
  timestampSec: number;
  speedKmh?: number | null;
  hr?: number | null;
  lat?: number | null;
  lon?: number | null;
  distanceM?: number | null;
}

export type AcwrStatus =
  | 'low'
  | 'sweet_spot'
  | 'spike'
  | 'high_risk'
  | 'insufficient';

export interface AcwrResult {
  ratio: number | null;
  status: AcwrStatus;
  label: string;
  lowBaseline?: boolean;
  acuteLoad: number;
  chronicLoad: number;
  total28dLoad: number;
  acuteMatchCount: number;
  chronicMatchCount: number;
  anchoredToLatest: boolean;
  windowEndIso: string;
}

export interface OverviewKpis {
  distance7dKm: number;
  distance28dKm: number;
  highIntensityShare28dPct: number;
  minutes7d: number;
  minutes28d: number;
  matchCount7d: number;
  matchCount28d: number;
  avgWorkRateMPerMin: number;
  avgHr: number | null;
  peakHr: number | null;
  effectiveMaxHr: number;
  acwr: AcwrResult;
}

export interface WeeklyVolumePoint {
  weekKey: string;
  weekLabel: string;
  steadyKm: number;
  highIntensityKm: number;
  totalKm: number;
  matchCount: number;
}

export interface BackupPayload {
  app: 'PostGameClarity';
  version: 1;
  exportedAt: string;
  matches: MatchRecord[];
}

export interface GarminSyncStatus {
  connected: boolean;
  hasEnvKey: boolean;
}

export interface GarminSyncResponse {
  matches: MatchRecord[];
  hasMore: boolean;
  nextOffset: number;
  scannedCount: number;
  downloadedCount: number;
  skippedCount: number;
}

