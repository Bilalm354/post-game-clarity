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
    <div className="rounded-xl border border-slate-300/40 bg-[#080d16]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      <p className="font-semibold text-white">
        Week of {row.weekLabel}{' '}
        <span className="font-normal text-slate-200">
          ({row.matchCount} {row.matchCount === 1 ? 'match' : 'matches'})
        </span>
      </p>
      <div className="mt-1.5 space-y-1 telemetry-num font-mono">
        <div className="flex items-center justify-between gap-4">
          <span className="text-cyan-300">Fast Running (&gt;15 km/h)</span>
          <span className="font-semibold text-white">
            {row.highIntensityKm.toFixed(2)} km
          </span>
        </div>
        <div className="flex items-center justify-between gap-4">
          <span className="text-blue-300">Steady Jog/Run (≤15 km/h)</span>
          <span className="font-semibold text-white">
            {row.steadyKm.toFixed(2)} km
          </span>
        </div>
        <div className="flex items-center justify-between gap-4 border-t border-slate-300/25 pt-1">
          <span className="text-slate-200">Total GPS</span>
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
          <h2 className="text-sm sm:text-base font-semibold text-white">
            Weekly Distance
          </h2>
          <p className="text-xs text-slate-200">
            Steady running (blue) vs fast bursts over 15 km/h (cyan)
          </p>
        </div>
        <div className="flex items-center gap-3 text-[11px] text-slate-100">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#3b82f6]" />
            Steady
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-sm bg-[#22d3ee]" />
            &gt;15 km/h
          </span>
        </div>
      </div>

      <div className="mt-4 h-60 w-full">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[#0a101b]" />
        ) : !hasAnyDistance ? (
          <div className="surface-well flex h-full items-center justify-center rounded-xl px-4 text-center text-xs text-slate-200">
            No GPS distance recorded in this filter yet. Indoor sessions appear in HR Zones &amp; Match Log.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <BarChart
              data={data}
              margin={{ top: 8, right: 8, left: 0, bottom: 0 }}
            >
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(203, 213, 225, 0.2)"
                vertical={false}
              />
              <XAxis
                dataKey="weekLabel"
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={48}
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                unit=" km"
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                content={<WeeklyVolumeTooltip />}
              />
              <Bar
                dataKey="steadyKm"
                stackId="vol"
                fill="#3b82f6"
                radius={[0, 0, 4, 4]}
                maxBarSize={44}
              />
              <Bar
                dataKey="highIntensityKm"
                stackId="vol"
                fill="#22d3ee"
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
