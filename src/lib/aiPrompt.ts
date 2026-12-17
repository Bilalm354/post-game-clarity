import { calculateACWR } from './acwr';
import { MATCH_FORMATS } from './constants';
import type {
  FadeSeverity,
  MatchFormat,
  MatchRecord,
  MatchResult,
  PitchSurface,
  PlayerPosition,
} from './types';

const DAY_MS = 86_400_000;

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

export interface LeanPacingSummary {
  workRateChangePct: number | null;
  hrDriftBpm: number | null;
  efficiencyChangePct: number | null;
  fadeStartMin: number | null;
  fadeSeverity: FadeSeverity;
  peak5MinWorkRate: number | null;
}

export type LeanMatchSummary = Omit<
  MatchRecord,
  'gpsTrack' | 'importedAt' | 'pacing'
> & {
  pacingSummary?: LeanPacingSummary;
};

export interface FormatAverageSummary {
  format: MatchFormat;
  matches: number;
  avgDurationMin: number;
  avgDistanceKm: number | null;
  avgWorkRateMPerMin: number | null;
  avgHr: number | null;
  avgTrimp: number;
  avgSprintBursts: number | null;
}

export interface FourWeekDeltaSummary {
  recent14dMatches: number;
  prior14dMatches: number;
  distanceDeltaKm: number;
  highIntensityDeltaKm: number;
  trimpDelta: number;
  avgWorkRateDeltaMPerMin: number | null;
}

export interface DiarySummary {
  loggedMatches: number;
  wins: number;
  draws: number;
  losses: number;
  goals: number;
  assists: number;
  positions: Partial<Record<PlayerPosition, number>>;
}

export interface AiCoachPayload {
  generatedAt: string;
  windowStart: string;
  windowEnd: string;
  anchoredToLatest: boolean;
  totalMatchesInWindow: number;
  acwr: {
    ratio: number | null;
    status: string;
    acute7dTrimp: number;
    chronic28dWeeklyAvgTrimp: number;
  };
  fourWeekDeltas: FourWeekDeltaSummary;
  formatAverages: FormatAverageSummary[];
  diarySummary: DiarySummary;
  subjectiveCheckIn: {
    checkInsLogged: number;
    avgRpe: number | null;
    avgLegFreshness: number | null;
    recentNotes: Array<{
      date: string;
      format: MatchFormat;
      result?: MatchResult | null;
      score?: string;
      goals?: number | null;
      assists?: number | null;
      position?: PlayerPosition | null;
      surface?: PitchSurface | null;
      rpe: number | null;
      legFreshness: number | null;
      notes: string;
    }>;
  };
  matches: LeanMatchSummary[];
}

export interface AiCoachResult {
  promptText: string;
  payload: AiCoachPayload;
  matchCount: number;
  windowStart: string;
  windowEnd: string;
}

export function buildAiCoachPrompt(
  allMatches: MatchRecord[],
  referenceDate: Date = new Date()
): AiCoachResult {
  const acwr = calculateACWR(allMatches, referenceDate, {
    anchorToLatestIfStale: true,
  });
  const refMs = new Date(acwr.windowEndIso).getTime();
  const windowStartIso = new Date(refMs - 28 * DAY_MS).toISOString();

  const windowMatches = allMatches
    .filter((m) => {
      const ms = new Date(m.startTime).getTime();
      if (!Number.isFinite(ms)) return false;
      const ageMs = refMs - ms;
      return ageMs >= 0 && ageMs <= 28 * DAY_MS;
    })
    .sort(
      (a, b) =>
        new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
    );

  // Recent 14d vs Prior 14d deltas
  const recent14d = windowMatches.filter(
    (m) => refMs - new Date(m.startTime).getTime() <= 14 * DAY_MS
  );
  const prior14d = windowMatches.filter((m) => {
    const age = refMs - new Date(m.startTime).getTime();
    return age > 14 * DAY_MS && age <= 28 * DAY_MS;
  });

  const sumDistKm = (list: MatchRecord[]) =>
    list.reduce((acc, m) => acc + m.distanceM, 0) / 1000;
  const sumHiKm = (list: MatchRecord[]) =>
    list.reduce((acc, m) => acc + m.highIntensityDistanceM, 0) / 1000;
  const sumTrimp = (list: MatchRecord[]) =>
    list.reduce((acc, m) => acc + m.trimp, 0);
  const avgWorkRate = (list: MatchRecord[]) => {
    const gps = list.filter((m) => m.hasGps && m.workRateMPerMin > 0);
    if (gps.length === 0) return null;
    return gps.reduce((acc, m) => acc + m.workRateMPerMin, 0) / gps.length;
  };

  const recentWr = avgWorkRate(recent14d);
  const priorWr = avgWorkRate(prior14d);

  const fourWeekDeltas: FourWeekDeltaSummary = {
    recent14dMatches: recent14d.length,
    prior14dMatches: prior14d.length,
    distanceDeltaKm: round1(sumDistKm(recent14d) - sumDistKm(prior14d)),
    highIntensityDeltaKm: round1(sumHiKm(recent14d) - sumHiKm(prior14d)),
    trimpDelta: round1(sumTrimp(recent14d) - sumTrimp(prior14d)),
    avgWorkRateDeltaMPerMin:
      recentWr != null && priorWr != null ? round1(recentWr - priorWr) : null,
  };

  // Per-format averages
  const formatAverages: FormatAverageSummary[] = MATCH_FORMATS.map(
    (format) => {
      const subset = windowMatches.filter((m) => m.format === format);
      if (subset.length === 0) {
        return null;
      }
      const gpsSubset = subset.filter((m) => m.hasGps);
      const hrSubset = subset.filter((m) => m.hasHr && m.avgHr != null);
      return {
        format,
        matches: subset.length,
        avgDurationMin: round1(
          subset.reduce((acc, m) => acc + m.durationSec / 60, 0) / subset.length
        ),
        avgDistanceKm:
          gpsSubset.length > 0
            ? round1(
                gpsSubset.reduce((acc, m) => acc + m.distanceM / 1000, 0) /
                  gpsSubset.length
              )
            : null,
        avgWorkRateMPerMin:
          gpsSubset.length > 0
            ? round1(
                gpsSubset.reduce((acc, m) => acc + m.workRateMPerMin, 0) /
                  gpsSubset.length
              )
            : null,
        avgHr:
          hrSubset.length > 0
            ? Math.round(
                hrSubset.reduce((acc, m) => acc + (m.avgHr ?? 0), 0) /
                  hrSubset.length
              )
            : null,
        avgTrimp: round1(
          subset.reduce((acc, m) => acc + m.trimp, 0) / subset.length
        ),
        avgSprintBursts:
          gpsSubset.length > 0
            ? round1(
                gpsSubset.reduce((acc, m) => acc + m.sprintBursts, 0) /
                  gpsSubset.length
              )
            : null,
      };
    }
  ).filter((item): item is FormatAverageSummary => item !== null);

  // Subjective RPE & Leg Freshness summary
  const rpeValues = windowMatches
    .map((m) => m.checkIn.rpe)
    .filter((v): v is number => v != null && Number.isFinite(v));
  const freshnessValues = windowMatches
    .map((m) => m.checkIn.legFreshness)
    .filter((v): v is number => v != null && Number.isFinite(v));

  const hasDiaryEntry = (m: MatchRecord) =>
    m.checkIn.result != null ||
    m.checkIn.position != null ||
    m.checkIn.surface != null ||
    m.checkIn.goals != null ||
    m.checkIn.assists != null ||
    (m.checkIn.score != null && m.checkIn.score.trim().length > 0);

  let wins = 0;
  let draws = 0;
  let losses = 0;
  let goals = 0;
  let assists = 0;
  let diaryLoggedMatches = 0;
  const positions: Partial<Record<PlayerPosition, number>> = {};

  for (const m of windowMatches) {
    if (hasDiaryEntry(m)) diaryLoggedMatches += 1;
    if (m.checkIn.result === 'W') wins += 1;
    else if (m.checkIn.result === 'D') draws += 1;
    else if (m.checkIn.result === 'L') losses += 1;
    if (m.checkIn.goals != null && Number.isFinite(m.checkIn.goals)) {
      goals += Math.max(0, m.checkIn.goals);
    }
    if (m.checkIn.assists != null && Number.isFinite(m.checkIn.assists)) {
      assists += Math.max(0, m.checkIn.assists);
    }
    if (m.checkIn.position) {
      positions[m.checkIn.position] = (positions[m.checkIn.position] ?? 0) + 1;
    }
  }

  const diarySummary: DiarySummary = {
    loggedMatches: diaryLoggedMatches,
    wins,
    draws,
    losses,
    goals,
    assists,
    positions,
  };

  const checkInsLogged = windowMatches.filter(
    (m) =>
      m.checkIn.rpe != null ||
      m.checkIn.legFreshness != null ||
      m.checkIn.notes.trim().length > 0 ||
      hasDiaryEntry(m)
  ).length;

  const recentNotes = windowMatches
    .filter(
      (m) =>
        m.checkIn.notes.trim().length > 0 ||
        m.checkIn.rpe != null ||
        m.checkIn.legFreshness != null ||
        hasDiaryEntry(m)
    )
    .slice(0, 6)
    .map((m) => ({
      date: m.startTime.slice(0, 10),
      format: m.format,
      ...(m.checkIn.result !== undefined ? { result: m.checkIn.result } : {}),
      ...(m.checkIn.score?.trim() ? { score: m.checkIn.score.trim() } : {}),
      ...(m.checkIn.goals !== undefined ? { goals: m.checkIn.goals } : {}),
      ...(m.checkIn.assists !== undefined
        ? { assists: m.checkIn.assists }
        : {}),
      ...(m.checkIn.position !== undefined
        ? { position: m.checkIn.position }
        : {}),
      ...(m.checkIn.surface !== undefined ? { surface: m.checkIn.surface } : {}),
      rpe: m.checkIn.rpe,
      legFreshness: m.checkIn.legFreshness,
      notes: m.checkIn.notes.trim(),
    }));

  // Explicitly strip gpsTrack, importedAt, and raw pacing bins so payload stays lean
  const leanMatches: LeanMatchSummary[] = windowMatches.map((match) => {
    const {
      gpsTrack: _omittedGpsTrack,
      importedAt: _omittedImportedAt,
      pacing,
      ...rest
    } = match;
    void _omittedGpsTrack;
    void _omittedImportedAt;
    return pacing
      ? {
          ...rest,
          pacingSummary: {
            workRateChangePct: pacing.workRateChangePct,
            hrDriftBpm: pacing.hrDriftBpm,
            efficiencyChangePct: pacing.efficiencyChangePct,
            fadeStartMin: pacing.fadeStartMin,
            fadeSeverity: pacing.fadeSeverity,
            peak5MinWorkRate: pacing.peak5Min?.workRateMPerMin ?? null,
          },
        }
      : rest;
  });

  const payload: AiCoachPayload = {
    generatedAt: referenceDate.toISOString(),
    windowStart: windowStartIso.slice(0, 10),
    windowEnd: acwr.windowEndIso.slice(0, 10),
    anchoredToLatest: acwr.anchoredToLatest,
    totalMatchesInWindow: windowMatches.length,
    acwr: {
      ratio: acwr.ratio,
      status: acwr.label,
      acute7dTrimp: acwr.acuteLoad,
      chronic28dWeeklyAvgTrimp: acwr.chronicLoad,
    },
    fourWeekDeltas,
    formatAverages,
    diarySummary,
    subjectiveCheckIn: {
      checkInsLogged,
      avgRpe:
        rpeValues.length > 0
          ? round1(rpeValues.reduce((a, b) => a + b, 0) / rpeValues.length)
          : null,
      avgLegFreshness:
        freshnessValues.length > 0
          ? round1(
              freshnessValues.reduce((a, b) => a + b, 0) /
                freshnessValues.length
            )
          : null,
      recentNotes,
    },
    matches: leanMatches,
  };

  const formatLines =
    formatAverages.length > 0
      ? formatAverages
          .map(
            (f) =>
              `- ${f.format} (${f.matches} matches): ${f.avgDurationMin} min avg, ${
                f.avgDistanceKm != null ? `${f.avgDistanceKm} km` : 'No GPS'
              }, ${
                f.avgWorkRateMPerMin != null
                  ? `${f.avgWorkRateMPerMin} m/min`
                  : 'N/A m/min'
              }, ${f.avgHr != null ? `${f.avgHr} bpm avg HR` : 'No HR'}, ${
                f.avgTrimp
              } avg TRIMP`
          )
          .join('\n')
      : '- No matches logged in the 4-week window.';

  const notesLines =
    recentNotes.length > 0
      ? recentNotes
          .map((n) => {
            const tags: string[] = [];
            if (n.result) {
              tags.push(n.score ? `${n.result} ${n.score}` : n.result);
            }
            if ((n.goals ?? 0) > 0 || (n.assists ?? 0) > 0) {
              tags.push(`${n.goals ?? 0}G ${n.assists ?? 0}A`);
            }
            if (n.position) tags.push(n.position);
            if (n.surface) tags.push(n.surface);
            const tagPrefix = tags.length > 0 ? `[${tags.join(' · ')}] ` : '';
            return `- ${n.date} (${n.format}): ${tagPrefix}RPE ${
              n.rpe ?? '-'
            }/10, Freshness ${n.legFreshness ?? '-'}/5${
              n.notes ? ` - "${n.notes}"` : ''
            }`;
          })
          .join('\n')
      : '- No post-match check-in notes recorded yet.';

  const sign = (v: number) => (v > 0 ? `+${v}` : `${v}`);
  const diaryLine =
    diarySummary.loggedMatches > 0
      ? `- Match Diary: ${diarySummary.wins}W-${diarySummary.draws}D-${diarySummary.losses}L | ${diarySummary.goals}G ${diarySummary.assists}A across ${diarySummary.loggedMatches} tagged matches`
      : null;

  const promptText = `You are my football sports scientist and conditioning coach. Analyze my last 4 weeks of PostGameClarity match telemetry (${payload.windowStart} to ${payload.windowEnd}) and give me:
1. Readiness & injury-risk assessment based on ACWR (${acwr.ratio ?? 'N/A'} - ${acwr.label}), TRIMP spikes, and subjective leg freshness.
2. Specific conditioning & pacing adjustments for my upcoming 5-a-side / 8-a-side / 11-a-side matches.
3. Recovery priorities for the next 72 hours (sleep, low-impact flush, sprint volume guardrails).

## 4-Week Workload & Deltas (Recent 14d vs Prior 14d)
- Matches logged: ${windowMatches.length} (${recent14d.length} recent 14d vs ${prior14d.length} prior 14d)
- Acute 7d TRIMP: ${acwr.acuteLoad} | Chronic 28d Weekly Avg TRIMP: ${acwr.chronicLoad} | ACWR: ${acwr.ratio ?? 'N/A'} (${acwr.label})
- 14d Distance Delta: ${sign(fourWeekDeltas.distanceDeltaKm)} km
- 14d High-Intensity (>15 km/h) Delta: ${sign(fourWeekDeltas.highIntensityDeltaKm)} km
- 14d TRIMP Load Delta: ${sign(fourWeekDeltas.trimpDelta)}
- 14d Avg Work Rate Delta: ${fourWeekDeltas.avgWorkRateDeltaMPerMin != null ? `${sign(fourWeekDeltas.avgWorkRateDeltaMPerMin)} m/min` : 'N/A'}

## Format Averages
${formatLines}

## Subjective Readiness & Match Diary (RPE 1-10, Leg Freshness 1-5)
- Check-ins logged: ${checkInsLogged}/${windowMatches.length} | Avg RPE: ${payload.subjectiveCheckIn.avgRpe ?? 'N/A'}/10 | Avg Leg Freshness: ${payload.subjectiveCheckIn.avgLegFreshness ?? 'N/A'}/5
${diaryLine ? `${diaryLine}\n` : ''}${notesLines}

## Lean Telemetry JSON (gpsTrack omitted)
\`\`\`json
${JSON.stringify(payload, null, 2)}
\`\`\``;

  return {
    promptText,
    payload,
    matchCount: windowMatches.length,
    windowStart: payload.windowStart,
    windowEnd: payload.windowEnd,
  };
}
