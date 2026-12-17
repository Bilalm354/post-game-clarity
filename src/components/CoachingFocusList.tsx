'use client';

import type {
  CoachingAction,
  CoachingCategory,
  CoachingTone,
} from '@/lib/coaching';

interface CoachingFocusListProps {
  actions: CoachingAction[];
}

const TONE_ACCENT: Record<CoachingTone, string> = {
  red: 'border-l-red-400 bg-red-500/10 border-slate-300/20',
  amber: 'border-l-amber-400 bg-amber-500/10 border-slate-300/20',
  emerald: 'border-l-emerald-400 bg-emerald-500/10 border-slate-300/20',
  sky: 'border-l-sky-400 bg-sky-500/10 border-slate-300/20',
};

const TONE_BADGE: Record<CoachingTone, string> = {
  red: 'text-red-200 bg-red-500/20 border-red-400/40',
  amber: 'text-amber-200 bg-amber-500/20 border-amber-400/40',
  emerald: 'text-emerald-200 bg-emerald-500/20 border-emerald-400/40',
  sky: 'text-sky-200 bg-sky-500/20 border-sky-400/40',
};

const CATEGORY_LABELS: Record<CoachingCategory, string> = {
  pacing: 'Pacing',
  recovery: 'Recovery',
  intensity: 'Intensity',
  diary: 'Match Diary',
  workload: 'Workload',
};

export function CoachingFocusList({ actions }: CoachingFocusListProps) {
  if (actions.length === 0) return null;

  return (
    <div className="grid grid-cols-1 gap-2.5 md:grid-cols-3">
      {actions.map((action) => (
        <div
          key={action.id}
          className={`rounded-xl border border-l-4 p-3.5 space-y-1.5 ${
            TONE_ACCENT[action.tone]
          }`}
        >
          <div className="flex items-center justify-between gap-2">
            <span
              className={`inline-flex items-center rounded-md border px-1.5 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
                TONE_BADGE[action.tone]
              }`}
            >
              {CATEGORY_LABELS[action.category]}
            </span>
          </div>
          <h3 className="text-xs sm:text-sm font-semibold text-white leading-snug">
            {action.title}
          </h3>
          <p className="text-xs leading-relaxed text-slate-200">
            {action.detail}
          </p>
        </div>
      ))}
    </div>
  );
}
