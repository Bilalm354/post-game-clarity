'use client';

import { Activity, Clock, Gauge, HeartPulse } from 'lucide-react';
import type { AcwrStatus, OverviewKpis } from '@/lib/types';

interface KpiStripProps {
  kpis: OverviewKpis;
}

const ACWR_BADGE_STYLES: Record<
  AcwrStatus,
  { bg: string; text: string; border: string }
> = {
  sweet_spot: {
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-200',
    border: 'border-emerald-400/50',
  },
  spike: {
    bg: 'bg-amber-500/20',
    text: 'text-amber-200',
    border: 'border-amber-400/50',
  },
  high_risk: {
    bg: 'bg-red-500/20',
    text: 'text-red-200',
    border: 'border-red-400/50',
  },
  low: {
    bg: 'bg-sky-500/20',
    text: 'text-sky-200',
    border: 'border-sky-400/50',
  },
  insufficient: {
    bg: 'bg-slate-600/30',
    text: 'text-slate-100',
    border: 'border-slate-300/40',
  },
};

export function KpiStrip({ kpis }: KpiStripProps) {
  const badgeStyle = ACWR_BADGE_STYLES[kpis.acwr.status];

  return (
    <section
      aria-label="Overview KPIs"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
    >
      {/* 1. Distance (7d / 28d) */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Distance (7d / 28d)
          </span>
          <Gauge className="h-4 w-4 text-sky-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {kpis.distance7dKm.toFixed(1)}
            <span className="ml-1 text-sm font-normal text-slate-200">km</span>
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-200">
            / {kpis.distance28dKm.toFixed(1)} km
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {kpis.highIntensityShare28dPct.toFixed(1)}% fast running (&gt;15 km/h)
        </p>
      </div>

      {/* 2. Match Minutes */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Match Time (7d / 28d)
          </span>
          <Clock className="h-4 w-4 text-blue-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {kpis.minutes7d}
            <span className="ml-1 text-sm font-normal text-slate-200">min</span>
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-200">
            / {kpis.minutes28d} min
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {kpis.matchCount28d} {kpis.matchCount28d === 1 ? 'game' : 'games'} (28d) ·{' '}
          {kpis.avgWorkRateMPerMin > 0
            ? `${kpis.avgWorkRateMPerMin.toFixed(1)} m/min pace`
            : 'No GPS pace'}
        </p>
      </div>

      {/* 3. Heart Rate */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Avg / Peak HR
          </span>
          <HeartPulse className="h-4 w-4 text-rose-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {kpis.avgHr ?? '—'}
            {kpis.avgHr != null && (
              <span className="ml-1 text-sm font-normal text-slate-200">bpm</span>
            )}
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-200">
            / {kpis.peakHr != null ? `${kpis.peakHr} peak` : '—'}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          Max HR ceiling: {kpis.effectiveMaxHr} bpm (resting 55)
        </p>
      </div>

      {/* 4. Training Load (ACWR) */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Training Load (ACWR)
          </span>
          <Activity className="h-4 w-4 text-emerald-300 shrink-0" />
        </div>
        {kpis.acwr.lowBaseline ? (
          <>
            <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
              <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {kpis.acwr.ratio != null ? kpis.acwr.ratio.toFixed(2) : '—'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${ACWR_BADGE_STYLES.low.bg} ${ACWR_BADGE_STYLES.low.text} ${ACWR_BADGE_STYLES.low.border}`}
              >
                Light Baseline
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-200 telemetry-num">
              Only {kpis.acwr.chronicMatchCount}{' '}
              {kpis.acwr.chronicMatchCount === 1 ? 'game' : 'games'} in 28d — need 3+ games for load spike alerts
            </p>
          </>
        ) : (
          <>
            <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
              <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
                {kpis.acwr.ratio != null ? kpis.acwr.ratio.toFixed(2) : '—'}
              </span>
              <span
                className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
              >
                {kpis.acwr.label}
              </span>
            </div>
            <p className="mt-2 text-xs text-slate-200 telemetry-num">
              This wk {kpis.acwr.acuteLoad} vs 4-wk avg {kpis.acwr.chronicLoad} · 0.8–1.3 sweet spot
            </p>
          </>
        )}
      </div>
    </section>
  );
}
