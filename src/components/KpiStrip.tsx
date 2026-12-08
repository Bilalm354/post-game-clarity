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
    bg: 'bg-emerald-500/15',
    text: 'text-emerald-300',
    border: 'border-emerald-500/30',
  },
  spike: {
    bg: 'bg-amber-500/15',
    text: 'text-amber-300',
    border: 'border-amber-500/30',
  },
  high_risk: {
    bg: 'bg-red-500/15',
    text: 'text-red-300',
    border: 'border-red-500/30',
  },
  low: {
    bg: 'bg-sky-500/15',
    text: 'text-sky-300',
    border: 'border-sky-500/30',
  },
  insufficient: {
    bg: 'bg-slate-500/15',
    text: 'text-slate-300',
    border: 'border-slate-500/30',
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
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Distance (7d / 28d)
          </span>
          <Gauge className="h-4 w-4 text-sky-400 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
            {kpis.distance7dKm.toFixed(1)}
            <span className="ml-1 text-sm font-normal text-slate-400">km</span>
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-400">
            / {kpis.distance28dKm.toFixed(1)} km
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-400 telemetry-num">
          {kpis.highIntensityShare28dPct.toFixed(1)}% high-intensity (&gt;15 km/h)
        </p>
      </div>

      {/* 2. Match Minutes */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Match Time (7d / 28d)
          </span>
          <Clock className="h-4 w-4 text-blue-400 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
            {kpis.minutes7d}
            <span className="ml-1 text-sm font-normal text-slate-400">min</span>
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-400">
            / {kpis.minutes28d} min
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-400 telemetry-num">
          {kpis.matchCount28d} matches in 28d ·{' '}
          {kpis.avgWorkRateMPerMin > 0
            ? `${kpis.avgWorkRateMPerMin.toFixed(1)} m/min`
            : 'No GPS work rate'}
        </p>
      </div>

      {/* 3. Heart Rate */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            Avg / Peak HR
          </span>
          <HeartPulse className="h-4 w-4 text-rose-400 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
            {kpis.avgHr ?? '—'}
            {kpis.avgHr != null && (
              <span className="ml-1 text-sm font-normal text-slate-400">bpm</span>
            )}
          </span>
          <span className="telemetry-num font-mono text-xs sm:text-sm text-slate-400">
            / {kpis.peakHr != null ? `${kpis.peakHr} peak` : '—'}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-400 telemetry-num">
          HRmax ceiling: {kpis.effectiveMaxHr} bpm (RHR 55)
        </p>
      </div>

      {/* 4. TRIMP ACWR */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium uppercase tracking-wider text-slate-400">
            TRIMP ACWR
          </span>
          <Activity className="h-4 w-4 text-emerald-400 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-slate-100">
            {kpis.acwr.ratio != null ? kpis.acwr.ratio.toFixed(2) : '—'}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-medium ${badgeStyle.bg} ${badgeStyle.text} ${badgeStyle.border}`}
          >
            {kpis.acwr.label}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-400 telemetry-num">
          7d: {kpis.acwr.acuteLoad} · 28d avg: {kpis.acwr.chronicLoad}
          {kpis.acwr.anchoredToLatest ? ' (latest 28d)' : ''}
        </p>
      </div>
    </section>
  );
}
