'use client';

import { useState } from 'react';
import { ExternalLink, KeyRound, Loader2, X } from 'lucide-react';

interface PinUnlockModalProps {
  open: boolean;
  onClose: () => void;
  onConnected: () => void;
}

export function PinUnlockModal({
  open,
  onClose,
  onConnected,
}: PinUnlockModalProps) {
  const [apiKey, setApiKey] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = apiKey.trim();
    if (trimmed.length < 10) {
      setError('Paste your Garmin Personal API key.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/garmin/connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ apiKey: trimmed }),
      });

      const data = (await res.json()) as { error?: string; connected?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Failed to save Garmin Personal API key.');
        return;
      }

      setApiKey('');
      onConnected();
    } catch {
      setError('Network error while connecting Garmin key.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="garmin-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
    >
      <div className="surface-card w-full max-w-md rounded-2xl overflow-hidden">
        <div className="flex items-center justify-between gap-3 border-b border-slate-300/20 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/25 text-sky-300">
              <KeyRound className="h-4 w-4" />
            </div>
            <h2
              id="garmin-modal-title"
              className="text-base font-semibold text-white"
            >
              Connect Garmin Personal API
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Garmin modal"
            className="rounded-lg p-1.5 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          <div className="surface-well rounded-xl p-3.5 text-xs text-slate-100 space-y-1.5">
            <p className="text-slate-200">
              1. Generate a free read-only key (pick 1-year expiry) in Garmin Connect:
            </p>
            <a
              href="https://connect.garmin.com/app/settings/personalApiToken"
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 font-medium text-sky-300 hover:text-sky-200"
            >
              <span>Open Garmin Personal API Key page</span>
              <ExternalLink className="h-3 w-3" />
            </a>
            <p className="pt-1 text-slate-200">
              2. Paste it below. It is encrypted into an <span className="font-mono text-white">HttpOnly</span> cookie on this device — zero Vercel env vars needed.
            </p>
          </div>

          <div>
            <label
              htmlFor="garmin-api-key-input"
              className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-200"
            >
              Garmin Personal API Key
            </label>
            <input
              id="garmin-api-key-input"
              type="password"
              autoFocus
              autoComplete="off"
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="Paste your Garmin Personal API key"
              className="w-full rounded-xl border border-slate-300/35 bg-[#0a101b] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
            />
          </div>

          {error && (
            <p className="rounded-lg border border-red-400/50 bg-red-500/20 px-3 py-2 text-xs text-red-100">
              {error}
            </p>
          )}

          <div className="flex justify-end gap-2.5 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-300/30 px-4 py-2 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:bg-slate-800"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={submitting}
              className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
              <span>{submitting ? 'Connecting...' : 'Connect & Sync'}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
