'use client';

import Link from 'next/link';
import { Trophy } from 'lucide-react';
import {
  computeFormatPersonalBests,
  type PersonalBestEntry,
} from '@/lib/benchmarks';
import type { FormatFilter, MatchRecord } from '@/lib/types';

interface PersonalBestsBarProps {
  matches: MatchRecord[];
  activeFormat: FormatFilter;
}

function formatShortDate(iso: string): string {
  const d = new Date(iso);
  if (!Number.isFinite(d.getTime())) return '';
  return d.toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
    timeZone: 'UTC',
  });
}

function PbTile({
  label,
  entry,
  formattedValue,
}: {
  label: string;
  entry: PersonalBestEntry | null;
  formattedValue: string | null;
}) {
  return (
    <div className="surface-well rounded-xl p-3">
      <span className="block text-[10px] font-semibold uppercase tracking-wider text-slate-300">
        {label}
      </span>
      {entry && formattedValue ? (
        <Link
          href={`/matches/${encodeURIComponent(entry.matchId)}`}
          className="mt-1 block group"
        >
          <span className="block telemetry-num font-mono text-sm sm:text-base font-semibold text-white group-hover:text-sky-300 transition-colors">
            {formattedValue}
          </span>
          <span className="block text-[10px] text-slate-300 group-hover:text-sky-200">
            {formatShortDate(entry.dateIso)}
          </span>
        </Link>
      ) : (
        <span className="mt-1 block telemetry-num font-mono text-sm font-semibold text-slate-400">
          -
        </span>
      )}
    </div>
  );
}

export function PersonalBestsBar({
  matches,
  activeFormat,
}: PersonalBestsBarProps) {
  const allFormatBests = computeFormatPersonalBests(matches).filter(
    (item) => activeFormat === 'all' || item.format === activeFormat
  );

  if (allFormatBests.length === 0) return null;

  return (
    <section
      aria-label="Personal bests and record"
      className="surface-card rounded-2xl p-4 sm:p-5 space-y-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Trophy className="h-4 w-4 text-amber-300" />
          <h2 className="text-base font-semibold text-white">
            Personal Bests &amp; Record
          </h2>
        </div>
        <p className="text-xs text-slate-300">
          Tap any personal best to inspect that match
        </p>
      </div>

      <div className="space-y-4">
        {allFormatBests.map((row) => {
          const hasRecord =
            row.record.wins + row.record.draws + row.record.losses > 0;
          const hasOutput = row.record.goals > 0 || row.record.assists > 0;

          return (
            <div key={row.format} className="space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="rounded-full border border-sky-400/40 bg-sky-500/15 px-2.5 py-0.5 text-xs font-semibold text-sky-200">
                    {row.format}
                  </span>
                  <span className="text-xs text-slate-300 telemetry-num">
                    {row.matchCount} {row.matchCount === 1 ? 'match' : 'matches'}
                  </span>
                </div>

                {(hasRecord || hasOutput) && (
                  <div className="flex flex-wrap items-center gap-2 text-xs telemetry-num font-mono">
                    {hasRecord && (
                      <span className="rounded-md border border-slate-300/25 bg-[#0a101b] px-2 py-0.5 text-slate-100">
                        {`${row.record.wins}W-${row.record.draws}D-${row.record.losses}L`}
                      </span>
                    )}
                    {hasOutput && (
                      <span className="rounded-md border border-emerald-400/35 bg-emerald-500/15 px-2 py-0.5 text-emerald-200">
                        {`${row.record.goals}G ${row.record.assists}A`}
                      </span>
                    )}
                  </div>
                )}
              </div>

              <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3 lg:grid-cols-6">
                <PbTile
                  label="Work Rate"
                  entry={row.workRateMPerMin}
                  formattedValue={
                    row.workRateMPerMin
                      ? `${row.workRateMPerMin.value} m/min`
                      : null
                  }
                />
                <PbTile
                  label="Top Speed"
                  entry={row.maxSpeedKmh}
                  formattedValue={
                    row.maxSpeedKmh ? `${row.maxSpeedKmh.value} km/h` : null
                  }
                />
                <PbTile
                  label="Fast Run"
                  entry={row.highIntensityDistanceM}
                  formattedValue={
                    row.highIntensityDistanceM
                      ? `${row.highIntensityDistanceM.value} m`
                      : null
                  }
                />
                <PbTile
                  label="Sprints"
                  entry={row.sprintBursts}
                  formattedValue={
                    row.sprintBursts ? `${row.sprintBursts.value}` : null
                  }
                />
                <PbTile
                  label="Peak 5m"
                  entry={row.peak5MinWorkRate}
                  formattedValue={
                    row.peak5MinWorkRate
                      ? `${row.peak5MinWorkRate.value} m/min`
                      : null
                  }
                />
                <PbTile
                  label="Distance"
                  entry={row.distanceKm}
                  formattedValue={
                    row.distanceKm
                      ? `${row.distanceKm.value.toFixed(2)} km`
                      : null
                  }
                />
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
