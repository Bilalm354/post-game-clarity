'use client';

import Link from 'next/link';
import { useState } from 'react';
import { ChevronRight, MapPinOff, SlidersHorizontal, Trash2 } from 'lucide-react';
import { MATCH_FORMATS } from '@/lib/constants';
import type { MatchFormat, MatchRecord } from '@/lib/types';
import { DiaryPills } from './DiaryPills';

interface MatchLogProps {
  matches: MatchRecord[];
  onFormatChange: (id: string, format: MatchFormat) => void;
  onRequestDelete?: (match: MatchRecord) => void;
  limit?: number;
  title?: string;
  onViewAll?: () => void;
  totalCount?: number;
}

function formatDuration(seconds: number): string {
  const mins = Math.round(seconds / 60);
  return `${mins} min`;
}

function formatDateLabel(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '—';
  return d.toLocaleDateString('en-US', {
    weekday: 'short',
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

export function MatchLog({
  matches,
  onFormatChange,
  onRequestDelete,
  limit,
  title = 'Match Log',
  onViewAll,
  totalCount,
}: MatchLogProps) {
  const [showExtraStats, setShowExtraStats] = useState(false);

  const sorted = [...matches].sort(
    (a, b) =>
      new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
  );

  const isPreview = limit != null;
  const visibleMatches = isPreview ? sorted.slice(0, limit) : sorted;
  const displayExtra = !isPreview && showExtraStats;

  return (
    <section aria-label={title} className="surface-card rounded-2xl overflow-hidden">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-300/20 px-4 py-4 sm:px-6">
        <div>
          <h2 className="text-base font-semibold text-white">{title}</h2>
          <p className="text-xs text-slate-200">
            {isPreview
              ? 'Your newest sessions — tap any match for pitch map & notes'
              : 'Change format anytime via dropdown · Tap any match for pitch map & notes'}
          </p>
        </div>

        <div className="flex items-center gap-2">
          {!isPreview && sorted.length > 0 && (
            <button
              type="button"
              onClick={() => setShowExtraStats((prev) => !prev)}
              className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                showExtraStats
                  ? 'border-sky-400/55 bg-sky-500/20 text-white'
                  : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-sky-400/50 hover:text-white'
              }`}
            >
              <SlidersHorizontal className="h-3.5 w-3.5 text-sky-300" />
              <span>{showExtraStats ? 'Hide extra stats' : 'Show extra stats'}</span>
            </button>
          )}
          <span className="telemetry-num rounded-full border border-slate-300/30 bg-[#0a101b] px-3 py-1 font-mono text-xs font-medium text-slate-100">
            {sorted.length} {sorted.length === 1 ? 'match' : 'matches'}
          </span>
        </div>
      </div>

      {visibleMatches.length === 0 ? (
        <div className="px-6 py-12 text-center text-sm text-slate-200">
          No matches match the current format filter.
        </div>
      ) : (
        <>
          {/* Mobile card list (< md) */}
          <div className="divide-y divide-slate-300/20 md:hidden">
            {visibleMatches.map((m) => (
              <div key={m.id} className="p-4 space-y-3">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-xs font-medium text-slate-200">
                        {formatDateLabel(m.startTime)}
                      </span>
                      {!m.hasGps && (
                        <span className="inline-flex items-center gap-1 rounded-md border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                          <MapPinOff className="h-2.5 w-2.5" />
                          Indoor
                        </span>
                      )}
                      {m.source === 'sample' && (
                        <span className="rounded-md border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                          Sample
                        </span>
                      )}
                    </div>
                    <Link
                      href={`/matches/${encodeURIComponent(m.id)}`}
                      className="mt-0.5 block truncate text-sm font-semibold text-white hover:text-sky-300"
                    >
                      {m.title}
                    </Link>
                    <div className="mt-1.5">
                      <DiaryPills checkIn={m.checkIn} compact />
                    </div>
                  </div>

                  <div className="flex shrink-0 flex-col items-end gap-1">
                    <select
                      aria-label={`Format for ${m.title}`}
                      value={m.format}
                      onClick={(e) => e.stopPropagation()}
                      onChange={(e) =>
                        onFormatChange(m.id, e.target.value as MatchFormat)
                      }
                      className="shrink-0 rounded-lg border border-slate-300/35 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-white focus:border-blue-400 focus:outline-none"
                    >
                      {MATCH_FORMATS.map((fmt) => (
                        <option key={fmt} value={fmt}>
                          {fmt}
                        </option>
                      ))}
                    </select>
                    {m.pitchFootprint && (
                      <span className="telemetry-num font-mono text-[10px] text-slate-300">
                        {m.pitchFootprint.lengthM}×{m.pitchFootprint.widthM}m
                      </span>
                    )}
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 rounded-xl border border-slate-300/20 bg-[#0a101b] p-2.5 text-xs telemetry-num font-mono">
                  <div>
                    <span className="block font-sans text-[10px] text-slate-200">
                      Time
                    </span>
                    <span className="font-semibold text-white">
                      {formatDuration(m.durationSec)}
                    </span>
                  </div>
                  <div>
                    <span className="block font-sans text-[10px] text-slate-200">
                      Distance
                    </span>
                    <span className="font-semibold text-white">
                      {m.distanceM > 0
                        ? `${(m.distanceM / 1000).toFixed(2)} km`
                        : '—'}
                    </span>
                  </div>
                  <div>
                    <span className="block font-sans text-[10px] text-slate-200">
                      Avg HR
                    </span>
                    <span className="font-semibold text-white">
                      {m.avgHr != null ? `${m.avgHr} bpm` : '—'}
                    </span>
                  </div>

                  {displayExtra && (
                    <>
                      <div>
                        <span className="block font-sans text-[10px] text-slate-200">
                          Fast Running
                        </span>
                        <span className="text-slate-100">
                          {m.hasGps ? `${Math.round(m.highIntensityDistanceM)}m · ${m.sprintBursts}` : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-[10px] text-slate-200">
                          Pace
                        </span>
                        <span className="text-slate-100">
                          {m.workRateMPerMin > 0
                            ? `${m.workRateMPerMin.toFixed(0)} m/m`
                            : '—'}
                        </span>
                      </div>
                      <div>
                        <span className="block font-sans text-[10px] text-slate-200">
                          Effort (TRIMP)
                        </span>
                        <span className="font-semibold text-sky-300">
                          {m.trimp}
                          {m.trimpEstimated ? ' est.' : ''}
                        </span>
                      </div>
                    </>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2 text-[11px] text-slate-200 telemetry-num">
                    {m.checkIn.rpe != null && (
                      <span className="rounded-md border border-slate-300/25 bg-slate-800 px-2 py-0.5 text-white">
                        Felt {m.checkIn.rpe}/10
                      </span>
                    )}
                    {m.checkIn.legFreshness != null && (
                      <span className="rounded-md border border-slate-300/25 bg-slate-800 px-2 py-0.5 text-white">
                        Legs {m.checkIn.legFreshness}/5
                      </span>
                    )}
                  </div>

                  <div className="flex items-center gap-2">
                    {onRequestDelete && (
                      <button
                        type="button"
                        onClick={() => onRequestDelete(m)}
                        aria-label={`Remove ${m.title}`}
                        title="Remove match"
                        className="inline-flex items-center rounded-lg border border-red-400/35 bg-[#0a101b] p-1.5 text-red-300 transition-colors hover:border-red-300/60 hover:bg-red-500/20 hover:text-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    )}
                    <Link
                      href={`/matches/${encodeURIComponent(m.id)}`}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 hover:text-sky-200"
                    >
                      <span>Open</span>
                      <ChevronRight className="h-3.5 w-3.5" />
                    </Link>
                  </div>
                </div>
              </div>
            ))}
          </div>

          {/* Desktop table (md+) */}
          <div className="hidden overflow-x-auto md:block">
            <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-slate-300/25 bg-[#0a101b] text-[11px] font-semibold uppercase tracking-wider text-slate-200">
                  <th className="px-5 py-3">Match &amp; Date</th>
                  <th className="px-4 py-3">Format</th>
                  <th className="px-4 py-3 text-right">Time</th>
                  <th className="px-4 py-3 text-right">Distance</th>
                  <th className="px-4 py-3 text-right">Avg HR</th>
                  {displayExtra && (
                    <>
                      <th className="px-4 py-3 text-right">Fast Running</th>
                      <th className="px-4 py-3 text-right">Pace</th>
                      <th className="px-4 py-3 text-right">Effort (TRIMP)</th>
                      <th className="px-4 py-3">Check-In</th>
                    </>
                  )}
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-300/20">
                {visibleMatches.map((m) => (
                  <tr
                    key={m.id}
                    className="transition-colors hover:bg-slate-800/50"
                  >
                    <td className="px-5 py-3.5">
                      <div className="flex flex-col">
                        <Link
                          href={`/matches/${encodeURIComponent(m.id)}`}
                          className="font-semibold text-white hover:text-sky-300"
                        >
                          {m.title}
                        </Link>
                        <div className="mt-0.5 flex items-center gap-2 text-xs text-slate-200">
                          <span>{formatDateLabel(m.startTime)}</span>
                          {!m.hasGps && (
                            <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-medium text-amber-200">
                              <MapPinOff className="h-2.5 w-2.5" />
                              Indoor
                            </span>
                          )}
                          {m.source === 'sample' && (
                            <span className="rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[10px] font-semibold text-amber-200">
                              Sample
                            </span>
                          )}
                        </div>
                        <div className="mt-1">
                          <DiaryPills checkIn={m.checkIn} compact />
                        </div>
                      </div>
                    </td>

                    <td className="px-4 py-3.5">
                      <div className="flex flex-col items-start gap-1">
                        <select
                          aria-label={`Format for ${m.title}`}
                          value={m.format}
                          onChange={(e) =>
                            onFormatChange(m.id, e.target.value as MatchFormat)
                          }
                          className="rounded-lg border border-slate-300/35 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-white transition-colors hover:border-slate-200/55 focus:border-blue-400 focus:outline-none"
                        >
                          {MATCH_FORMATS.map((fmt) => (
                            <option key={fmt} value={fmt}>
                              {fmt}
                            </option>
                          ))}
                        </select>
                        {m.pitchFootprint && (
                          <span className="telemetry-num font-mono text-[10px] text-slate-300">
                            {m.pitchFootprint.lengthM}×{m.pitchFootprint.widthM}m
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="px-4 py-3.5 text-right telemetry-num font-mono text-white">
                      {formatDuration(m.durationSec)}
                    </td>

                    <td className="px-4 py-3.5 text-right telemetry-num font-mono text-white">
                      {m.distanceM > 0
                        ? `${(m.distanceM / 1000).toFixed(2)} km`
                        : '—'}
                    </td>

                    <td className="px-4 py-3.5 text-right telemetry-num font-mono text-white">
                      {m.avgHr != null ? `${m.avgHr} bpm` : '—'}
                    </td>

                    {displayExtra && (
                      <>
                        <td className="px-4 py-3.5 text-right telemetry-num font-mono text-slate-100">
                          {m.distanceM > 0
                            ? `${(m.highIntensityDistanceM / 1000).toFixed(2)} km · ${m.sprintBursts} ${
                                m.sprintBursts === 1 ? 'sprint' : 'sprints'
                              }`
                            : '—'}
                        </td>

                        <td className="px-4 py-3.5 text-right telemetry-num font-mono text-white">
                          {m.workRateMPerMin > 0
                            ? `${m.workRateMPerMin.toFixed(1)} m/min`
                            : '—'}
                        </td>

                        <td className="px-4 py-3.5 text-right telemetry-num font-mono">
                          <span className="font-semibold text-sky-300">
                            {m.trimp}
                          </span>
                          {m.trimpEstimated && (
                            <span className="ml-1 rounded bg-slate-800 px-1 py-0.5 text-[10px] text-slate-200">
                              est
                            </span>
                          )}
                        </td>

                        <td className="px-4 py-3.5">
                          <div className="flex items-center gap-1.5 text-[11px] telemetry-num">
                            {m.checkIn.rpe != null ? (
                              <span className="rounded border border-slate-300/25 bg-slate-800 px-1.5 py-0.5 text-white">
                                Felt {m.checkIn.rpe}
                              </span>
                            ) : (
                              <span className="text-slate-300">—</span>
                            )}
                            {m.checkIn.legFreshness != null && (
                              <span className="rounded border border-slate-300/25 bg-slate-800 px-1.5 py-0.5 text-slate-100">
                                Legs {m.checkIn.legFreshness}/5
                              </span>
                            )}
                          </div>
                        </td>
                      </>
                    )}

                    <td className="px-4 py-3.5 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <Link
                          href={`/matches/${encodeURIComponent(m.id)}`}
                          className="inline-flex items-center gap-1 rounded-lg border border-sky-400/40 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-sky-300 transition-colors hover:border-sky-300 hover:text-sky-200"
                        >
                          <span>Open</span>
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                        {onRequestDelete && (
                          <button
                            type="button"
                            onClick={() => onRequestDelete(m)}
                            aria-label={`Remove ${m.title}`}
                            title="Remove match"
                            className="inline-flex items-center rounded-lg border border-red-400/35 bg-[#0a101b] p-1.5 text-red-300 transition-colors hover:border-red-300/60 hover:bg-red-500/20 hover:text-red-200"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          {isPreview && onViewAll && sorted.length > limit && (
            <div className="border-t border-slate-300/20 px-4 py-3 text-center sm:px-6">
              <button
                type="button"
                onClick={onViewAll}
                className="inline-flex items-center gap-1 text-xs font-semibold text-sky-300 transition-colors hover:text-sky-200"
              >
                <span>View all {totalCount ?? sorted.length} matches</span>
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          )}
        </>
      )}
    </section>
  );
}
