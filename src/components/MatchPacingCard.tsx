'use client';

import { Flame, Gauge, RefreshCw, TrendingDown, TrendingUp } from 'lucide-react';
import {
  Bar,
  CartesianGrid,
  Cell,
  ComposedChart,
  Line,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import type { FadeSeverity, MatchRecord } from '@/lib/types';
import { useIsClient } from '@/lib/useIsClient';

interface MatchPacingCardProps {
  match: MatchRecord;
  isRefreshing?: boolean;
  refreshNotice?: { kind: 'success' | 'info' | 'error'; message: string } | null;
  onRefreshFromGarmin?: () => void;
}

interface PacingChartRow {
  label: string;
  rangeLabel: string;
  minuteStart: number;
  minuteEnd: number;
  half: 1 | 2;
  distanceM: number;
  workRateMPerMin: number;
  highIntensityM: number;
  sprintBursts: number;
  avgHr: number | null;
  isPeak: boolean;
  isFade: boolean;
}

interface PacingTooltipPayloadItem {
  payload?: PacingChartRow;
}

function getSeverityMeta(
  severity: FadeSeverity,
  fadeStartMin: number | null,
  hasHrDrift: boolean
): {
  label: string;
  badgeClass: string;
  calloutBorder: string;
} {
  switch (severity) {
    case 'strong_finish':
      return {
        label: 'Strong Finish',
        badgeClass: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
        calloutBorder: 'border-emerald-400/35',
      };
    case 'steady':
      return {
        label: 'Even Pacing',
        badgeClass: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
        calloutBorder: 'border-sky-400/35',
      };
    case 'moderate_fade':
      return {
        label: fadeStartMin != null ? `Faded from min ${fadeStartMin}` : 'Late Fade',
        badgeClass: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
        calloutBorder: 'border-amber-400/40',
      };
    case 'heavy_fade':
      return {
        label: fadeStartMin != null ? `Heavy Fade · min ${fadeStartMin}` : 'Heavy Fade',
        badgeClass: 'border-red-400/50 bg-red-500/20 text-red-200',
        calloutBorder: 'border-red-400/40',
      };
    case 'insufficient':
    default:
      return {
        label: hasHrDrift ? 'HR Pacing' : 'Limited Telemetry',
        badgeClass: 'border-slate-300/35 bg-slate-600/25 text-slate-100',
        calloutBorder: 'border-slate-300/25',
      };
  }
}

function formatSigned(val: number | null, suffix: string): string {
  if (val == null || !Number.isFinite(val)) return '—';
  const sign = val > 0 ? '+' : '';
  return `${sign}${val}${suffix}`;
}

function PacingTooltip({
  active,
  payload,
  hasGpsPace,
}: {
  active?: boolean;
  payload?: PacingTooltipPayloadItem[];
  hasGpsPace: boolean;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-300/40 bg-[#080d16]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      <div className="flex items-center justify-between gap-3">
        <p className="font-semibold text-white">{row.rangeLabel}</p>
        <span className="rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-medium text-slate-200">
          {row.half === 1 ? '1st Half' : '2nd Half'}
        </span>
      </div>

      {(row.isPeak || row.isFade) && (
        <div className="mt-1 flex flex-wrap gap-1.5">
          {row.isPeak && (
            <span className="rounded border border-cyan-400/50 bg-cyan-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-cyan-200">
              Peak 5-min spell
            </span>
          )}
          {row.isFade && (
            <span className="rounded border border-amber-400/50 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
              Fade block
            </span>
          )}
        </div>
      )}

      <div className="mt-2 space-y-1 telemetry-num font-mono">
        {hasGpsPace && (
          <>
            <div className="flex items-center justify-between gap-4">
              <span className="text-sky-300">Work Rate</span>
              <span className="font-semibold text-white">
                {row.workRateMPerMin.toFixed(1)} m/min
              </span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-slate-200">Distance</span>
              <span className="font-semibold text-white">{row.distanceM} m</span>
            </div>
            <div className="flex items-center justify-between gap-4">
              <span className="text-cyan-300">Fast (&gt;15 km/h)</span>
              <span className="font-semibold text-white">
                {row.highIntensityM} m · {row.sprintBursts}{' '}
                {row.sprintBursts === 1 ? 'sprint' : 'sprints'}
              </span>
            </div>
          </>
        )}
        <div className="flex items-center justify-between gap-4">
          <span className="text-rose-300">Avg HR</span>
          <span className="font-semibold text-white">
            {row.avgHr != null ? `${row.avgHr} bpm` : '—'}
          </span>
        </div>
      </div>
    </div>
  );
}

export function MatchPacingCard({
  match,
  isRefreshing = false,
  refreshNotice = null,
  onRefreshFromGarmin,
}: MatchPacingCardProps) {
  const isClient = useIsClient();
  const pacing = match.pacing;

  if (!pacing) {
    return (
      <section
        aria-label="Match pacing and fade"
        className="surface-card rounded-2xl p-5 sm:p-6 space-y-3"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <h2 className="text-base font-semibold text-white">
              Match Pacing &amp; Fade
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-200">
              {match.source === 'garmin'
                ? 'This match was synced before 5-minute pacing analysis was added. Refresh it from Garmin to compute half splits, peak 5-min demand, and fade detection without touching your notes.'
                : '5-minute pacing and fade splits require at least 10 minutes of per-second .fit or telemetry .csv records.'}
            </p>
          </div>

          {match.source === 'garmin' && onRefreshFromGarmin && (
            <button
              type="button"
              disabled={isRefreshing}
              onClick={onRefreshFromGarmin}
              className="inline-flex shrink-0 items-center gap-2 self-start rounded-xl border border-sky-400/50 bg-sky-500/20 px-3.5 py-2 text-xs sm:text-sm font-medium text-sky-100 transition-colors hover:bg-sky-500/30 disabled:opacity-60 sm:self-center"
            >
              <RefreshCw
                className={`h-3.5 w-3.5 text-sky-300 ${
                  isRefreshing ? 'animate-spin' : ''
                }`}
              />
              <span>
                {isRefreshing
                  ? 'Refreshing...'
                  : 'Refresh pacing from Garmin'}
              </span>
            </button>
          )}
        </div>

        {refreshNotice && (
          <div
            role="status"
            className={`rounded-xl border px-3.5 py-2 text-xs ${
              refreshNotice.kind === 'error'
                ? 'border-red-400/50 bg-red-500/20 text-red-100'
                : refreshNotice.kind === 'success'
                ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
                : 'border-amber-400/45 bg-amber-500/15 text-amber-100'
            }`}
          >
            {refreshNotice.message}
          </div>
        )}
      </section>
    );
  }

  const hasGpsPace = pacing.bins.some((b) => b.workRateMPerMin > 0);
  const hasHrBins = pacing.bins.some((b) => b.avgHr != null);
  const hasHrDrift = pacing.hrDriftBpm != null;

  const severityMeta = getSeverityMeta(
    pacing.fadeSeverity,
    pacing.fadeStartMin,
    hasHrDrift
  );

  const chartRows: PacingChartRow[] = pacing.bins.map((b) => {
    const isPeak =
      pacing.peak5Min != null &&
      b.minuteStart === pacing.peak5Min.minuteStart &&
      b.minuteEnd === pacing.peak5Min.minuteEnd;
    return {
      label: `${b.minuteStart}'`,
      rangeLabel: `Mins ${b.minuteStart}–${b.minuteEnd}`,
      minuteStart: b.minuteStart,
      minuteEnd: b.minuteEnd,
      half: b.half,
      distanceM: b.distanceM,
      workRateMPerMin: b.workRateMPerMin,
      highIntensityM: b.highIntensityM,
      sprintBursts: b.sprintBursts,
      avgHr: b.avgHr,
      isPeak,
      isFade: Boolean(b.isFadeBin),
    };
  });

  const halftimeLabel = chartRows.find((r) => r.half === 2)?.label;

  const peakHrBin = !hasGpsPace
    ? pacing.bins.reduce<(typeof pacing.bins)[number] | null>((best, curr) => {
        if (curr.avgHr == null) return best;
        if (!best || (best.avgHr ?? 0) < curr.avgHr) return curr;
        return best;
      }, null)
    : null;

  const getBarFill = (row: PacingChartRow) => {
    if (row.isPeak) return '#22d3ee';
    if (row.isFade) {
      return pacing.fadeSeverity === 'heavy_fade' ? '#ef4444' : '#f59e0b';
    }
    return row.half === 1 ? '#3b82f6' : '#60a5fa';
  };

  return (
    <section
      aria-label="Match pacing and fade"
      className="surface-card rounded-2xl p-4 sm:p-6 space-y-4"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Match Pacing &amp; Fade
          </h2>
          <p className="text-xs text-slate-200">
            5-minute pacing blocks, 1st vs 2nd half drop-off, and peak match demand
          </p>
        </div>

        <span
          className={`inline-flex items-center gap-1.5 rounded-full border px-2.5 py-1 text-xs font-semibold ${severityMeta.badgeClass}`}
        >
          {pacing.fadeSeverity === 'strong_finish' ? (
            <TrendingUp className="h-3.5 w-3.5" />
          ) : pacing.fadeSeverity === 'heavy_fade' ||
            pacing.fadeSeverity === 'moderate_fade' ? (
            <TrendingDown className="h-3.5 w-3.5" />
          ) : (
            <Gauge className="h-3.5 w-3.5" />
          )}
          <span>{severityMeta.label}</span>
        </span>
      </div>

      {/* Verdict callout */}
      <div
        className={`surface-well rounded-xl border ${severityMeta.calloutBorder} px-4 py-3 text-xs sm:text-sm leading-relaxed text-slate-100`}
      >
        {pacing.verdict}
      </div>

      {/* 3-Card Split & Peak Summary */}
      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* 1st vs 2nd Half */}
        <div className="surface-well rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            <span>1st vs 2nd Half</span>
            {pacing.workRateChangePct != null && (
              <span
                className={`telemetry-num font-mono ${
                  pacing.workRateChangePct >= 5
                    ? 'text-emerald-300'
                    : pacing.workRateChangePct <= -10
                    ? 'text-amber-300'
                    : 'text-sky-300'
                }`}
              >
                {formatSigned(pacing.workRateChangePct, '%')}
              </span>
            )}
          </div>

          {hasGpsPace ? (
            <>
              <p className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
                {pacing.firstHalf.workRateMPerMin} → {pacing.secondHalf.workRateMPerMin}{' '}
                <span className="text-xs font-normal text-slate-300">m/min</span>
              </p>
              <p className="text-[11px] text-slate-200 telemetry-num">
                Fast: {pacing.firstHalf.highIntensityM}m → {pacing.secondHalf.highIntensityM}m · Sprints:{' '}
                {pacing.firstHalf.sprintBursts} → {pacing.secondHalf.sprintBursts}
              </p>
              {pacing.firstHalf.avgHr != null && pacing.secondHalf.avgHr != null && (
                <p className="text-[11px] text-slate-300 telemetry-num">
                  HR: {pacing.firstHalf.avgHr} → {pacing.secondHalf.avgHr} bpm
                </p>
              )}
            </>
          ) : (
            <>
              <p className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
                {pacing.firstHalf.avgHr ?? '—'} → {pacing.secondHalf.avgHr ?? '—'}{' '}
                <span className="text-xs font-normal text-slate-300">bpm</span>
              </p>
              <p className="text-[11px] text-slate-200 telemetry-num">
                Halves: {Math.round(pacing.firstHalf.durationSec / 60)}m /{' '}
                {Math.round(pacing.secondHalf.durationSec / 60)}m (indoor HR-only)
              </p>
            </>
          )}
        </div>

        {/* Peak 5-Min Spell */}
        <div className="surface-well rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            <span className="inline-flex items-center gap-1">
              <Flame className="h-3.5 w-3.5 text-cyan-300" />
              Peak 5-Min Spell
            </span>
            {pacing.peak5Min ? (
              <span className="telemetry-num font-mono text-cyan-300">
                Mins {pacing.peak5Min.minuteStart}–{pacing.peak5Min.minuteEnd}
              </span>
            ) : peakHrBin ? (
              <span className="telemetry-num font-mono text-rose-300">
                Mins {peakHrBin.minuteStart}–{peakHrBin.minuteEnd}
              </span>
            ) : null}
          </div>

          {pacing.peak5Min ? (
            <>
              <p className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
                {pacing.peak5Min.workRateMPerMin}{' '}
                <span className="text-xs font-normal text-slate-300">m/min</span>
              </p>
              <p className="text-[11px] text-slate-200 telemetry-num">
                {pacing.peak5Min.distanceM} m · {pacing.peak5Min.highIntensityM} m &gt;15 ·{' '}
                {pacing.peak5Min.sprintBursts}{' '}
                {pacing.peak5Min.sprintBursts === 1 ? 'sprint' : 'sprints'}
              </p>
              {pacing.peak5Min.avgHr != null && (
                <p className="text-[11px] text-slate-300 telemetry-num">
                  Avg {pacing.peak5Min.avgHr} bpm during peak spell
                </p>
              )}
            </>
          ) : peakHrBin && peakHrBin.avgHr != null ? (
            <>
              <p className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
                {peakHrBin.avgHr}{' '}
                <span className="text-xs font-normal text-slate-300">bpm</span>
              </p>
              <p className="text-[11px] text-slate-200">
                Highest 5-minute cardiovascular spell
              </p>
            </>
          ) : (
            <p className="text-xs text-slate-200">
              No 5-minute peak window recorded.
            </p>
          )}
        </div>

        {/* Fade & Cardiac Drift */}
        <div className="surface-well rounded-xl p-3.5 space-y-1.5">
          <div className="flex items-center justify-between gap-2 text-[11px] font-semibold uppercase tracking-wider text-slate-200">
            <span>Fade &amp; Cardiac Drift</span>
          </div>

          <p className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
            {pacing.fadeStartMin != null
              ? `Min ${pacing.fadeStartMin}+`
              : hasGpsPace
              ? 'None detected'
              : 'No GPS speed'}
          </p>
          <p className="text-[11px] text-slate-200 telemetry-num">
            HR Drift:{' '}
            {pacing.hrDriftBpm != null
              ? `${formatSigned(pacing.hrDriftBpm, ' bpm')} (2nd half)`
              : 'No HR telemetry'}
          </p>
          <p className="text-[11px] text-slate-300 telemetry-num">
            Efficiency (pace/bpm):{' '}
            {pacing.efficiencyChangePct != null
              ? formatSigned(pacing.efficiencyChangePct, '%')
              : '—'}
          </p>
        </div>
      </div>

      {/* 5-Minute Timeline Chart */}
      <div className="space-y-2.5">
        <div className="h-64 w-full">
          {!isClient ? (
            <div className="h-full w-full animate-pulse rounded-xl bg-[#0a101b]" />
          ) : !hasGpsPace && !hasHrBins ? (
            <div className="surface-well flex h-full items-center justify-center rounded-xl px-4 text-center text-xs text-slate-200">
              No per-minute pacing or heart rate samples available for charting.
            </div>
          ) : hasGpsPace ? (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={chartRows}
                margin={{ top: 12, right: hasHrBins ? 8 : 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(203, 213, 225, 0.18)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#cbd5e1"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="pace"
                  orientation="left"
                  width={54}
                  stroke="#cbd5e1"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit=" m/m"
                />
                {hasHrBins && (
                  <YAxis
                    yAxisId="hr"
                    orientation="right"
                    width={46}
                    domain={['dataMin - 10', 'dataMax + 5']}
                    stroke="#fda4af"
                    fontSize={11}
                    tickLine={false}
                    axisLine={false}
                    unit=" bpm"
                  />
                )}
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  content={<PacingTooltip hasGpsPace={hasGpsPace} />}
                />
                {pacing.firstHalf.workRateMPerMin > 0 && (
                  <ReferenceLine
                    yAxisId="pace"
                    y={pacing.firstHalf.workRateMPerMin}
                    stroke="#94a3b8"
                    strokeDasharray="4 4"
                    label={{
                      value: '1H avg',
                      position: 'insideTopRight',
                      fill: '#cbd5e1',
                      fontSize: 10,
                    }}
                  />
                )}
                {halftimeLabel && (
                  <ReferenceLine
                    yAxisId="pace"
                    x={halftimeLabel}
                    stroke="rgba(226, 232, 240, 0.55)"
                    strokeDasharray="3 3"
                    label={{
                      value: 'HT',
                      position: 'top',
                      fill: '#e2e8f0',
                      fontSize: 10,
                    }}
                  />
                )}
                <Bar
                  yAxisId="pace"
                  dataKey="workRateMPerMin"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                >
                  {chartRows.map((row) => (
                    <Cell key={row.label} fill={getBarFill(row)} />
                  ))}
                </Bar>
                {hasHrBins && (
                  <Line
                    yAxisId="hr"
                    type="monotone"
                    dataKey="avgHr"
                    stroke="#fb7185"
                    strokeWidth={2.2}
                    dot={{ r: 2.5, fill: '#fb7185' }}
                    activeDot={{ r: 4.5 }}
                    connectNulls
                  />
                )}
              </ComposedChart>
            </ResponsiveContainer>
          ) : (
            <ResponsiveContainer width="100%" height="100%" minWidth={0}>
              <ComposedChart
                data={chartRows}
                margin={{ top: 12, right: 12, left: 0, bottom: 0 }}
              >
                <CartesianGrid
                  strokeDasharray="3 3"
                  stroke="rgba(203, 213, 225, 0.18)"
                  vertical={false}
                />
                <XAxis
                  dataKey="label"
                  stroke="#cbd5e1"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                />
                <YAxis
                  yAxisId="hr"
                  orientation="left"
                  width={54}
                  domain={['dataMin - 10', 'dataMax + 5']}
                  stroke="#fda4af"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  unit=" bpm"
                />
                <Tooltip
                  cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                  content={<PacingTooltip hasGpsPace={false} />}
                />
                {halftimeLabel && (
                  <ReferenceLine
                    yAxisId="hr"
                    x={halftimeLabel}
                    stroke="rgba(226, 232, 240, 0.55)"
                    strokeDasharray="3 3"
                    label={{
                      value: 'HT',
                      position: 'top',
                      fill: '#e2e8f0',
                      fontSize: 10,
                    }}
                  />
                )}
                <Bar
                  yAxisId="hr"
                  dataKey="avgHr"
                  fill="#fb7185"
                  radius={[4, 4, 0, 0]}
                  maxBarSize={36}
                />
              </ComposedChart>
            </ResponsiveContainer>
          )}
        </div>

        {/* Chart legend */}
        {hasGpsPace ? (
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#3b82f6]" />
              1st half pace
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#60a5fa]" />
              2nd half pace
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#22d3ee]" />
              Peak 5-min spell
            </span>
            {pacing.fadeStartMin != null && (
              <span className="inline-flex items-center gap-1.5">
                <span
                  className={`h-2.5 w-2.5 rounded-sm ${
                    pacing.fadeSeverity === 'heavy_fade'
                      ? 'bg-[#ef4444]'
                      : 'bg-[#f59e0b]'
                  }`}
                />
                Fade block (≥15% below 1H avg)
              </span>
            )}
            {hasHrBins && (
              <span className="inline-flex items-center gap-1.5">
                <span className="h-0.5 w-4 rounded-full bg-[#fb7185]" />
                Avg HR (bpm)
              </span>
            )}
          </div>
        ) : hasHrBins ? (
          <div className="flex flex-wrap items-center gap-4 text-[11px] text-slate-200">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-sm bg-[#fb7185]" />
              5-minute avg HR (bpm)
            </span>
            <span className="text-slate-300">HT = Halftime midpoint</span>
          </div>
        ) : null}
      </div>
    </section>
  );
}
