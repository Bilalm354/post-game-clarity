'use client';

import { MATCH_FORMATS } from '@/lib/constants';
import type { FormatFilter, MatchRecord } from '@/lib/types';

interface FormatFilterPillsProps {
  activeFormat: FormatFilter;
  matches: MatchRecord[];
  onChange: (format: FormatFilter) => void;
}

export function FormatFilterPills({
  activeFormat,
  matches,
  onChange,
}: FormatFilterPillsProps) {
  const counts: Record<FormatFilter, number> = {
    all: matches.length,
    '5-a-side': 0,
    '8-a-side': 0,
    '11-a-side': 0,
  };

  for (const m of matches) {
    counts[m.format] += 1;
  }

  const options: Array<{ value: FormatFilter; label: string }> = [
    { value: 'all', label: 'All Formats' },
    ...MATCH_FORMATS.map((f) => ({ value: f, label: f })),
  ];

  return (
    <div
      role="group"
      aria-label="Filter matches by format"
      className="flex flex-wrap items-center gap-2"
    >
      {options.map((opt) => {
        const isActive = activeFormat === opt.value;
        return (
          <button
            key={opt.value}
            type="button"
            onClick={() => onChange(opt.value)}
            aria-pressed={isActive}
            className={`inline-flex items-center gap-2 rounded-full px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
              isActive
                ? 'bg-blue-600 text-white shadow-sm'
                : 'border border-slate-400/15 bg-[#111824] text-slate-300 hover:border-slate-400/30 hover:text-white'
            }`}
          >
            <span>{opt.label}</span>
            <span
              className={`telemetry-num rounded-full px-1.5 py-0.5 text-[11px] font-mono ${
                isActive
                  ? 'bg-blue-500/40 text-white'
                  : 'bg-[#0c121c] text-slate-400'
              }`}
            >
              {counts[opt.value]}
            </span>
          </button>
        );
      })}
    </div>
  );
}
