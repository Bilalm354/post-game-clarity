import { calculateACWR } from './acwr';
import { MATCH_FORMATS } from './constants';
import type { MatchFormat, MatchRecord } from './types';

const DAY_MS = 86_400_000;

export type InsightTone = 'emerald' | 'sky' | 'amber' | 'red' | 'slate';

export interface PerformanceSummary {
  headline: string;
  rhythm: {
    title: string;
    badge: string;
    summary: string;
  };
  trends: {
    title: string;
    badge: string;
    tone: InsightTone;
    summary: string;
  };
  fitness: {
    title: string;
    badge: string;
    tone: Exclude<InsightTone, 'red'>;
    summary: string;
  };
  formatRuleSummary: string;
}

function round1(value: number): number {
  return Math.round(value * 10) / 10;
}

function formatRecency(daysAgo: number): string {
  if (daysAgo <= 0) return 'today';
  if (daysAgo === 1) return 'yesterday';
  return `${daysAgo} days ago`;
}

function avg(nums: number[]): number {
  if (nums.length === 0) return 0;
  return nums.reduce((a, b) => a + b, 0) / nums.length;
}

export function buildPerformanceSummary(
  matches: MatchRecord[],
  referenceDate: Date = new Date()
): PerformanceSummary {
  const formatRuleSummary =
    'Format auto-detection: checks title keywords first (5v5, 8-a-side, 11v11, indoor/futsal), then duration & distance (≥78 min or ≥7.8 km → 11-a-side; ≥54 min or ≥4.6 km → 8-a-side; otherwise 5-a-side). Change any match in the log below.';

  if (matches.length === 0) {
    return {
      headline: 'Upload a Garmin export or sync your account to see your match summary.',
      rhythm: {
        title: 'How Often You Play',
        badge: '0 matches',
        summary: 'No matches logged yet.',
      },
      trends: {
        title: 'Trends & Workload',
        badge: 'No Baseline',
        tone: 'slate',
        summary: 'Load at least 2–3 matches to track 7-day vs 28-day workload trends.',
      },
      fitness: {
        title: 'Fitness Adaptation',
        badge: 'Pending',
        tone: 'slate',
        summary: 'Requires outdoor matches with both GPS pace and heart rate data.',
      },
      formatRuleSummary,
    };
  }

  const acwr = calculateACWR(matches, referenceDate, {
    anchorToLatestIfStale: true,
  });
  const refMs = new Date(acwr.windowEndIso).getTime();

  const sortedNewest = [...matches].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );

  const window28d = sortedNewest.filter((m) => {
    const age = refMs - new Date(m.startTime).getTime();
    return age >= 0 && age <= 28 * DAY_MS;
  });

  const activeList = window28d.length > 0 ? window28d : sortedNewest;
  const count28d = window28d.length;
  const gamesPerWeek = round1(count28d / 4);
  const avgDurMin = Math.round(
    activeList.reduce((acc, m) => acc + m.durationSec / 60, 0) / activeList.length
  );

  const formatCounts: Partial<Record<MatchFormat, number>> = {};
  for (const m of activeList) {
    formatCounts[m.format] = (formatCounts[m.format] ?? 0) + 1;
  }
  const formatSplit = MATCH_FORMATS.filter((f) => (formatCounts[f] ?? 0) > 0)
    .map((f) => `${formatCounts[f]} × ${f}`)
    .join(', ');

  const latestMs = new Date(sortedNewest[0].startTime).getTime();
  const daysSinceLatest = Math.max(
    0,
    Math.floor((referenceDate.getTime() - latestMs) / DAY_MS)
  );
  const recencyText = formatRecency(daysSinceLatest);

  const rhythmBadge =
    count28d >= 2
      ? `${gamesPerWeek.toFixed(1)} / wk`
      : `${sortedNewest.length} ${sortedNewest.length === 1 ? 'match' : 'matches'}`;

  const anchorNote = acwr.anchoredToLatest
    ? ` (latest 28-day window ending ${sortedNewest[0].startTime.slice(0, 10)})`
    : ' in the last 4 weeks';

  const rhythmSummary = `Played ${count28d > 0 ? count28d : sortedNewest.length} ${
    (count28d > 0 ? count28d : sortedNewest.length) === 1 ? 'match' : 'matches'
  }${anchorNote} — ${formatSplit || sortedNewest[0].format}, averaging ${avgDurMin} min. Last match: ${recencyText}.`;

  // Trends: compare recent 14d vs prior 14d + ACWR load status
  const recent14d = window28d.filter(
    (m) => refMs - new Date(m.startTime).getTime() <= 14 * DAY_MS
  );
  const prior14d = window28d.filter((m) => {
    const age = refMs - new Date(m.startTime).getTime();
    return age > 14 * DAY_MS && age <= 28 * DAY_MS;
  });

  const recentDistKm = round1(
    recent14d.reduce((a, m) => a + m.distanceM, 0) / 1000
  );
  const priorDistKm = round1(
    prior14d.reduce((a, m) => a + m.distanceM, 0) / 1000
  );
  const distDeltaKm = round1(recentDistKm - priorDistKm);

  const recentHiKm = round1(
    recent14d.reduce((a, m) => a + m.highIntensityDistanceM, 0) / 1000
  );
  const priorHiKm = round1(
    prior14d.reduce((a, m) => a + m.highIntensityDistanceM, 0) / 1000
  );
  const hiDeltaKm = round1(recentHiKm - priorHiKm);

  let trendsBadge = 'Building Baseline';
  let trendsTone: InsightTone = 'slate';
  let loadExplanation =
    'Log games across 2–4 weeks so PostGameClarity can compare your 7-day load against your monthly average.';

  if (count28d >= 2 && acwr.ratio != null) {
    if (acwr.status === 'sweet_spot') {
      trendsBadge = 'Steady Sweet Spot';
      trendsTone = 'emerald';
      loadExplanation = `Your 7-day load is ${acwr.ratio.toFixed(
        2
      )}× your 4-week average — right in the 0.8–1.3 sweet spot for building match fitness safely.`;
    } else if (acwr.status === 'spike') {
      trendsBadge = 'Load Spike';
      trendsTone = 'amber';
      loadExplanation = `Your recent week is ${acwr.ratio.toFixed(
        2
      )}× your 4-week average (>1.3 spike zone). Keep an eye on heavy legs before your next session.`;
    } else if (acwr.status === 'high_risk') {
      trendsBadge = 'High Fatigue Risk';
      trendsTone = 'red';
      loadExplanation = `Recent workload jumped to ${acwr.ratio.toFixed(
        2
      )}× your 4-week baseline (>1.5). Prioritize sleep and recovery or take lighter minutes next match.`;
    } else {
      trendsBadge = 'Lighter Week';
      trendsTone = 'sky';
      loadExplanation = `Recent load is ${acwr.ratio.toFixed(
        2
      )}× your 4-week average (<0.8), leaving plenty of recovery freshness in the tank.`;
    }
  }

  let deltaSentence = '';
  if (recent14d.length > 0 && prior14d.length > 0) {
    const distSign = distDeltaKm > 0 ? `+${distDeltaKm}` : `${distDeltaKm}`;
    const hiSign = hiDeltaKm > 0 ? `+${hiDeltaKm}` : `${hiDeltaKm}`;
    deltaSentence =
      recentDistKm > 0 || priorDistKm > 0
        ? ` Over the last 14 days vs the prior 14 days: ${distSign} km total distance and ${hiSign} km of fast running (>15 km/h).`
        : ` Played ${recent14d.length} games in the last 14 days vs ${prior14d.length} in the prior 14 days.`;
  }

  const trendsSummary = `${loadExplanation}${deltaSentence}`;

  // Fitness adaptation: compare aerobic efficiency (workRate / avgHr) from earlier vs recent matches
  const allGpsHr = [...matches]
    .filter((m) => m.workRateMPerMin > 0 && m.hasHr && m.avgHr != null && m.avgHr > 0)
    .sort((a, b) => new Date(a.startTime).getTime() - new Date(b.startTime).getTime());

  // Prefer comparing same format if one format has >= 4 GPS+HR matches so 5v5 vs 8v8 pitch sizes don't skew pace
  let cohort = allGpsHr;
  let cohortLabel = 'across your outdoor matches';
  for (const fmt of MATCH_FORMATS) {
    const sameFmt = allGpsHr.filter((m) => m.format === fmt);
    if (sameFmt.length >= 4 && sameFmt.length >= cohort.length * 0.5) {
      cohort = sameFmt;
      cohortLabel = `in ${fmt} matches`;
      break;
    }
  }

  let fitnessBadge = 'Need More Data';
  let fitnessTone: Exclude<InsightTone, 'red'> = 'slate';
  let fitnessSummary =
    'Need at least 3 outdoor matches with both GPS pace and heart rate to measure how your cardiovascular efficiency is adapting.';

  if (cohort.length >= 3) {
    const splitIdx = Math.floor(cohort.length / 2);
    const earlier = cohort.slice(0, splitIdx);
    const recent = cohort.slice(splitIdx);

    const effEarlier = avg(
      earlier.map((m) => m.workRateMPerMin / (m.avgHr ?? 1))
    );
    const effRecent = avg(
      recent.map((m) => m.workRateMPerMin / (m.avgHr ?? 1))
    );

    const earlyWr = Math.round(avg(earlier.map((m) => m.workRateMPerMin)));
    const recentWr = Math.round(avg(recent.map((m) => m.workRateMPerMin)));
    const earlyHr = Math.round(avg(earlier.map((m) => m.avgHr ?? 0)));
    const recentHr = Math.round(avg(recent.map((m) => m.avgHr ?? 0)));

    const pctDiff =
      effEarlier > 0 ? round1(((effRecent - effEarlier) / effEarlier) * 100) : 0;

    if (pctDiff >= 3) {
      fitnessBadge = 'Improving';
      fitnessTone = 'emerald';
      fitnessSummary = `Strong aerobic adaptation ${cohortLabel}: your pace-per-heartbeat improved by +${pctDiff}% (${recentWr} m/min at ${recentHr} bpm recently vs ${earlyWr} m/min at ${earlyHr} bpm earlier).`;
    } else if (pctDiff <= -3) {
      fitnessBadge = 'Working Harder';
      fitnessTone = 'amber';
      const freshnessVals = recent
        .map((m) => m.checkIn.legFreshness)
        .filter((v): v is number => v != null);
      const freshnessNote =
        freshnessVals.length > 0 && avg(freshnessVals) <= 2.8
          ? ' Your low leg-freshness ratings suggest accumulated fatigue.'
          : ' This often reflects heavier legs, warmer conditions, or faster opposition tempo.';
      fitnessSummary = `Efficiency dipped ${pctDiff}% ${cohortLabel} (${recentWr} m/min at ${recentHr} bpm recently vs ${earlyWr} m/min at ${earlyHr} bpm earlier).${freshnessNote}`;
    } else {
      fitnessBadge = 'Holding Steady';
      fitnessTone = 'sky';
      fitnessSummary = `Consistent match fitness ${cohortLabel}: averaging ${recentWr} m/min at ${recentHr} bpm recently vs ${earlyWr} m/min at ${earlyHr} bpm earlier (${pctDiff > 0 ? `+${pctDiff}` : pctDiff}% efficiency change).`;
    }
  } else if (matches.some((m) => m.hasHr)) {
    const hrList = matches.filter((m) => m.hasHr && m.avgHr != null);
    const avgHrOverall = Math.round(avg(hrList.map((m) => m.avgHr ?? 0)));
    fitnessBadge = 'HR Baseline Set';
    fitnessTone = 'sky';
    fitnessSummary = `Averaging ${avgHrOverall} bpm across ${hrList.length} ${
      hrList.length === 1 ? 'session' : 'sessions'
    }. Sync 3+ outdoor GPS matches with heart rate to track pace-per-heartbeat fitness gains.`;
  }

  const headline = `${
    count28d > 0 ? `${count28d} matches` : `${sortedNewest.length} matches`
  } (${gamesPerWeek.toFixed(1)}/wk) · Workload: ${trendsBadge} · Fitness: ${fitnessBadge}`;

  return {
    headline,
    rhythm: {
      title: 'How Often You Play',
      badge: rhythmBadge,
      summary: rhythmSummary,
    },
    trends: {
      title: 'Trends & Workload',
      badge: trendsBadge,
      tone: trendsTone,
      summary: trendsSummary,
    },
    fitness: {
      title: 'Fitness Adaptation',
      badge: fitnessBadge,
      tone: fitnessTone,
      summary: fitnessSummary,
    },
    formatRuleSummary,
  };
}
