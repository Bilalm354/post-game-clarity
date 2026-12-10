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

  const visibleFormats = MATCH_FORMATS.filter(
    (f) => counts[f] > 0 || activeFormat === f
  );

  const options: Array<{ value: FormatFilter; label: string }> = [
    { value: 'all', label: 'All' },
    ...visibleFormats.map((f) => ({ value: f, label: f })),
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
            className={`inline-flex items-center gap-2 rounded-full px-3 py-1 text-xs font-medium transition-colors ${
              isActive
                ? 'bg-blue-600 text-white shadow-sm ring-1 ring-sky-300/40'
                : 'border border-slate-300/30 bg-[#131c2e] text-slate-100 hover:border-slate-200/55 hover:text-white'
            }`}
          >
            <span>{opt.label}</span>
            <span
              className={`telemetry-num rounded-full px-1.5 py-0.5 text-[11px] font-mono ${
                isActive
                  ? 'bg-blue-500/50 text-white'
                  : 'bg-[#0a101b] text-slate-200'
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
