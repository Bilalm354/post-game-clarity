import { calculateACWR } from './acwr';
import { computeMatchBenchmark } from './benchmarks';
import type { MatchRecord, PlayerPosition } from './types';

export type CoachingCategory =
  | 'pacing'
  | 'recovery'
  | 'intensity'
  | 'diary'
  | 'workload';

export type CoachingTone = 'emerald' | 'sky' | 'amber' | 'red';

export interface CoachingAction {
  id: string;
  category: CoachingCategory;
  tone: CoachingTone;
  title: string;
  detail: string;
}

const TONE_PRIORITY: Record<CoachingTone, number> = {
  red: 0,
  amber: 1,
  emerald: 2,
  sky: 3,
};

function sortAndCap(actions: CoachingAction[]): CoachingAction[] {
  return [...actions]
    .sort((a, b) => TONE_PRIORITY[a.tone] - TONE_PRIORITY[b.tone])
    .slice(0, 3);
}

function getOpening15MinPace(match: MatchRecord): number | null {
  const pacing = match.pacing;
  if (!pacing) return null;

  const openBins = pacing.bins.filter(
    (b) => b.minuteEnd <= 15 && b.workRateMPerMin > 0
  );
  if (openBins.length > 0) {
    const avg =
      openBins.reduce((acc, b) => acc + b.workRateMPerMin, 0) / openBins.length;
    return Math.round(avg);
  }

  return pacing.firstHalf.workRateMPerMin > 0
    ? Math.round(pacing.firstHalf.workRateMPerMin)
    : null;
}

export function buildMatchCoachingActions(
  match: MatchRecord,
  allMatches: MatchRecord[]
): CoachingAction[] {
  const actions: CoachingAction[] = [];
  const pacing = match.pacing;

  // 1. Pacing / Fade rule
  if (
    pacing &&
    (pacing.fadeSeverity === 'heavy_fade' ||
      pacing.fadeSeverity === 'moderate_fade') &&
    pacing.firstHalf.workRateMPerMin > 0
  ) {
    const openPace = getOpening15MinPace(match) ?? Math.round(pacing.firstHalf.workRateMPerMin);
    const targetPace = Math.max(1, Math.round(openPace * 0.91));
    const dropPct =
      pacing.workRateChangePct != null
        ? Math.abs(pacing.workRateChangePct)
        : null;

    actions.push({
      id: 'match-fade-pacing',
      category: 'pacing',
      tone: pacing.fadeSeverity === 'heavy_fade' ? 'red' : 'amber',
      title:
        pacing.fadeStartMin != null
          ? `Ease opening 15 min to prevent a min-${pacing.fadeStartMin} fade`
          : 'Hold 8 to 10% back in the opening 15 min',
      detail: `You opened at ${openPace} m/min and dropped ${
        dropPct != null ? `${dropPct}%` : 'notably'
      } after halftime (${pacing.firstHalf.workRateMPerMin} to ${
        pacing.secondHalf.workRateMPerMin
      } m/min). Aim closer to ~${targetPace} m/min early next match to save legs for the closing spell.`,
    });
  } else if (pacing && pacing.fadeSeverity === 'strong_finish') {
    actions.push({
      id: 'match-strong-finish',
      category: 'pacing',
      tone: 'emerald',
      title: 'Repeat this negative-split pacing plan',
      detail: `You lifted your work rate +${pacing.workRateChangePct ?? 0}% after halftime (${pacing.firstHalf.workRateMPerMin} to ${pacing.secondHalf.workRateMPerMin} m/min), keeping energy in reserve when opponents tired.`,
    });
  }

  // 2. Recovery strain rule
  const lowLegs =
    match.checkIn.legFreshness != null && match.checkIn.legFreshness <= 2;
  const maxRpe = match.checkIn.rpe != null && match.checkIn.rpe >= 9;
  const highDrift = pacing?.hrDriftBpm != null && pacing.hrDriftBpm >= 8;

  if (lowLegs || maxRpe || highDrift) {
    const signals: string[] = [];
    if (match.checkIn.legFreshness != null && match.checkIn.legFreshness <= 2) {
      signals.push(`leg freshness ${match.checkIn.legFreshness}/5`);
    }
    if (match.checkIn.rpe != null && match.checkIn.rpe >= 9) {
      signals.push(`RPE ${match.checkIn.rpe}/10`);
    }
    if (pacing?.hrDriftBpm != null && pacing.hrDriftBpm >= 8) {
      signals.push(`+${pacing.hrDriftBpm} bpm 2nd-half HR drift`);
    }

    const severe =
      (lowLegs && maxRpe) || (pacing?.hrDriftBpm != null && pacing.hrDriftBpm >= 10);

    actions.push({
      id: 'match-recovery-strain',
      category: 'recovery',
      tone: severe ? 'red' : 'amber',
      title: 'Prioritize 48h recovery before your next hard session',
      detail: `High strain flags (${signals.join(', ')}). Keep the next 48 hours to sleep, hydration, and easy Zone 1-2 movement before any sprint work.`,
    });
  }

  // 3. Benchmark output rule
  const benchmark = computeMatchBenchmark(match, allMatches);
  if (benchmark.peerCount >= 1) {
    const hiPct = benchmark.deltas.highIntensityPct;
    const wrPct = benchmark.deltas.workRatePct;

    if ((hiPct != null && hiPct >= 12) || (wrPct != null && wrPct >= 10)) {
      const highlights: string[] = [];
      if (wrPct != null && wrPct >= 10) {
        highlights.push(`+${wrPct}% work rate`);
      }
      if (hiPct != null && hiPct >= 12) {
        highlights.push(`+${hiPct}% fast running (>15 km/h)`);
      }
      actions.push({
        id: 'match-benchmark-surge',
        category: 'intensity',
        tone: 'sky',
        title: `Peak output vs your ${match.format} average`,
        detail: `${highlights.join(' and ')} compared to your typical ${match.format} shift. Watch hamstring and calf tightness over the next 2 days.`,
      });
    } else if (
      wrPct != null &&
      wrPct <= -10 &&
      match.checkIn.position !== 'DEF'
    ) {
      actions.push({
        id: 'match-benchmark-dip',
        category: 'intensity',
        tone: 'amber',
        title: `Work rate dipped ${Math.abs(wrPct)}% below your ${match.format} norm`,
        detail: `Averaged ${match.workRateMPerMin} m/min vs ${benchmark.baselines.avgWorkRateMPerMin} m/min usual. Check pre-match leg freshness and add 5 minutes of progressive strides to your warm-up.`,
      });
    }
  }

  // 4. Indoor high-intensity HR load
  if (!match.hasGps && match.hasHr) {
    const hardZonePct = match.hrZones.z4 + match.hrZones.z5;
    if (hardZonePct >= 50) {
      actions.push({
        id: 'match-indoor-intensity',
        category: 'intensity',
        tone: 'amber',
        title: `High anaerobic share indoors (${hardZonePct}% in Z4-Z5)`,
        detail: `Even without GPS distance, spending ${hardZonePct}% of the match above 80% HRmax carries heavy neuromuscular fatigue. Space at least 48 hours before your next high-tempo game.`,
      });
    }
  }

  // 5. Diary nudge if little context exists
  if (
    actions.length < 2 &&
    match.checkIn.rpe == null &&
    match.checkIn.legFreshness == null &&
    !match.checkIn.position &&
    !match.checkIn.result
  ) {
    actions.push({
      id: 'match-diary-nudge',
      category: 'diary',
      tone: 'sky',
      title: 'Log position, result, and legs in 10 seconds',
      detail:
        'Tagging your role, result, and leg freshness below unlocks role-by-role benchmarks and fatigue correlations across matches.',
    });
  }

  return sortAndCap(actions);
}

export function buildDashboardCoachingActions(
  matches: MatchRecord[],
  referenceDate: Date = new Date()
): CoachingAction[] {
  if (matches.length === 0) return [];

  const sortedNewest = [...matches].sort(
    (a, b) => new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );
  const actions: CoachingAction[] = [];

  // 1. Recurring late-game fade trend across recent GPS matches
  const recentPaced = sortedNewest
    .filter((m) => m.hasGps && m.pacing != null)
    .slice(0, 4);
  const fadedRecent = recentPaced.filter(
    (m) =>
      m.pacing!.fadeSeverity === 'heavy_fade' ||
      m.pacing!.fadeSeverity === 'moderate_fade'
  );

  if (fadedRecent.length >= 2) {
    const openPaces = fadedRecent
      .map((m) => getOpening15MinPace(m))
      .filter((v): v is number => v != null && v > 0);
    const avgOpen =
      openPaces.length > 0
        ? Math.round(openPaces.reduce((a, b) => a + b, 0) / openPaces.length)
        : null;
    const fadeMins = fadedRecent
      .map((m) => m.pacing!.fadeStartMin)
      .filter((v): v is number => v != null);
    const avgFadeMin =
      fadeMins.length > 0
        ? Math.round(fadeMins.reduce((a, b) => a + b, 0) / fadeMins.length)
        : null;

    const targetPace = avgOpen != null ? Math.round(avgOpen * 0.91) : null;
    const hasHeavy = fadedRecent.some(
      (m) => m.pacing!.fadeSeverity === 'heavy_fade'
    );

    actions.push({
      id: 'dash-recurring-fade',
      category: 'pacing',
      tone: fadedRecent.length >= 3 && hasHeavy ? 'red' : 'amber',
      title: 'Dial back minutes 1 to 15 to finish stronger',
      detail: `You faded in ${fadedRecent.length} of your last ${
        recentPaced.length
      } GPS games${avgFadeMin != null ? ` (typically around min ${avgFadeMin})` : ''}.${
        avgOpen != null && targetPace != null
          ? ` Open closer to ~${targetPace} m/min instead of ${avgOpen} m/min early.`
          : ' Pace your early pressing bursts more selectively.'
      }`,
    });
  }

  // 2. ACWR / Workload guardrail
  const acwr = calculateACWR(matches, referenceDate, {
    anchorToLatestIfStale: true,
  });
  if (!acwr.lowBaseline && acwr.ratio != null) {
    if (acwr.status === 'high_risk') {
      actions.push({
        id: 'dash-acwr-high-risk',
        category: 'workload',
        tone: 'red',
        title: `Load spike (${acwr.ratio}x): cap minutes next game`,
        detail: `Acute 7-day load (${acwr.acuteLoad} TRIMP) is ${acwr.ratio}x your 4-week average (${acwr.chronicLoad}/wk). Rotate out earlier or trim extra sprint sessions this week.`,
      });
    } else if (acwr.status === 'spike') {
      actions.push({
        id: 'dash-acwr-spike',
        category: 'workload',
        tone: 'amber',
        title: `Heavy week (${acwr.ratio}x): manage sprint volume`,
        detail: `7-day load (${acwr.acuteLoad} TRIMP) is above your 4-week average (${acwr.chronicLoad}/wk). Keep recovery between games clean before pushing max efforts.`,
      });
    } else if (acwr.status === 'sweet_spot') {
      actions.push({
        id: 'dash-acwr-sweet-spot',
        category: 'workload',
        tone: 'emerald',
        title: `Workload in the sweet spot (${acwr.ratio}x)`,
        detail: `7-day load sits safely in the 0.8 to 1.3 build zone (${acwr.acuteLoad} vs ${acwr.chronicLoad}/wk avg), giving you room to push Peak 5-Min spells.`,
      });
    } else if (acwr.status === 'low') {
      actions.push({
        id: 'dash-acwr-low',
        category: 'workload',
        tone: 'sky',
        title: `Fresh legs available (${acwr.ratio}x load)`,
        detail: `Recent load (${acwr.acuteLoad} TRIMP) is lighter than your 4-week pace (${acwr.chronicLoad}/wk avg). Safe window to step up high-speed running next match.`,
      });
    }
  }

  // 3. Leg freshness vs work rate correlation
  const freshnessGps = sortedNewest.filter(
    (m) => m.hasGps && m.workRateMPerMin > 0 && m.checkIn.legFreshness != null
  );
  const freshMatches = freshnessGps.filter(
    (m) => (m.checkIn.legFreshness ?? 0) >= 4
  );
  const tiredMatches = freshnessGps.filter(
    (m) => (m.checkIn.legFreshness ?? 0) <= 3
  );

  if (
    (freshMatches.length >= 2 && tiredMatches.length >= 1) ||
    (freshMatches.length >= 1 && tiredMatches.length >= 2)
  ) {
    const freshAvg = Math.round(
      freshMatches.reduce((a, m) => a + m.workRateMPerMin, 0) /
        freshMatches.length
    );
    const tiredAvg = Math.round(
      tiredMatches.reduce((a, m) => a + m.workRateMPerMin, 0) /
        tiredMatches.length
    );
    const pctDiff =
      tiredAvg > 0 ? Math.round(((freshAvg - tiredAvg) / tiredAvg) * 100) : 0;

    if (pctDiff >= 6) {
      actions.push({
        id: 'dash-freshness-correlation',
        category: 'recovery',
        tone: 'sky',
        title: 'Protect leg freshness before kickoff',
        detail: `When legs rate 4-5/5, you average ${freshAvg} m/min vs ${tiredAvg} m/min on heavier days (+${pctDiff}% pace). Avoid heavy leg training within 24 hours of kickoff.`,
      });
    }
  }

  // 4. Diary pattern: position demand or win/loss comparison
  const posGps = sortedNewest.filter(
    (m) => m.hasGps && m.distanceM > 0 && m.checkIn.position != null
  );
  const byPos = new Map<PlayerPosition, MatchRecord[]>();
  for (const m of posGps) {
    const pos = m.checkIn.position!;
    const list = byPos.get(pos) ?? [];
    list.push(m);
    byPos.set(pos, list);
  }

  let addedDiaryInsight = false;
  if (posGps.length >= 3 && byPos.size >= 2) {
    const roleAverages = Array.from(byPos.entries())
      .map(([pos, list]) => ({
        pos,
        avgHiM: Math.round(
          list.reduce((a, m) => a + m.highIntensityDistanceM, 0) / list.length
        ),
        avgWr: Math.round(
          list.reduce((a, m) => a + m.workRateMPerMin, 0) / list.length
        ),
      }))
      .sort((a, b) => b.avgHiM - a.avgHiM);

    const topRole = roleAverages[0];
    const lowRole = roleAverages[roleAverages.length - 1];
    if (lowRole.avgHiM > 0) {
      const hiSpreadPct = Math.round(
        ((topRole.avgHiM - lowRole.avgHiM) / lowRole.avgHiM) * 100
      );
      if (hiSpreadPct >= 10) {
        actions.push({
          id: 'dash-position-demand',
          category: 'diary',
          tone: 'sky',
          title: `${topRole.pos} shifts demand +${hiSpreadPct}% more fast running`,
          detail: `At ${topRole.pos}, you average ${topRole.avgHiM} m >15 km/h (${topRole.avgWr} m/min) vs ${lowRole.avgHiM} m at ${lowRole.pos}. Budget extra sprint recovery after ${topRole.pos} appearances.`,
        });
        addedDiaryInsight = true;
      }
    }
  }

  if (!addedDiaryInsight) {
    const winPaced = sortedNewest.filter(
      (m) =>
        m.hasGps &&
        m.checkIn.result === 'W' &&
        m.pacing?.workRateChangePct != null
    );
    const lossPaced = sortedNewest.filter(
      (m) =>
        m.hasGps &&
        m.checkIn.result === 'L' &&
        m.pacing?.workRateChangePct != null
    );

    if (winPaced.length >= 1 && lossPaced.length >= 1) {
      const winSplit = Math.round(
        winPaced.reduce(
          (a, m) => a + (m.pacing!.workRateChangePct as number),
          0
        ) / winPaced.length
      );
      const lossSplit = Math.round(
        lossPaced.reduce(
          (a, m) => a + (m.pacing!.workRateChangePct as number),
          0
        ) / lossPaced.length
      );
      if (winSplit - lossSplit >= 6) {
        actions.push({
          id: 'dash-result-pacing',
          category: 'diary',
          tone: 'emerald',
          title: 'Second-half pace separates wins from losses',
          detail: `In wins your second-half pace averages ${
            winSplit > 0 ? '+' : ''
          }${winSplit}% vs ${lossSplit > 0 ? '+' : ''}${lossSplit}% in losses. Keeping energy for the last 20 minutes correlates directly with results.`,
        });
      }
    }
  }

  // 5. Fallback so overview always gives at least 2 concrete takeaways
  if (actions.length < 2) {
    const latestPeak = sortedNewest.find(
      (m) => m.hasGps && m.pacing?.peak5Min != null
    );
    if (latestPeak?.pacing?.peak5Min) {
      const peak = latestPeak.pacing.peak5Min;
      actions.push({
        id: 'dash-peak-benchmark',
        category: 'intensity',
        tone: 'sky',
        title: `Benchmark Peak 5-Min spell: ${peak.workRateMPerMin} m/min`,
        detail: `Your recent peak 5-minute block (mins ${peak.minuteStart} to ${peak.minuteEnd}) hit ${peak.distanceM} m with ${peak.highIntensityM} m >15 km/h. Use that spell as your repeat-sprint fitness target.`,
      });
    } else if (actions.length < 2) {
      actions.push({
        id: 'dash-build-baseline',
        category: 'diary',
        tone: 'sky',
        title: 'Tag position, result, and leg freshness after matches',
        detail:
          'Adding quick 1-tap match diary tags alongside your Garmin telemetry reveals which roles and recovery windows drive your best output.',
      });
    }
  }

  return sortAndCap(actions);
}
