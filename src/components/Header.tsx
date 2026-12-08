'use client';

import Link from 'next/link';
import { useRef } from 'react';
import {
  Download,
  Lock,
  RefreshCw,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type { GarminSyncStatus } from '@/lib/types';

interface HeaderProps {
  matchCount: number;
  isDetailPage?: boolean;
  garminStatus?: GarminSyncStatus | null;
  garminSyncing?: boolean;
  garminSyncLabel?: string | null;
  onGarminAction?: () => void;
  onGarminLock?: () => void;
  onOpenAiCoach?: () => void;
  onExportBackup?: () => void;
  onImportBackupFile?: (file: File) => void;
  onRequestClearAll?: () => void;
}

export function Header({
  matchCount,
  isDetailPage = false,
  garminStatus,
  garminSyncing = false,
  garminSyncLabel,
  onGarminAction,
  onGarminLock,
  onOpenAiCoach,
  onExportBackup,
  onImportBackupFile,
  onRequestClearAll,
}: HeaderProps) {
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const brandContent = (
    <div className="flex items-center gap-3 min-w-0">
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/15 border border-blue-500/25">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-sky-400"
        >
          <rect
            x="2.5"
            y="4"
            width="19"
            height="16"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeOpacity="0.65"
          />
          <line
            x1="12"
            y1="4"
            x2="12"
            y2="20"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.4"
          />
          <circle
            cx="12"
            cy="12"
            r="2.75"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.5"
          />
          <path
            d="M5 15.5L9.2 10.5L13 13.5L18.5 7.5"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="7.5" r="1.75" fill="#3b82f6" />
        </svg>
      </div>
      <div className="min-w-0">
        {isDetailPage ? (
          <span className="block truncate text-base font-semibold tracking-tight text-slate-100">
            PostGameClarity
          </span>
        ) : (
          <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-slate-100">
            PostGameClarity
          </h1>
        )}
        <p className="truncate text-xs text-slate-400">
          Football Telemetry &amp; Workload
        </p>
      </div>
    </div>
  );

  const isConfigured = garminStatus?.configured ?? false;
  const isUnlocked = garminStatus?.unlocked ?? false;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-400/10 bg-[#090d14]/85 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3 px-4 py-3 sm:px-6">
        {isDetailPage ? (
          <Link
            href="/"
            className="rounded-lg transition-opacity hover:opacity-90 focus:outline-none focus-visible:ring-2 focus-visible:ring-blue-500"
          >
            {brandContent}
          </Link>
        ) : (
          brandContent
        )}

        {!isDetailPage && (
          <div className="flex flex-wrap items-center gap-2">
            {garminStatus !== undefined && garminStatus !== null && (
              <div className="inline-flex items-center">
                <button
                  type="button"
                  onClick={onGarminAction}
                  disabled={garminSyncing}
                  title={
                    isUnlocked
                      ? garminSyncLabel
                        ? `Last synced ${garminSyncLabel}`
                        : 'Sync new football activities from Garmin Connect'
                      : isConfigured
                      ? 'Unlock Garmin Connect Sync'
                      : 'Configure Garmin Connect Sync'
                  }
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 ${
                    isUnlocked
                      ? 'rounded-l-lg border-emerald-500/30 bg-emerald-500/10 text-emerald-200 hover:bg-emerald-500/20'
                      : isConfigured
                      ? 'rounded-lg border-sky-500/30 bg-sky-500/10 text-sky-200 hover:bg-sky-500/20'
                      : 'rounded-lg border-slate-400/15 bg-[#111824] text-slate-300 hover:border-slate-400/30 hover:text-white'
                  }`}
                >
                  {isUnlocked ? (
                    <RefreshCw
                      className={`h-3.5 w-3.5 text-emerald-400 ${
                        garminSyncing ? 'animate-spin' : ''
                      }`}
                    />
                  ) : isConfigured ? (
                    <Lock className="h-3.5 w-3.5 text-sky-400" />
                  ) : (
                    <RefreshCw className="h-3.5 w-3.5 text-slate-400" />
                  )}
                  <span>
                    {garminSyncing
                      ? 'Syncing...'
                      : isUnlocked
                      ? 'Sync Garmin'
                      : isConfigured
                      ? 'Unlock Garmin'
                      : 'Garmin Sync'}
                  </span>
                </button>
                {isUnlocked && onGarminLock && (
                  <button
                    type="button"
                    onClick={onGarminLock}
                    title="Lock Garmin Sync session"
                    aria-label="Lock Garmin Sync session"
                    className="inline-flex items-center rounded-r-lg border border-l-0 border-emerald-500/30 bg-emerald-500/10 px-2 py-1.5 text-xs sm:text-sm text-emerald-300 transition-colors hover:bg-emerald-500/20"
                  >
                    <Lock className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            <button
              type="button"
              onClick={onOpenAiCoach}
              disabled={matchCount === 0}
              className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:cursor-not-allowed disabled:opacity-45 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
            >
              <Sparkles className="h-3.5 w-3.5" />
              <span>AI Coach</span>
            </button>

            <button
              type="button"
              onClick={onExportBackup}
              disabled={matchCount === 0}
              title="Export JSON Backup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/15 bg-[#111824] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-200 transition-colors hover:border-slate-400/30 hover:bg-slate-800/70 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5 text-slate-300" />
              <span>Backup</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              title="Restore JSON Backup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-400/15 bg-[#111824] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-200 transition-colors hover:border-slate-400/30 hover:bg-slate-800/70"
            >
              <Upload className="h-3.5 w-3.5 text-slate-300" />
              <span>Restore</span>
            </button>

            <input
              ref={restoreInputRef}
              type="file"
              accept=".json,application/json"
              className="hidden"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (file && onImportBackupFile) {
                  onImportBackupFile(file);
                }
                e.currentTarget.value = '';
              }}
            />

            <button
              type="button"
              onClick={onRequestClearAll}
              disabled={matchCount === 0}
              title="Clear All Matches"
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-500/20 bg-red-500/10 px-2.5 py-1.5 text-xs sm:text-sm font-medium text-red-300 transition-colors hover:border-red-500/35 hover:bg-red-500/20 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Clear</span>
            </button>
          </div>
        )}
      </div>
    </header>
  );
}
