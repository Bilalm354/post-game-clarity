'use client';

import { Activity, Clock, Gauge, HeartPulse } from 'lucide-react';
import type { AcwrStatus, OverviewKpis } from '@/lib/types';

interface KpiStripProps {
  kpis: OverviewKpis;
}

const LOAD_STATUS_DISPLAY: Record<
  AcwrStatus,
  {
    headline: string;
    badge: string;
    subtitle: string;
    bg: string;
    text: string;
    border: string;
  }
> = {
  sweet_spot: {
    headline: 'Balanced',
    badge: 'Good zone',
    subtitle: 'Recent week matches your 4-week pace',
    bg: 'bg-emerald-500/20',
    text: 'text-emerald-200',
    border: 'border-emerald-400/50',
  },
  low: {
    headline: 'Easy Week',
    badge: 'Fresh',
    subtitle: 'Lighter than your usual 4-week pace',
    bg: 'bg-sky-500/20',
    text: 'text-sky-200',
    border: 'border-sky-400/50',
  },
  spike: {
    headline: 'Heavy Week',
    badge: 'Step up',
    subtitle: 'Busier than your 4-week average — watch recovery',
    bg: 'bg-amber-500/20',
    text: 'text-amber-200',
    border: 'border-amber-400/50',
  },
  high_risk: {
    headline: 'Very Heavy',
    badge: 'Rest up',
    subtitle: 'Much busier than usual — prioritize rest',
    bg: 'bg-red-500/20',
    text: 'text-red-200',
    border: 'border-red-400/50',
  },
  insufficient: {
    headline: 'No Baseline',
    badge: 'Pending',
    subtitle: 'Play 2–3 games to track weekly load',
    bg: 'bg-slate-600/30',
    text: 'text-slate-100',
    border: 'border-slate-300/40',
  },
};

export function KpiStrip({ kpis }: KpiStripProps) {
  const loadInfo = kpis.acwr.lowBaseline
    ? {
        headline: 'Light Month',
        badge: 'Building up',
        subtitle: `Only ${kpis.acwr.chronicMatchCount} ${
          kpis.acwr.chronicMatchCount === 1 ? 'game' : 'games'
        } in 4 weeks`,
        bg: 'bg-sky-500/20',
        text: 'text-sky-200',
        border: 'border-sky-400/50',
      }
    : LOAD_STATUS_DISPLAY[kpis.acwr.status];

  return (
    <section
      aria-label="Overview stats"
      className="grid grid-cols-2 gap-3 lg:grid-cols-4 lg:gap-4"
    >
      {/* 1. Distance (4 weeks) */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Distance (4 weeks)
          </span>
          <Gauge className="h-4 w-4 text-sky-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {kpis.distance28dKm.toFixed(1)}
            <span className="ml-1 text-sm font-normal text-slate-200">km</span>
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {kpis.distance7dKm.toFixed(1)} km in the last 7 days
        </p>
      </div>

      {/* 2. Time on Pitch (4 weeks) */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Time on Pitch (4 weeks)
          </span>
          <Clock className="h-4 w-4 text-blue-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-baseline gap-2 flex-wrap">
          <span className="telemetry-num font-mono text-2xl sm:text-3xl font-semibold tracking-tight text-white">
            {kpis.minutes28d}
            <span className="ml-1 text-sm font-normal text-slate-200">min</span>
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {kpis.matchCount28d} {kpis.matchCount28d === 1 ? 'game' : 'games'} played ({kpis.minutes7d}m this week)
        </p>
      </div>

      {/* 3. Average Heart Rate */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Average Heart Rate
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
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {kpis.peakHr != null
            ? `Peak ${kpis.peakHr} bpm across your matches`
            : 'Heart rate not recorded'}
        </p>
      </div>

      {/* 4. Match Load */}
      <div className="surface-card rounded-2xl p-4 sm:p-5">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-semibold uppercase tracking-wider text-slate-200">
            Match Load
          </span>
          <Activity className="h-4 w-4 text-emerald-300 shrink-0" />
        </div>
        <div className="mt-2.5 flex items-center gap-2.5 flex-wrap">
          <span className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
            {loadInfo.headline}
          </span>
          <span
            className={`inline-flex items-center rounded-full border px-2 py-0.5 text-[11px] font-semibold ${loadInfo.bg} ${loadInfo.text} ${loadInfo.border}`}
          >
            {loadInfo.badge}
          </span>
        </div>
        <p className="mt-2 text-xs text-slate-200 telemetry-num">
          {loadInfo.subtitle}
        </p>
      </div>
    </section>
  );
}
