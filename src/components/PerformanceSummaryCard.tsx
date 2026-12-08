'use client';

import { Activity, CalendarDays, HelpCircle, Info, TrendingUp } from 'lucide-react';
import type { InsightTone, PerformanceSummary } from '@/lib/insights';

interface PerformanceSummaryCardProps {
  summary: PerformanceSummary;
  guideOpen: boolean;
  onToggleGuide: () => void;
}

const TONE_BADGE_STYLES: Record<InsightTone, string> = {
  emerald: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  sky: 'border-sky-400/50 bg-sky-500/20 text-sky-200',
  amber: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  red: 'border-red-400/50 bg-red-500/20 text-red-200',
  slate: 'border-slate-300/35 bg-slate-600/25 text-slate-100',
};

export function PerformanceSummaryCard({
  summary,
  guideOpen,
  onToggleGuide,
}: PerformanceSummaryCardProps) {
  return (
    <section
      aria-label="Plain-English performance summary"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-white">
            Your Football Snapshot
          </h2>
          <p className="mt-0.5 text-xs sm:text-sm text-slate-200">
            {summary.headline}
          </p>
        </div>

        <button
          type="button"
          onClick={onToggleGuide}
          className={`inline-flex shrink-0 items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
            guideOpen
              ? 'border-sky-400/60 bg-sky-500/20 text-white'
              : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-sky-400/50 hover:text-white'
          }`}
        >
          <HelpCircle className="h-3.5 w-3.5 text-sky-300" />
          <span>{guideOpen ? 'Hide Guide' : 'How to read this'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-3">
        {/* 1. How Often You Play */}
        <div className="surface-well rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <CalendarDays className="h-3.5 w-3.5 text-sky-300" />
              {summary.rhythm.title}
            </span>
            <span className="telemetry-num rounded-full border border-sky-400/45 bg-sky-500/20 px-2 py-0.5 font-mono text-[11px] font-semibold text-sky-200">
              {summary.rhythm.badge}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-100">
            {summary.rhythm.summary}
          </p>
        </div>

        {/* 2. Trends & Workload */}
        <div className="surface-well rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <TrendingUp className="h-3.5 w-3.5 text-blue-300" />
              {summary.trends.title}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                TONE_BADGE_STYLES[summary.trends.tone]
              }`}
            >
              {summary.trends.badge}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-100">
            {summary.trends.summary}
          </p>
        </div>

        {/* 3. Fitness Adaptation */}
        <div className="surface-well rounded-xl p-3.5 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-slate-200">
              <Activity className="h-3.5 w-3.5 text-emerald-300" />
              {summary.fitness.title}
            </span>
            <span
              className={`rounded-full border px-2 py-0.5 text-[11px] font-semibold ${
                TONE_BADGE_STYLES[summary.fitness.tone]
              }`}
            >
              {summary.fitness.badge}
            </span>
          </div>
          <p className="text-xs leading-relaxed text-slate-100">
            {summary.fitness.summary}
          </p>
        </div>
      </div>

      <div className="flex items-start gap-2 rounded-xl border border-slate-300/20 bg-[#0a101b] px-3.5 py-2.5 text-xs text-slate-200">
        <Info className="mt-0.5 h-3.5 w-3.5 shrink-0 text-sky-300" />
        <p className="leading-relaxed">{summary.formatRuleSummary}</p>
      </div>
    </section>
  );
}
