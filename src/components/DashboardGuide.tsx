'use client';

import { X } from 'lucide-react';

interface DashboardGuideProps {
  open: boolean;
  onClose: () => void;
}

const GUIDE_ITEMS = [
  {
    step: '1',
    title: 'Training Load & Injury Risk (ACWR)',
    body: 'Compares your last 7 days of heart-rate effort (TRIMP) against your 28-day weekly average. 0.8–1.3 is the Sweet Spot; >1.3 is a Spike; >1.5 means High Risk. Fewer than 3 matches in 28 days shows Light Baseline rather than a fatigue alarm.',
  },
  {
    step: '2',
    title: 'Weekly Volume & Fast Running',
    body: 'Blue bars show steady jogging/running (≤15 km/h). Bright Cyan caps show high-intensity bursts (>15 km/h) — the main driver of match sharpness and hamstring load.',
  },
  {
    step: '3',
    title: 'Heart Rate Zones (Z1–Z5)',
    body: 'Shows how much of each match you spent in easy recovery (Z1–Z2), steady tempo (Z3), and hard/redline effort (Z4–Z5), scaled automatically to 190 bpm or your highest observed peak.',
  },
  {
    step: '4',
    title: 'Work Rate vs Heart Rate',
    body: 'Each dot is a match. Dots further right = higher pace (m/min). Dots lower down at the same pace = better fitness (your heart works less hard for the same ground covered). Tap any dot to inspect that match.',
  },
  {
    step: '5',
    title: 'How 5, 8 & 11-a-side Is Decided',
    body: 'First checks your title (e.g. "5v5", "8-a-side", "11v11"), then measures active GPS pitch size (<46m → 5-a-side, 46–79m → 8-a-side, ≥80×45m → 11-a-side). Indoor/no-GPS matches fall back to duration & distance. Override anytime in Match Log.',
  },
  {
    step: '6',
    title: 'Pitch Map & Post-Match Check-In',
    body: 'Click Open on any match to see your rotated PCA GPS trace or heatmap (car-park walk-offs filtered out, auto-hidden for indoor sessions), zone splits, and save RPE (1–10), Leg Freshness (1–5), and notes.',
  },
];

export function DashboardGuide({ open, onClose }: DashboardGuideProps) {
  if (!open) return null;

  return (
    <section
      aria-label="Dashboard walkthrough guide"
      className="surface-card rounded-2xl border-sky-400/35 p-4 sm:p-5 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-white">
            Quick Walkthrough — What Everything Means
          </h2>
          <p className="mt-0.5 text-xs text-slate-200">
            A 30-second guide to reading your match telemetry and spotting fitness trends.
          </p>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Dismiss guide"
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300/30 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-slate-100 transition-colors hover:border-slate-200/50 hover:text-white"
        >
          <X className="h-3.5 w-3.5" />
          <span>Got it</span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-3 md:grid-cols-2 lg:grid-cols-3">
        {GUIDE_ITEMS.map((item) => (
          <div key={item.step} className="surface-well rounded-xl p-3.5 space-y-1.5">
            <div className="flex items-center gap-2">
              <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-blue-600 font-mono text-[11px] font-semibold text-white">
                {item.step}
              </span>
              <h3 className="text-xs font-semibold text-white">{item.title}</h3>
            </div>
            <p className="text-xs leading-relaxed text-slate-200">
              {item.body}
            </p>
          </div>
        ))}
      </div>
    </section>
  );
}
