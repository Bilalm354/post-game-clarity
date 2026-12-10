'use client';

import { useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  FileUp,
  Loader2,
  RefreshCw,
} from 'lucide-react';
import type { GarminSyncStatus } from '@/lib/types';

export interface UploadNotice {
  kind: 'success' | 'info' | 'error';
  message: string;
}

export function UploadNoticeBanner({
  notice,
  onDismiss,
}: {
  notice: UploadNotice | null;
  onDismiss: () => void;
}) {
  if (!notice) return null;

  return (
    <div
      role="status"
      className={`flex items-center justify-between gap-3 rounded-xl border px-4 py-2.5 text-xs sm:text-sm ${
        notice.kind === 'error'
          ? 'border-red-400/50 bg-red-500/20 text-red-100'
          : notice.kind === 'info'
          ? 'border-amber-400/50 bg-amber-500/20 text-amber-100'
          : 'border-emerald-400/50 bg-emerald-500/20 text-emerald-100'
      }`}
    >
      <div className="flex items-center gap-2 min-w-0">
        {notice.kind === 'error' ? (
          <AlertCircle className="h-4 w-4 shrink-0 text-red-300" />
        ) : (
          <CheckCircle2 className="h-4 w-4 shrink-0 text-emerald-300" />
        )}
        <span className="truncate">{notice.message}</span>
      </div>
      <button
        type="button"
        onClick={onDismiss}
        className="shrink-0 text-xs font-medium text-white underline-offset-2 hover:underline"
      >
        Dismiss
      </button>
    </div>
  );
}

interface UploadZoneProps {
  compact: boolean;
  isBusy: boolean;
  notice: UploadNotice | null;
  garminStatus?: GarminSyncStatus | null;
  onConnectGarmin?: () => void;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleData: () => void;
  onDismissNotice: () => void;
}

export function UploadZone({
  compact,
  isBusy,
  notice,
  garminStatus,
  onConnectGarmin,
  onFilesSelected,
  onLoadSampleData,
  onDismissNotice,
}: UploadZoneProps) {
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragging(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      onFilesSelected(e.dataTransfer.files);
    }
  };

  if (compact) {
    return <UploadNoticeBanner notice={notice} onDismiss={onDismissNotice} />;
  }

  const showConnectGarminPrimary = Boolean(
    garminStatus && !garminStatus.connected && onConnectGarmin
  );

  return (
    <section aria-label="Get started" className="space-y-3">
      <div
        onDragOver={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(true);
        }}
        onDragLeave={(e) => {
          e.preventDefault();
          e.stopPropagation();
          setIsDragging(false);
        }}
        onDrop={handleDrop}
        className={`surface-card rounded-2xl px-5 py-8 transition-colors sm:px-8 sm:py-12 ${
          isDragging
            ? 'border-sky-400/70 bg-blue-950/35'
            : 'hover:border-slate-300/40'
        }`}
      >
        <input
          ref={inputRef}
          type="file"
          accept=".fit,.csv,text/csv,application/octet-stream"
          multiple
          className="hidden"
          onChange={(e) => {
            if (e.target.files && e.target.files.length > 0) {
              onFilesSelected(e.target.files);
            }
            e.currentTarget.value = '';
          }}
        />

        <div className="mx-auto flex max-w-xl flex-col items-center text-center">
          <div className="mb-4 flex h-12 w-12 items-center justify-center rounded-2xl border border-blue-400/40 bg-blue-600/20 text-sky-300">
            {isBusy ? (
              <Loader2 className="h-6 w-6 animate-spin" />
            ) : (
              <Activity className="h-6 w-6" />
            )}
          </div>

          <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
            See how your football is trending
          </h2>
          <p className="mt-2 text-sm leading-relaxed text-slate-200">
            Connect Garmin to sync your matches automatically, or upload a{' '}
            <span className="font-mono text-white">.fit</span> /{' '}
            <span className="font-mono text-white">.csv</span> file. Everything
            stays private in your browser.
          </p>

          <div className="mt-6 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
            {showConnectGarminPrimary && (
              <button
                type="button"
                disabled={isBusy}
                onClick={onConnectGarmin}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                <RefreshCw className="h-4 w-4" />
                <span>Connect Garmin</span>
              </button>
            )}

            <button
              type="button"
              disabled={isBusy}
              onClick={() => inputRef.current?.click()}
              className={`inline-flex items-center justify-center gap-2 rounded-xl px-5 py-2.5 text-sm font-medium transition-colors disabled:opacity-50 ${
                showConnectGarminPrimary
                  ? 'border border-slate-300/35 bg-[#0a101b] text-slate-100 hover:border-sky-400/60 hover:bg-slate-800/80 hover:text-white'
                  : 'bg-blue-600 text-white hover:bg-blue-500'
              }`}
            >
              <FileUp className="h-4 w-4" />
              <span>Upload Match File</span>
            </button>
          </div>

          <button
            type="button"
            disabled={isBusy}
            onClick={onLoadSampleData}
            className="mt-4 text-xs font-medium text-sky-300 underline-offset-4 transition-colors hover:text-sky-200 hover:underline disabled:opacity-50"
          >
            Or try it with sample football matches
          </button>
        </div>
      </div>

      <UploadNoticeBanner notice={notice} onDismiss={onDismissNotice} />
    </section>
  );
}
