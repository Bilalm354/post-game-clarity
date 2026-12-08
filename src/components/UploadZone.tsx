'use client';

import { useRef, useState } from 'react';
import {
  Activity,
  AlertCircle,
  CheckCircle2,
  Database,
  FileUp,
  Loader2,
} from 'lucide-react';

export interface UploadNotice {
  kind: 'success' | 'info' | 'error';
  message: string;
}

interface UploadZoneProps {
  compact: boolean;
  isBusy: boolean;
  notice: UploadNotice | null;
  onFilesSelected: (files: FileList | File[]) => void;
  onLoadSampleData: () => void;
  onDismissNotice: () => void;
}

export function UploadZone({
  compact,
  isBusy,
  notice,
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

  return (
    <section aria-label="Import match files" className="space-y-3">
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
        className={`surface-card rounded-2xl transition-colors ${
          isDragging
            ? 'border-sky-400/70 bg-blue-950/35'
            : 'hover:border-slate-300/40'
        } ${compact ? 'px-4 py-3.5' : 'px-5 py-8 sm:px-8 sm:py-10'}`}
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

        {compact ? (
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3 min-w-0">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-blue-600/20 border border-blue-400/40 text-sky-300">
                {isBusy ? (
                  <Loader2 className="h-4 w-4 animate-spin" />
                ) : (
                  <FileUp className="h-4 w-4" />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-sm font-medium text-white">
                  Drop Garmin <span className="font-mono text-sky-300">.fit</span> or{' '}
                  <span className="font-mono text-sky-300">.csv</span> exports
                </p>
                <p className="truncate text-xs text-slate-200">
                  Auto-deduplicated by start time &amp; duration · Defaults: 190 HRmax / 55 RHR
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-lg bg-blue-600 px-3.5 py-2 text-xs sm:text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                <FileUp className="h-3.5 w-3.5" />
                <span>Upload Files</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onLoadSampleData}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/35 bg-[#0a101b] px-3.5 py-2 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-sky-400/60 hover:text-white disabled:opacity-50"
              >
                <Database className="h-3.5 w-3.5 text-sky-300" />
                <span>Load Sample Football Data</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="mx-auto flex max-w-2xl flex-col items-center text-center">
            <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-blue-600/20 border border-blue-400/40 text-sky-300">
              {isBusy ? (
                <Loader2 className="h-7 w-7 animate-spin" />
              ) : (
                <Activity className="h-7 w-7" />
              )}
            </div>

            <h2 className="text-xl sm:text-2xl font-semibold tracking-tight text-white">
              Turn Garmin exports into post-match clarity
            </h2>
            <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-200">
              Click <span className="font-medium text-sky-300">Connect Garmin</span> above to sync automatically, or drop{' '}
              <span className="font-mono text-white">.fit</span> /{' '}
              <span className="font-mono text-white">.csv</span> files directly.
              Everything stays private in your browser&apos;s IndexedDB.
            </p>

            <div className="mt-6 flex w-full flex-col justify-center gap-3 sm:w-auto sm:flex-row">
              <button
                type="button"
                disabled={isBusy}
                onClick={() => inputRef.current?.click()}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-blue-600 px-5 py-2.5 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
              >
                <FileUp className="h-4 w-4" />
                <span>Select .FIT or .CSV Files</span>
              </button>

              <button
                type="button"
                disabled={isBusy}
                onClick={onLoadSampleData}
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-slate-300/35 bg-[#0a101b] px-5 py-2.5 text-sm font-medium text-slate-100 transition-colors hover:border-sky-400/60 hover:bg-slate-800/80 hover:text-white disabled:opacity-50"
              >
                <Database className="h-4 w-4 text-sky-300" />
                <span>Load Sample Football Data</span>
              </button>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-slate-200">
              <span>190 bpm baseline Max HR (auto-lifts to peak)</span>
              <span>•</span>
              <span>Fast running &gt;15 km/h</span>
              <span>•</span>
              <span>Sprints &gt;18 km/h (≥2s, &gt;38 km/h spike filtered)</span>
            </div>
          </div>
        )}
      </div>

      {notice && (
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
            onClick={onDismissNotice}
            className="shrink-0 text-xs font-medium text-white underline-offset-2 hover:underline"
          >
            Dismiss
          </button>
        </div>
      )}
    </section>
  );
}
