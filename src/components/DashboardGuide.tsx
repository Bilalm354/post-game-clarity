'use client';

import { X } from 'lucide-react';

interface DashboardGuideProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    step: '1',
    title: 'How 5-, 8-, and 11-a-side are detected',
    body: 'First checks your match title (e.g. "5v5", "8-a-side", "11v11"), then measures active GPS pitch size (<46m → 5-a-side, 46–79m → 8-a-side, ≥80×45m → 11-a-side), or falls back to match time & distance when indoors. You can change any match with its dropdown.',
  },
  {
    step: '2',
    title: 'How Fitness Trend & Match Load work',
    body: 'Fitness checks whether you cover more ground per heartbeat over time. Match Load compares your past 7 days against your 4-week average and stays calm as "Light Month" until you have 3+ games in 4 weeks.',
  },
  {
    step: '3',
    title: 'Pitch Map & Post-Match Notes',
    body: 'Open any match to see where you ran on the pitch (car-park walk-offs filtered out) and save how hard it felt (1–10) and leg freshness (1–5).',
  },
];

export function DashboardGuide({ open, onClose }: DashboardGuideProps) {
  if (!open) return null;

  return (
    <section
      aria-label="How this works"
      className="surface-card rounded-2xl border-sky-400/35 overflow-hidden"
    >
      <div className="flex items-start justify-between gap-3 border-b border-slate-300/20 px-4 py-3.5 sm:px-5">
        <div>
          <h2 className="text-base font-semibold text-white">
            How This Works
          </h2>
          <p className="mt-0.5 text-xs text-slate-200">
            Quick notes on match formats, fitness tracking, and pitch maps.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Close help"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300/30 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-slate-100 transition-colors hover:border-slate-200/50 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          <span>Got it</span>
        </button>
      </div>

      <div className="divide-y divide-slate-300/20">
        {GUIDE_ITEMS.map((item) => (
          <div key={item.step} className="flex items-start gap-3 px-4 py-3.5 sm:px-5">
            <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
              {item.step}
            </span>
            <div className="min-w-0">
              <h3 className="text-xs font-semibold text-white">{item.title}</h3>
              <p className="mt-0.5 text-xs leading-relaxed text-slate-200">
                {item.body}
              </p>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
