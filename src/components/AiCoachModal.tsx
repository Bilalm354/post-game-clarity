'use client';

import { useMemo, useState } from 'react';
import { Check, Copy, Sparkles, X } from 'lucide-react';
import { buildAiCoachPrompt } from '@/lib/aiPrompt';
import type { MatchRecord } from '@/lib/types';

interface AiCoachModalProps {
  open: boolean;
  matches: MatchRecord[];
  onClose: () => void;
}

export function AiCoachModal({ open, matches, onClose }: AiCoachModalProps) {
  const [copied, setCopied] = useState(false);

  const brief = useMemo(() => {
    if (!open) return null;
    return buildAiCoachPrompt(matches);
  }, [open, matches]);

  if (!open || !brief) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(brief.promptText);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    } catch {
      // Fallback copy via temporary textarea
      const el = document.createElement('textarea');
      el.value = brief.promptText;
      document.body.appendChild(el);
      el.select();
      document.execCommand('copy');
      document.body.removeChild(el);
      setCopied(true);
      setTimeout(() => setCopied(false), 2200);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ai-coach-title"
      className="fixed inset-0 z-50 flex items-end justify-center bg-black/75 p-0 backdrop-blur-sm sm:items-center sm:p-4"
    >
      <div className="surface-card flex max-h-[90vh] w-full max-w-3xl flex-col rounded-t-2xl sm:rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-400/10 px-5 py-4">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 text-sky-400">
              <Sparkles className="h-4 w-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="ai-coach-title"
                className="truncate text-base font-semibold text-slate-100"
              >
                AI Coach Brief — Last 4 Weeks
              </h2>
              <p className="truncate text-xs text-slate-400 telemetry-num">
                {brief.windowStart} to {brief.windowEnd} · {brief.matchCount}{' '}
                matches · Lean JSON (GPS track omitted)
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close AI Coach modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2 border-b border-slate-400/10 bg-[#0c121c] px-5 py-3 text-xs">
          <div>
            <span className="text-slate-400">ACWR</span>
            <p className="telemetry-num font-mono font-semibold text-slate-100">
              {brief.payload.acwr.ratio ?? '—'} ({brief.payload.acwr.status})
            </p>
          </div>
          <div>
            <span className="text-slate-400">14d Load Delta</span>
            <p className="telemetry-num font-mono font-semibold text-slate-100">
              {brief.payload.fourWeekDeltas.trimpDelta > 0 ? '+' : ''}
              {brief.payload.fourWeekDeltas.trimpDelta} TRIMP
            </p>
          </div>
          <div>
            <span className="text-slate-400">Check-Ins</span>
            <p className="telemetry-num font-mono font-semibold text-slate-100">
              {brief.payload.subjectiveCheckIn.checkInsLogged}/
              {brief.matchCount} logged
            </p>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto p-5">
          <pre className="surface-well whitespace-pre-wrap break-words rounded-xl p-4 font-mono text-xs leading-relaxed text-slate-200">
            {brief.promptText}
          </pre>
        </div>

        <div className="flex items-center justify-between gap-3 border-t border-slate-400/10 px-5 py-3.5">
          <span className="text-xs text-slate-400 telemetry-num">
            {brief.promptText.length.toLocaleString()} chars ready to paste into ChatGPT / Claude / Gemini
          </span>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-400/15 px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800"
            >
              Close
            </button>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500"
            >
              {copied ? (
                <>
                  <Check className="h-4 w-4 text-emerald-300" />
                  <span>Copied!</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" />
                  <span>Copy Prompt</span>
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
