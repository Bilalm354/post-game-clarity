'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { computeWeeklyVolumeSeries } from '@/lib/acwr';
import type { MatchRecord } from '@/lib/types';
import { useIsClient } from '@/lib/useIsClient';

interface WeeklyVolumeChartProps {
  matches: MatchRecord[];
}

interface CustomTooltipPayloadItem {
  name?: string;
  value?: number;
  color?: string;
  payload?: {
    weekLabel: string;
    totalKm: number;
    steadyKm: number;
    highIntensityKm: number;
    matchCount: number;
  };
}

function WeeklyVolumeTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: CustomTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-400/20 bg-[#0c121c]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      <p className="font-semibold text-slate-100">
        Week of {row.weekLabel}{' '}
        <span className="font-normal text-slate-400">
          ({row.matchCount} {row.matchCount === 1 ? 'match' : 'matches'})
        </span>
      </p>
      <div className="mt-1.5 space-y-1 telemetry-num font-mono">
        <div className="flex items-center justify-between gap-4">
          <span className="text-sky-300">High-Intensity (&gt;15 km/h)</span>
          <span className="font-semibold text-slate-100">
            {row.highIntensityKm.toFixed(2)} km
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-blue-400">Steady (≤15 km/h)</span>
          <span className="font-semibold text-slate-100">
            {row.steadyKm.toFixed(2)} km
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-400/15 pt-1">
          <span className="text-slate-400">Total GPS</span>
          <span className="font-semibold text-white">
            {row.totalKm.toFixed(2)} km
          </span>
        </div>
      </div>
    </div>
  );
}

export function WeeklyVolumeChart({ matches }: WeeklyVolumeChartProps) {
  const isClient = useIsClient();
  const data = computeWeeklyVolumeSeries(matches);
  const hasAnyDistance = data.some((d) => d.totalKm > 0);

  return (
    <div className="surface-card flex flex-col rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-slate-100">
            Weekly Volume &amp; Intensity
          </h2>
          <p className="text-xs text-slate-400">
            Steady (≤15 km/h) vs High-Intensity (&gt;15 km/h) distance
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-300">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#2563eb]" />
            Steady
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#38bdf8]" />
            &gt;15 km/h
          </span>
        </div>
      </div>

      <div className="mt-4 h-60 w-full">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[#0c121c]" />
        ) : !hasAnyDistance ? (
          <div className="surface-well flex h-full items-center justify-center rounded-xl px-4 text-center text-xs text-slate-400">
            No GPS distance recorded in this filter yet. Indoor sessions appear in HR Zones &amp; Match Log.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: -16, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(148, 163, 184, 0.1)"
                vertical={false}
              />
              <XAxis
                dataKey="weekLabel"
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                stroke="#64748b"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                unit=" km"
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.06)' }}
                content={<WeeklyVolumeTooltip />}
              />
              <Bar
                dataKey="steadyKm"
                stackId="vol"
                fill="#2563eb"
                radius={[0, 0, 4, 4]}
                maxBarSize={44}
              />
              <Bar
                dataKey="highIntensityKm"
                stackId="vol"
                fill="#38bdf8"
                radius={[4, 4, 0, 0]}
                maxBarSize={44}
              />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
