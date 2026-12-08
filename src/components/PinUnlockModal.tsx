'use client';

import { useState } from 'react';
import { ExternalLink, KeyRound, Lock, Loader2, X } from 'lucide-react';
import type { GarminSyncStatus } from '@/lib/types';

interface PinUnlockModalProps {
  open: boolean;
  status: GarminSyncStatus;
  onClose: () => void;
  onUnlocked: () => void;
}

export function PinUnlockModal({
  open,
  status,
  onClose,
  onUnlocked,
}: PinUnlockModalProps) {
  const [pin, setPin] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!open) return null;

  const handleUnlockSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pin.trim()) {
      setError('Enter your sync PIN.');
      return;
    }

    setSubmitting(true);
    setError(null);

    try {
      const res = await fetch('/api/garmin/unlock', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ pin }),
      });

      const data = (await res.json()) as { error?: string; unlocked?: boolean };
      if (!res.ok) {
        setError(data.error ?? 'Failed to unlock Garmin sync.');
        return;
      }

      setPin('');
      onUnlocked();
    } catch {
      setError('Network error while checking sync PIN.');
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
        <div className="flex items-center justify-between gap-3 border-b border-slate-400/10 px-5 py-4">
          <div className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-600/20 text-sky-400">
              {status.configured ? (
                <Lock className="h-4 w-4" />
              ) : (
                <KeyRound className="h-4 w-4" />
              )}
            </div>
            <h2
              id="garmin-modal-title"
              className="text-base font-semibold text-slate-100"
            >
              {status.configured
                ? 'Unlock Direct Garmin Sync'
                : 'Configure Direct Garmin Sync'}
            </h2>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label="Close Garmin modal"
            className="rounded-lg p-1.5 text-slate-400 transition-colors hover:bg-slate-800 hover:text-slate-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {!status.configured ? (
          <div className="space-y-4 p-5 text-sm text-slate-300">
            <p className="leading-relaxed text-slate-400">
              Add 2 server-only environment variables in Vercel (or{' '}
              <code className="rounded bg-[#0c121c] px-1.5 py-0.5 font-mono text-xs text-sky-300">
                .env.local
              </code>
              ) to pull your Garmin football matches automatically:
            </p>

            <div className="surface-well space-y-3 rounded-xl p-4 text-xs">
              <div>
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-sky-300">
                    GARMIN_PERSONAL_API_KEY
                  </span>
                  <span
                    className={
                      status.garminKeySet
                        ? 'text-emerald-400'
                        : 'text-amber-400'
                    }
                  >
                    {status.garminKeySet ? 'Set' : 'Missing'}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">
                  Generate a free read-only key (up to 1-year expiry) in Garmin
                  Connect Web settings.
                </p>
                <a
                  href="https://connect.garmin.com/app/settings/personalApiToken"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="mt-1.5 inline-flex items-center gap-1 font-medium text-sky-400 hover:text-sky-300"
                >
                  <span>Open Garmin Personal API Key page</span>
                  <ExternalLink className="h-3 w-3" />
                </a>
              </div>

              <div className="border-t border-slate-400/10 pt-3">
                <div className="flex items-center justify-between">
                  <span className="font-mono font-semibold text-sky-300">
                    APP_SYNC_PIN
                  </span>
                  <span
                    className={
                      status.pinSet ? 'text-emerald-400' : 'text-amber-400'
                    }
                  >
                    {status.pinSet ? 'Set' : 'Missing'}
                  </span>
                </div>
                <p className="mt-1 text-slate-400">
                  Your personal passcode to unlock automatic Garmin sync on each
                  device.
                </p>
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500"
              >
                Got it
              </button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleUnlockSubmit} className="space-y-4 p-5">
            <p className="text-xs sm:text-sm leading-relaxed text-slate-400">
              Enter your{' '}
              <span className="font-mono text-slate-200">APP_SYNC_PIN</span>{' '}
              once on this browser. Your Garmin Personal API key stays strictly
              on the server.
            </p>

            <div>
              <label
                htmlFor="garmin-sync-pin"
                className="mb-1.5 block text-xs font-medium uppercase tracking-wider text-slate-300"
              >
                Sync PIN
              </label>
              <input
                id="garmin-sync-pin"
                type="password"
                autoFocus
                autoComplete="current-password"
                value={pin}
                onChange={(e) => setPin(e.target.value)}
                placeholder="Enter your APP_SYNC_PIN"
                className="w-full rounded-xl border border-slate-400/20 bg-[#0c121c] px-3.5 py-2.5 text-sm text-slate-100 placeholder:text-slate-500 focus:border-blue-500 focus:outline-none"
              />
            </div>

            {error && (
              <p className="rounded-lg border border-red-500/30 bg-red-500/10 px-3 py-2 text-xs text-red-200">
                {error}
              </p>
            )}

            <div className="flex justify-end gap-2.5 pt-1">
              <button
                type="button"
                onClick={onClose}
                className="rounded-lg border border-slate-400/20 px-4 py-2 text-xs sm:text-sm font-medium text-slate-300 transition-colors hover:bg-slate-800"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                {submitting && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>{submitting ? 'Unlocking...' : 'Unlock & Sync'}</span>
              </button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
