'use client';

import Link from 'next/link';
import { ChevronRight } from 'lucide-react';
import type { BenchmarkTone, MatchBenchmark } from '@/lib/benchmarks';
import type { MatchRecord } from '@/lib/types';
import { DiaryPills } from './DiaryPills';

interface LatestMatchCardProps {
  match: MatchRecord;
  benchmark?: MatchBenchmark;
}

const CHIP_STYLES: Record<BenchmarkTone, string> = {
  emerald: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  sky: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  slate: 'border-slate-300/30 bg-slate-600/20 text-slate-200',
};

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '-';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function LatestMatchCard({ match, benchmark }: LatestMatchCardProps) {
  const hasCheckIn =
    match.checkIn.rpe != null || match.checkIn.legFreshness != null;

  const pacing = match.pacing;
  const pacingChangePct = pacing?.workRateChangePct;
  const pacingBadge =
    pacing && pacingChangePct != null
      ? pacing.fadeSeverity === 'strong_finish'
        ? {
            label: `Strong finish +${pacingChangePct}%`,
            cls: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
          }
        : pacing.fadeSeverity === 'heavy_fade' ||
          pacing.fadeSeverity === 'moderate_fade'
        ? {
            label:
              pacing.fadeStartMin != null
                ? `Faded min ${pacing.fadeStartMin} (${pacingChangePct}%)`
                : `2nd half ${pacingChangePct}%`,
            cls:
              pacing.fadeSeverity === 'heavy_fade'
                ? 'border-red-400/50 bg-red-500/20 text-red-200'
                : 'border-amber-400/50 bg-amber-500/20 text-amber-200',
          }
        : {
            label: 'Even pacing',
            cls: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
          }
      : null;

  const benchmarkChips = benchmark?.chips ?? [];

  return (
    <section
      aria-label="Latest match spotlight"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-3"
    >
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="font-semibold uppercase tracking-wider text-sky-300">
              Latest Match
            </span>
            <span className="text-slate-300">·</span>
            <span className="text-slate-200">{formatShortDate(match.startTime)}</span>
            <span className="rounded-full border border-slate-300/25 bg-[#0a101b] px-2 py-0.5 text-[11px] font-medium text-slate-100">
              {match.format}
            </span>
            {match.pitchFootprint && (
              <span className="telemetry-num rounded-full border border-slate-300/20 bg-[#0a101b] px-2 py-0.5 font-mono text-[11px] text-slate-200">
                {match.pitchFootprint.lengthM}×{match.pitchFootprint.widthM}m
              </span>
            )}
            {pacingBadge && (
              <span
                className={`telemetry-num rounded-full border px-2 py-0.5 text-[11px] font-semibold ${pacingBadge.cls}`}
              >
                {pacingBadge.label}
              </span>
            )}
            {match.source === 'sample' && (
              <span className="rounded-full border border-amber-400/45 bg-amber-500/20 px-2 py-0.5 text-[10px] font-semibold text-amber-200">
                Sample
              </span>
            )}
          </div>
          <Link
            href={`/matches/${encodeURIComponent(match.id)}`}
            className="mt-1 block truncate text-base font-semibold text-white hover:text-sky-300"
          >
            {match.title}
          </Link>

          <div className="mt-2 flex flex-wrap items-center gap-1.5">
            <DiaryPills checkIn={match.checkIn} />
            {benchmarkChips.map((chip) => (
              <span
                key={chip.label}
                className={`telemetry-num rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                  CHIP_STYLES[chip.tone]
                }`}
              >
                {chip.label}
              </span>
            ))}
          </div>
        </div>

        <Link
          href={`/matches/${encodeURIComponent(match.id)}`}
          className="inline-flex shrink-0 items-center gap-1 self-start rounded-lg border border-sky-400/40 bg-[#0a101b] px-3 py-1.5 text-xs font-medium text-sky-300 transition-colors hover:border-sky-300 hover:text-sky-200 sm:self-center"
        >
          <span>View Pacing, Map &amp; Notes</span>
          <ChevronRight className="h-3.5 w-3.5" />
        </Link>
      </div>

      <div className="grid grid-cols-2 gap-4 border-t border-slate-300/20 pt-3 sm:grid-cols-4">
        <div>
          <span className="block text-xs text-slate-200">Distance</span>
          <span className="mt-0.5 block telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
            {match.distanceM > 0
              ? `${(match.distanceM / 1000).toFixed(2)} km`
              : 'Indoor'}
          </span>
        </div>

        <div>
          <span className="block text-xs text-slate-200">Time</span>
          <span className="mt-0.5 block telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
            {Math.round(match.durationSec / 60)} min
          </span>
        </div>

        <div>
          <span className="block text-xs text-slate-200">Avg Heart Rate</span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
              {match.avgHr != null ? `${match.avgHr} bpm` : '-'}
            </span>
            {match.peakHr != null && (
              <span className="telemetry-num text-xs text-slate-200">
                (Peak {match.peakHr})
              </span>
            )}
          </div>
        </div>

        <div>
          <span className="block text-xs text-slate-200">Fast Running</span>
          <div className="mt-0.5 flex items-baseline gap-1.5">
            <span className="telemetry-num font-mono text-base sm:text-lg font-semibold text-white">
              {match.highIntensityDistanceM > 0
                ? `${Math.round(match.highIntensityDistanceM)} m`
                : '-'}
            </span>
            {match.hasGps && (
              <span className="telemetry-num text-xs text-slate-200">
                ({match.sprintBursts} sprints)
              </span>
            )}
          </div>
        </div>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-300/15 pt-2.5 text-xs text-slate-200">
        {hasCheckIn ? (
          <div className="flex flex-wrap items-center gap-2 telemetry-num">
            {match.checkIn.rpe != null && (
              <span>Felt {match.checkIn.rpe}/10</span>
            )}
            {match.checkIn.rpe != null && match.checkIn.legFreshness != null && (
              <span className="text-slate-400">·</span>
            )}
            {match.checkIn.legFreshness != null && (
              <span>Legs {match.checkIn.legFreshness}/5</span>
            )}
          </div>
        ) : (
          <span>No check-in yet: open match to log how your legs felt</span>
        )}
        {benchmark?.shiftHeadline && (
          <span className="text-slate-300">{benchmark.shiftHeadline}</span>
        )}
      </div>
    </section>
  );
}
