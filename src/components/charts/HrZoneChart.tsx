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
import { HR_ZONE_META } from '@/lib/constants';
import type { MatchRecord } from '@/lib/types';
import { useIsClient } from '@/lib/useIsClient';

interface HrZoneChartProps {
  matches: MatchRecord[];
}

interface HrChartRow {
  id: string;
  label: string;
  title: string;
  avgHr: number | null;
  peakHr: number | null;
  z1: number;
  z2: number;
  z3: number;
  z4: number;
  z5: number;
}

interface HrTooltipPayloadItem {
  payload?: HrChartRow;
}

function HrZoneTooltip({
  active,
  payload,
}: {
  active?: boolean;
  payload?: HrTooltipPayloadItem[];
}) {
  if (!active || !payload || payload.length === 0) return null;
  const row = payload[0]?.payload;
  if (!row) return null;

  return (
    <div className="rounded-xl border border-slate-300/40 bg-[#080d16]/95 px-3.5 py-2.5 text-xs shadow-xl backdrop-blur-sm">
      <p className="font-semibold text-white">{row.title}</p>
      <p className="text-[11px] text-slate-200">
        {row.label} · Avg {row.avgHr ?? '—'} / Peak {row.peakHr ?? '—'} bpm
      </p>
      <div className="mt-2 space-y-1 telemetry-num font-mono">
        {HR_ZONE_META.slice()
          .reverse()
          .map((zone) => (
            <div
              key={zone.key}
              className="flex items-center justify-between gap-4"
            >
              <span className="flex items-center gap-1.5 text-slate-100">
                <span
                  className="h-2 w-2 rounded-full"
                  style={{ backgroundColor: zone.color }}
                />
                {zone.label}
              </span>
              <span className="font-semibold text-white">
                {row[zone.key]}%
              </span>
            </div>
          ))}
      </div>
    </div>
  );
}

export function HrZoneChart({ matches }: HrZoneChartProps) {
  const isClient = useIsClient();

  const hrMatches = [...matches]
    .filter((m) => m.hasHr)
    .sort(
      (a, b) =>
        new Date(a.startTime).getTime() - new Date(b.startTime).getTime()
    );

  const data: HrChartRow[] = hrMatches.map((m) => {
    const d = new Date(m.startTime);
    const label = d.toLocaleDateString('en-US', {
      month: 'short',
      day: 'numeric',
      timeZone: 'UTC',
    });
    return {
      id: m.id,
      label,
      title: m.title,
      avgHr: m.avgHr,
      peakHr: m.peakHr,
      z1: m.hrZones.z1,
      z2: m.hrZones.z2,
      z3: m.hrZones.z3,
      z4: m.hrZones.z4,
      z5: m.hrZones.z5,
    };
  });

  const missingHrCount = matches.length - hrMatches.length;

  return (
    <div className="surface-card flex flex-col rounded-2xl p-4 sm:p-5">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h2 className="text-sm sm:text-base font-semibold text-white">
            Heart Rate Effort per Match
          </h2>
          <p className="text-xs text-slate-200">
            Easy (Z1–Z2) vs steady (Z3) vs hard effort (Z4–Z5) in each match
            {missingHrCount > 0 ? ` · ${missingHrCount} no-HR hidden` : ''}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5 text-[11px] text-slate-100">
          {HR_ZONE_META.map((z) => (
            <span key={z.key} className="inline-flex items-center gap-1">
              <span
                className="h-2.5 w-2.5 rounded-sm"
                style={{ backgroundColor: z.color }}
              />
              {z.key.toUpperCase()}
            </span>
          ))}
        </div>
      </div>

      <div className="mt-4 h-60 w-full">
        {!isClient ? (
          <div className="h-full w-full animate-pulse rounded-xl bg-[#0a101b]" />
        ) : data.length === 0 ? (
          <div className="surface-well flex h-full items-center justify-center rounded-xl px-4 text-center text-xs text-slate-200">
            No heart rate telemetry available for the selected matches.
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
                dataKey="label"
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
              />
              <YAxis
                width={44}
                domain={[0, 100]}
                stroke="#cbd5e1"
                fontSize={11}
                tickLine={false}
                axisLine={false}
                unit="%"
              />
              <Tooltip
                cursor={{ fill: 'rgba(148, 163, 184, 0.12)' }}
                content={<HrZoneTooltip />}
              />
              {HR_ZONE_META.map((z, idx) => (
                <Bar
                  key={z.key}
                  dataKey={z.key}
                  stackId="hr"
                  fill={z.color}
                  maxBarSize={38}
                  radius={
                    idx === HR_ZONE_META.length - 1 ? [4, 4, 0, 0] : [0, 0, 0, 0]
                  }
                />
              ))}
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
