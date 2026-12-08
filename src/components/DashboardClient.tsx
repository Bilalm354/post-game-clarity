'use client';

import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { computeOverviewKpis } from '@/lib/acwr';
import { parseAndValidateBackup, serializeBackup } from '@/lib/backup';
import {
  clearAllMatches,
  db,
  restoreMatchesFromBackup,
  updateMatchFormat,
  upsertMatchesDedup,
} from '@/lib/db';
import { parseMatchFile } from '@/lib/parsers';
import { generateSampleMatches } from '@/lib/sampleData';
import type { FormatFilter, MatchFormat, MatchRecord } from '@/lib/types';
import { AiCoachModal } from './AiCoachModal';
import { ConfirmModal } from './ConfirmModal';
import { FormatFilterPills } from './FormatFilterPills';
import { Header } from './Header';
import { KpiStrip } from './KpiStrip';
import { MatchLog } from './MatchLog';
import { UploadZone, type UploadNotice } from './UploadZone';
import { HrZoneChart } from './charts/HrZoneChart';
import { WeeklyVolumeChart } from './charts/WeeklyVolumeChart';
import { WorkRateScatterChart } from './charts/WorkRateScatterChart';

export function DashboardClient() {
  const matches = useLiveQuery(
    () => (typeof window === 'undefined' ? [] : db.matches.toArray()),
    [],
    undefined as MatchRecord[] | undefined
  );

  const [activeFormat, setActiveFormat] = useState<FormatFilter>('all');
  const [isBusy, setIsBusy] = useState(false);
  const [notice, setNotice] = useState<UploadNotice | null>(null);
  const [aiModalOpen, setAiModalOpen] = useState(false);
  const [clearModalOpen, setClearModalOpen] = useState(false);

  const allMatches = useMemo(() => matches ?? [], [matches]);

  const filteredMatches = useMemo(() => {
    if (activeFormat === 'all') return allMatches;
    return allMatches.filter((m) => m.format === activeFormat);
  }, [allMatches, activeFormat]);

  const kpis = useMemo(() => {
    if (filteredMatches.length === 0) {
      return {
        distance7dKm: 0,
        distance28dKm: 0,
        highIntensityShare28dPct: 0,
        minutes7d: 0,
        minutes28d: 0,
        matchCount7d: 0,
        matchCount28d: 0,
        avgWorkRateMPerMin: 0,
        avgHr: null,
        peakHr: null,
        effectiveMaxHr: 190,
        acwr: {
          ratio: null,
          status: 'insufficient' as const,
          label: 'No Baseline',
          acuteLoad: 0,
          chronicLoad: 0,
          total28dLoad: 0,
          acuteMatchCount: 0,
          chronicMatchCount: 0,
          anchoredToLatest: false,
          windowEndIso: '',
        },
      };
    }
    return computeOverviewKpis(filteredMatches);
  }, [filteredMatches]);

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const files = Array.from(fileList);
    if (files.length === 0) return;

    setIsBusy(true);
    setNotice(null);

    const parsedAll: MatchRecord[] = [];
    const errors: string[] = [];

    for (const file of files) {
      try {
        const parsed = await parseMatchFile(file);
        parsedAll.push(...parsed);
      } catch (err) {
        errors.push(
          err instanceof Error ? err.message : `Failed to parse "${file.name}".`
        );
      }
    }

    try {
      const { added, skipped } = await upsertMatchesDedup(parsedAll);

      if (errors.length > 0 && added === 0 && skipped === 0) {
        setNotice({
          kind: 'error',
          message: errors[0],
        });
      } else {
        const parts: string[] = [];
        if (added > 0) {
          parts.push(`Imported ${added} ${added === 1 ? 'match' : 'matches'}`);
        }
        if (skipped > 0) {
          parts.push(
            `${skipped} duplicate${skipped === 1 ? '' : 's'} skipped`
          );
        }
        if (errors.length > 0) {
          parts.push(`${errors.length} file error (${errors[0]})`);
        }

        setNotice({
          kind: errors.length > 0 ? 'info' : added > 0 ? 'success' : 'info',
          message:
            parts.join(' · ') || 'No new matches were found in selected files.',
        });
      }
    } catch (err) {
      setNotice({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to save matches to IndexedDB.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleLoadSampleData = async () => {
    setIsBusy(true);
    setNotice(null);
    try {
      const samples = generateSampleMatches();
      const { added, skipped } = await upsertMatchesDedup(samples);
      setNotice({
        kind: added > 0 ? 'success' : 'info',
        message:
          added > 0
            ? `Loaded ${added} sample matches (4 Tue 5-a-side, 4 Thu 8-a-side — 7 GPS + 1 indoor).`
            : `All ${skipped} sample matches are already loaded (deduplicated).`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to load sample football dataset.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleExportBackup = () => {
    const json = serializeBackup(allMatches);
    const blob = new Blob([json], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `postgame-clarity-backup-${new Date()
      .toISOString()
      .slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);

    setNotice({
      kind: 'success',
      message: `Exported JSON backup (${allMatches.length} matches).`,
    });
  };

  const handleImportBackup = async (file: File) => {
    setIsBusy(true);
    setNotice(null);
    try {
      const raw = await file.text();
      const parsed = parseAndValidateBackup(raw);
      const { added, skipped } = await restoreMatchesFromBackup(parsed);
      setNotice({
        kind: 'success',
        message: `Backup restored: ${added} added, ${skipped} existing synced.`,
      });
    } catch (err) {
      setNotice({
        kind: 'error',
        message:
          err instanceof Error ? err.message : 'Failed to restore JSON backup.',
      });
    } finally {
      setIsBusy(false);
    }
  };

  const handleConfirmClearAll = async () => {
    await clearAllMatches();
    setActiveFormat('all');
    setClearModalOpen(false);
    setNotice({
      kind: 'info',
      message: 'Cleared all matches from local IndexedDB storage.',
    });
  };

  const handleFormatChange = async (id: string, format: MatchFormat) => {
    await updateMatchFormat(id, format);
  };

  const isLoading = matches === undefined;

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        matchCount={allMatches.length}
        onOpenAiCoach={() => setAiModalOpen(true)}
        onExportBackup={handleExportBackup}
        onImportBackupFile={handleImportBackup}
        onRequestClearAll={() => setClearModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {isLoading ? (
          <div className="space-y-4">
            <div className="h-36 animate-pulse rounded-2xl bg-[#111824] border border-slate-400/10" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl bg-[#111824] border border-slate-400/10"
                />
              ))}
            </div>
          </div>
        ) : (
          <>
            <UploadZone
              compact={allMatches.length > 0}
              isBusy={isBusy}
              notice={notice}
              onFilesSelected={handleFilesSelected}
              onLoadSampleData={handleLoadSampleData}
              onDismissNotice={() => setNotice(null)}
            />

            {allMatches.length > 0 && (
              <>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                  <FormatFilterPills
                    activeFormat={activeFormat}
                    matches={allMatches}
                    onChange={setActiveFormat}
                  />
                  <p className="text-xs text-slate-400">
                    Zero-config defaults · HRmax 190 (auto-lifts to peak) · RHR 55 · High-intensity &gt;15 km/h
                  </p>
                </div>

                <KpiStrip kpis={kpis} />

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <WeeklyVolumeChart matches={filteredMatches} />
                  <HrZoneChart matches={filteredMatches} />
                </div>

                <WorkRateScatterChart matches={filteredMatches} />

                <MatchLog
                  matches={filteredMatches}
                  onFormatChange={handleFormatChange}
                />
              </>
            )}
          </>
        )}
      </main>

      <AiCoachModal
        open={aiModalOpen}
        matches={allMatches}
        onClose={() => setAiModalOpen(false)}
      />

      <ConfirmModal
        open={clearModalOpen}
        title="Clear all stored matches?"
        description={`This will permanently remove all ${allMatches.length} matches and post-match check-ins from your browser's IndexedDB. Export a JSON backup first if you want to keep a copy.`}
        confirmLabel="Clear All Data"
        onCancel={() => setClearModalOpen(false)}
        onConfirm={handleConfirmClearAll}
      />
    </div>
  );
}
