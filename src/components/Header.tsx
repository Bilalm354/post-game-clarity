'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import {
  Database,
  Download,
  FileUp,
  HelpCircle,
  Lock,
  MoreHorizontal,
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
  missingPacingCount?: number;
  guideOpen?: boolean;
  onToggleGuide?: () => void;
  onGarminAction?: () => void;
  onRefreshPacing?: () => void;
  onGarminLock?: () => void;
  onOpenAiCoach?: () => void;
  onUploadMatchFiles?: (files: FileList) => void;
  onLoadSampleData?: () => void;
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
  missingPacingCount = 0,
  guideOpen = false,
  onToggleGuide,
  onGarminAction,
  onRefreshPacing,
  onGarminLock,
  onOpenAiCoach,
  onUploadMatchFiles,
  onLoadSampleData,
  onExportBackup,
  onImportBackupFile,
  onRequestClearAll,
}: HeaderProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const menuRef = useRef<HTMLDivElement | null>(null);
  const matchUploadInputRef = useRef<HTMLInputElement | null>(null);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;

    const handleMouseDown = (e: MouseEvent) => {
      if (menuRef.current && !menuRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMenuOpen(false);
      }
    };

    document.addEventListener('mousedown', handleMouseDown);
    document.addEventListener('keydown', handleKeyDown);
    return () => {
      document.removeEventListener('mousedown', handleMouseDown);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [menuOpen]);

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
          Your Football Match Tracker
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
          <div className="flex items-center gap-2">
            {garminStatus !== undefined && garminStatus !== null && (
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
                className={`inline-flex items-center gap-1.5 rounded-lg border px-3 py-1.5 text-xs sm:text-sm font-medium transition-colors disabled:opacity-60 ${
                  isConnected
                    ? 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100 hover:bg-emerald-500/30'
                    : 'border-sky-400/50 bg-sky-500/20 text-sky-100 hover:bg-sky-500/30'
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
            )}

            {matchCount > 0 && onOpenAiCoach && (
              <button
                type="button"
                onClick={onOpenAiCoach}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3 py-1.5 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
              >
                <Sparkles className="h-3.5 w-3.5" />
                <span>AI Coach</span>
              </button>
            )}

            {/* More dropdown */}
            <div ref={menuRef} className="relative">
              <button
                type="button"
                aria-haspopup="menu"
                aria-expanded={menuOpen}
                onClick={() => setMenuOpen((prev) => !prev)}
                className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                  menuOpen
                    ? 'border-sky-400/60 bg-[#131c2e] text-white'
                    : 'border-slate-300/30 bg-[#131c2e] text-slate-100 hover:border-slate-200/50 hover:text-white'
                }`}
              >
                <MoreHorizontal className="h-4 w-4 text-slate-200" />
                <span>More</span>
              </button>

              {menuOpen && (
                <div
                  role="menu"
                  aria-label="More actions"
                  className="absolute right-0 mt-2 w-56 rounded-xl border border-slate-300/30 bg-[#0d1422] py-1.5 shadow-2xl"
                >
                  {onUploadMatchFiles && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        matchUploadInputRef.current?.click();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white"
                    >
                      <FileUp className="h-3.5 w-3.5 text-sky-300" />
                      <span>Upload .FIT / .CSV</span>
                    </button>
                  )}

                  {matchCount > 0 && onToggleGuide && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onToggleGuide();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white"
                    >
                      <HelpCircle className="h-3.5 w-3.5 text-sky-300" />
                      <span>{guideOpen ? 'Hide help guide' : 'How this works'}</span>
                    </button>
                  )}

                  {onLoadSampleData && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onLoadSampleData();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white"
                    >
                      <Database className="h-3.5 w-3.5 text-sky-300" />
                      <span>Load sample matches</span>
                    </button>
                  )}

                  {isConnected && missingPacingCount > 0 && onRefreshPacing && (
                    <button
                      type="button"
                      role="menuitem"
                      disabled={garminSyncing}
                      onClick={() => {
                        setMenuOpen(false);
                        onRefreshPacing();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white disabled:opacity-50"
                    >
                      <RefreshCw className="h-3.5 w-3.5 text-sky-300" />
                      <span>Refresh pacing ({missingPacingCount})</span>
                    </button>
                  )}

                  <div className="my-1.5 border-t border-slate-300/20" />

                  <button
                    type="button"
                    role="menuitem"
                    disabled={matchCount === 0}
                    onClick={() => {
                      setMenuOpen(false);
                      onExportBackup?.();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <Download className="h-3.5 w-3.5 text-slate-200" />
                    <span>Export backup</span>
                  </button>

                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setMenuOpen(false);
                      restoreInputRef.current?.click();
                    }}
                    className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white"
                  >
                    <Upload className="h-3.5 w-3.5 text-slate-200" />
                    <span>Restore backup</span>
                  </button>

                  {isConnected && onGarminLock && (
                    <button
                      type="button"
                      role="menuitem"
                      onClick={() => {
                        setMenuOpen(false);
                        onGarminLock();
                      }}
                      className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-slate-100 transition-colors hover:bg-slate-800/80 hover:text-white"
                    >
                      <Lock className="h-3.5 w-3.5 text-slate-200" />
                      <span>Disconnect Garmin</span>
                    </button>
                  )}

                  {matchCount > 0 && onRequestClearAll && (
                    <>
                      <div className="my-1.5 border-t border-slate-300/20" />
                      <button
                        type="button"
                        role="menuitem"
                        onClick={() => {
                          setMenuOpen(false);
                          onRequestClearAll();
                        }}
                        className="flex w-full items-center gap-2.5 px-3.5 py-2 text-left text-xs text-red-300 transition-colors hover:bg-red-500/15 hover:text-red-200"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        <span>Clear all data</span>
                      </button>
                    </>
                  )}
                </div>
              )}
            </div>

            <input
              ref={matchUploadInputRef}
              type="file"
              accept=".fit,.csv,text/csv,application/octet-stream"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files && e.target.files.length > 0 && onUploadMatchFiles) {
                  onUploadMatchFiles(e.target.files);
                }
                e.currentTarget.value = '';
              }}
            />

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
          </div>
        )}
      </div>
    </header>
  );
}
