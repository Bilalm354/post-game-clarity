'use client';

import type { MatchCheckIn, MatchResult } from '@/lib/types';

interface DiaryPillsProps {
  checkIn: MatchCheckIn;
  compact?: boolean;
}

const RESULT_STYLES: Record<MatchResult, string> = {
  W: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  D: 'border-slate-300/35 bg-slate-600/30 text-slate-100',
  L: 'border-red-400/50 bg-red-500/20 text-red-200',
};

export function DiaryPills({ checkIn, compact = false }: DiaryPillsProps) {
  const hasResult = checkIn.result != null;
  const trimmedScore = checkIn.score?.trim() ?? '';
  const hasGoalsOrAssists =
    (checkIn.goals != null && checkIn.goals > 0) ||
    (checkIn.assists != null && checkIn.assists > 0);
  const hasPosition = checkIn.position != null;
  const hasSurface = checkIn.surface != null;

  if (!hasResult && !hasGoalsOrAssists && !hasPosition && !hasSurface) {
    return null;
  }

  const sizeCls = compact ? 'px-1.5 py-0.5 text-[10px]' : 'px-2 py-0.5 text-[11px]';

  return (
    <div className="flex flex-wrap items-center gap-1.5 telemetry-num">
      {hasResult && checkIn.result && (
        <span
          className={`inline-flex items-center rounded-md border font-mono font-semibold ${sizeCls} ${
            RESULT_STYLES[checkIn.result]
          }`}
        >
          {trimmedScore ? `${checkIn.result} ${trimmedScore}` : checkIn.result}
        </span>
      )}

      {hasGoalsOrAssists && (
        <span
          className={`inline-flex items-center rounded-md border border-sky-400/40 bg-sky-500/15 font-mono font-medium text-sky-200 ${sizeCls}`}
        >
          {`${checkIn.goals ?? 0}G ${checkIn.assists ?? 0}A`}
        </span>
      )}

      {hasPosition && checkIn.position && (
        <span
          className={`inline-flex items-center rounded-md border border-slate-300/30 bg-[#0a101b] font-medium text-slate-100 ${sizeCls}`}
        >
          {checkIn.position}
        </span>
      )}

      {!compact && hasSurface && checkIn.surface && (
        <span
          className={`inline-flex items-center rounded-md border border-slate-300/25 bg-[#0a101b] text-slate-200 ${sizeCls}`}
        >
          {checkIn.surface}
        </span>
      )}
    </div>
  );
}
