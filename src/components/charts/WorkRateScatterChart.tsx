'use client';

import { useRouter } from 'next/navigation';
import {
  CartesianGrid,
  ResponsiveContainer,
  Scatter,
  ScatterChart,
  Tooltip,
  XAxis,
  YAxis,
  ZAxis,
} from 'recharts';
import { FORMAT_COLORS, MATCH_FORMATS } from '@/lib/constants';
import type { MatchFormat, MatchRecord } from '@/lib/types';
import { useIsClient } from '@/lib/useIsClient';

interface WorkRateScatterChartProps {
  matches: MatchRecord[];
}

interface ScatterPoint {
  id: string;
  title: string;
  dateLabel: string;
  format: MatchFormat;
  workRateMPerMin: number;
  avgHr: number;
  trimp: number;
  distanceKm: number;
}

interface ScatterTooltipPayloadItem {
  payload?: ScatterPoint;
}

function WorkRateTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: ScatterTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const p = payload[0]?.payload;
  if (!p) return null;

  return (
    <div className="rounded-xl border border-slate-300/40 bg-[#080d16]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      <p className="font-semibold text-white">{p.title}</p>
      <p className="text-[11px] text-slate-200">
        {p.dateLabel} · {p.format}
      </p>
      <div className="mt-1.5 space-y-1 telemetry-num font-mono">
        <div className="flex justify-between gap-4">
          <span className="text-slate-200">Pace (Work Rate)</span>
          <span className="font-semibold text-sky-300">
            {p.workRateMPerMin.toFixed(1)} m/min
          </span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-200">Avg HR</span>
          <span className="font-semibold text-white">{p.avgHr} bpm</span>
        </div>
        <div className="flex justify-between gap-4">
          <span className="text-slate-200">TRIMP / Dist</span>
          <span className="font-semibold text-white">
            {p.trimp} / {p.distanceKm.toFixed(2)} km
          </span>
        </div>
      </div>
      <p className="mt-1.5 text-[10px] text-sky-300">
        Click dot to inspect match
      </p>
    </div>
  );
}

export function WorkRateScatterChart({ matches }: WorkRateScatterChartProps) {
  const isClient = useIsClient();
  const router = useRouter();

  const eligible = matches.filter(
    (m) => m.workRateMPerMin > 0 && m.hasHr && m.avgHr != null
  );

  const byFormat: Record<MatchFormat, ScatterPoint[]> = {
    '5-a-side': [],
    '8-a-side': [],
    '11-a-side': [],
  };

  for (const m of eligible) {
    const d = new Date(m.startTime);
    byFormat[m.format].push({
      id: m.id,
      title: m.title,
      dateLabel: d.toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        timeZone: 'UTC',
      }),
      format: m.format,
      workRateMPerMin: m.workRateMPerMin,
      avgHr: m.avgHr ?? 0,
      trimp: m.trimp,
      distanceKm: m.distanceM / 1000,
    });
  }

  return (
    <div className="surface-card flex flex-col rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-white">
            Pace vs Heart Rate (Fitness View)
          </h2>
          <p className="text-xs text-slate-200">
            Further right = faster pace · Lower down at the same pace = fitter · Tap any dot to open match
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-[11px] text-slate-100">
          {MATCH_FORMATS.map((fmt) => (
            <span key={fmt} className="inline-flex items-center gap-1.5">
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: FORMAT_COLORS[fmt] }}
              />
              {fmt}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 h-64 w-full">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[#0a101b]" />
        ) : eligible.length === 0 ? (
          <div className="surface-well flex h-full items-center justify-center rounded-xl px-4 text-center text-xs text-slate-200">
            Requires both GPS distance and heart rate telemetry to plot Work Rate vs Avg HR.
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%" minWidth={0}>
            <ScatterChart margin={{ top: 12, right: 16, left: 8, bottom: 4 }}>
              <CartesianGrid
                strokeDasharray="3 3"
                stroke="rgba(203, 213, 225, 0.2)"
              />
              <XAxis
                type="number"
                dataKey="workRateMPerMin"
                name="Work Rate"
                unit=" m/min"
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                domain={['auto', 'auto']}
              />
              <YAxis
                type="number"
                dataKey="avgHr"
                name="Avg HR"
                unit=" bpm"
                width={64}
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                domain={['auto', 'auto']}
              />
              <ZAxis type="number" dataKey="trimp" range={[80, 230]} />
              <Tooltip
                cursor={{ strokeDasharray: '3 3', stroke: '#94a3b8' }}
                content={<WorkRateTooltip />}
              />
              {MATCH_FORMATS.map((fmt) =>
                byFormat[fmt].length > 0 ? (
                  <Scatter
                    key={fmt}
                    name={fmt}
                    data={byFormat[fmt]}
                    fill={FORMAT_COLORS[fmt]}
                    fillOpacity={0.95}
                    className="cursor-pointer"
                    onClick={(point: unknown) => {
                      const p = point as ScatterPoint | undefined;
                      if (p?.id) {
                        router.push(`/matches/${encodeURIComponent(p.id)}`);
                      }
                    }}
                  />
                ) : null
              )}
            </ScatterChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
