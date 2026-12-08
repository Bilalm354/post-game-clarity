'use client';

import Link from 'next/link';
import { useRef } from 'react';
import {
  Download,
  HelpCircle,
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
  guideOpen?: boolean;
  onToggleGuide?: () => void;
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
  guideOpen = false,
  onToggleGuide,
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
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-600/20 border border-blue-400/40">
        <svg
          width="20"
          height="20"
          viewBox="0 0 24 24"
          fill="none"
          aria-hidden="true"
          className="text-sky-300"
        >
          <rect
            x="2.5"
            y="4"
            width="19"
            height="16"
            rx="2.5"
            stroke="currentColor"
            strokeWidth="1.6"
            strokeOpacity="0.8"
          />
          <line
            x1="12"
            y1="4"
            x2="12"
            y2="20"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.5"
          />
          <circle
            cx="12"
            cy="12"
            r="2.75"
            stroke="currentColor"
            strokeWidth="1.4"
            strokeOpacity="0.6"
          />
          <path
            d="M5 15.5L9.2 10.5L13 13.5L18.5 7.5"
            stroke="#38bdf8"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          <circle cx="18.5" cy="7.5" r="1.75" fill="#60a5fa" />
        </svg>
      </div>
      <div className="min-w-0">
        {isDetailPage ? (
          <span className="block truncate text-base font-semibold tracking-tight text-white">
            PostGameClarity
          </span>
        ) : (
          <h1 className="truncate text-base sm:text-lg font-semibold tracking-tight text-white">
            PostGameClarity
          </h1>
        )}
        <p className="truncate text-xs text-slate-200">
          Football Telemetry &amp; Workload
        </p>
      </div>
    </div>
  );

  const isConnected = garminStatus?.connected ?? false;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-300/20 bg-[#06090f]/90 backdrop-blur-md">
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
                    isConnected
                      ? garminSyncLabel
                        ? `Last synced ${garminSyncLabel}`
                        : 'Sync new football activities from Garmin Connect'
                      : 'Connect Garmin Personal API'
                  }
                  className={`inline-flex items-center gap-1.5 border px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 ${
                    isConnected
                      ? 'rounded-l-lg border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                      : 'rounded-lg border-sky-400/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
                  }`}
                >
                  <RefreshCw
                    className={`h-3.5 w-3.5 ${
                      isConnected ? 'text-emerald-300' : 'text-sky-300'
                    } ${garminSyncing ? 'animate-spin' : ''}`}
                  />
                  <span>
                    {garminSyncing
                      ? 'Syncing...'
                      : isConnected
                      ? 'Sync Garmin'
                      : 'Connect Garmin'}
                  </span>
                </button>
                {isConnected && onGarminLock && (
                  <button
                    type="button"
                    onClick={onGarminLock}
                    title="Disconnect Garmin key from this browser"
                    aria-label="Disconnect Garmin key"
                    className="inline-flex items-center rounded-r-lg border border-l-0 border-emerald-400/50 bg-emerald-500/20 px-2 py-1.5 text-xs sm:text-sm text-emerald-200 transition-colors hover:bg-emerald-500/30"
                  >
                    <Lock className="h-3.5 w-3.5" />
                  </button>
                )}
              </div>
            )}

            {matchCount > 0 && onToggleGuide && (
              <button
                type="button"
                onClick={onToggleGuide}
                aria-pressed={guideOpen}
                title="How to read the dashboard"
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                  guideOpen
                    ? 'border-sky-400/60 bg-sky-500/25 text-white'
                    : 'border-slate-300/30 bg-[#131c2e] text-slate-100 hover:border-slate-200/50 hover:text-white'
                }`}
              >
                <HelpCircle className="h-3.5 w-3.5 text-sky-300" />
                <span>Guide</span>
              </button>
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/30 bg-[#131c2e] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-slate-200/50 hover:bg-slate-800/80 disabled:cursor-not-allowed disabled:opacity-45"
            >
              <Download className="h-3.5 w-3.5 text-slate-200" />
              <span>Backup</span>
            </button>

            <button
              type="button"
              onClick={() => restoreInputRef.current?.click()}
              title="Restore JSON Backup"
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/30 bg-[#131c2e] px-2.5 py-1.5 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-slate-200/50 hover:bg-slate-800/80"
            >
              <Upload className="h-3.5 w-3.5 text-slate-200" />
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
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/20 px-2.5 py-1.5 text-xs sm:text-sm font-medium text-red-200 transition-colors hover:border-red-400/60 hover:bg-red-500/30 disabled:cursor-not-allowed disabled:opacity-40"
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
