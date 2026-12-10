'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { computeOverviewKpis } from '@/lib/acwr';
import { parseAndValidateBackup, serializeBackup } from '@/lib/backup';
import {
  clearAllMatches,
  db,
  deleteMatch,
  reconcileStoredMatches,
  restoreMatchesFromBackup,
  updateMatchFormat,
  upsertMatchesDedup,
} from '@/lib/db';
import { buildPerformanceSummary } from '@/lib/insights';
import { parseMatchFile } from '@/lib/parsers';
import { generateSampleMatches } from '@/lib/sampleData';
import type {
  FormatFilter,
  GarminSyncResponse,
  GarminSyncStatus,
  MatchFormat,
  MatchRecord,
} from '@/lib/types';
import { AiCoachModal } from './AiCoachModal';
import { ConfirmModal } from './ConfirmModal';
import { DashboardGuide } from './DashboardGuide';
import { FormatFilterPills } from './FormatFilterPills';
import { Header } from './Header';
import { KpiStrip } from './KpiStrip';
import { MatchLog } from './MatchLog';
import { PerformanceSummaryCard } from './PerformanceSummaryCard';
import { PinUnlockModal } from './PinUnlockModal';
import { UploadZone, type UploadNotice } from './UploadZone';
import { HrZoneChart } from './charts/HrZoneChart';
import { WeeklyVolumeChart } from './charts/WeeklyVolumeChart';
import { WorkRateScatterChart } from './charts/WorkRateScatterChart';

const LAST_SYNC_STORAGE_KEY = 'pgc_last_garmin_sync';
const GUIDE_DISMISSED_STORAGE_KEY = 'pgc_guide_dismissed';
const AUTO_SYNC_COOLDOWN_MS = 10 * 60 * 1000; // 10 minutes
const ONE_EIGHTY_DAYS_MS = 180 * 24 * 60 * 60 * 1000;
const TWO_DAYS_MS = 2 * 24 * 60 * 60 * 1000;

function formatLastSyncTime(ms: number | null): string | null {
  if (!ms || !Number.isFinite(ms)) return null;
  return new Date(ms).toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
  });
}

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
  const [pendingDeleteMatch, setPendingDeleteMatch] =
    useState<MatchRecord | null>(null);

  const [garminStatus, setGarminStatus] = useState<GarminSyncStatus | null>(null);
  const [garminSyncing, setGarminSyncing] = useState(false);
  const [lastGarminSyncMs, setLastGarminSyncMs] = useState<number | null>(null);
  const [pinModalOpen, setPinModalOpen] = useState(false);
  const [guideOpen, setGuideOpen] = useState(false);

  const autoSyncTriggeredRef = useRef(false);
  const syncingRef = useRef(false);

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
          lowBaseline: false,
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

  const performanceSummary = useMemo(() => {
    if (filteredMatches.length === 0) return null;
    return buildPerformanceSummary(filteredMatches);
  }, [filteredMatches]);

  const runGarminSync = useCallback(async (opts: { silent?: boolean } = {}) => {
    if (syncingRef.current) return;
    syncingRef.current = true;
    setGarminSyncing(true);
    if (!opts.silent) {
      setNotice(null);
    }

    try {
      const existing = await db.matches.toArray();
      const knownGarminIds = existing
        .map((m) => m.garminActivityId)
        .filter((v): v is string => typeof v === 'string' && v.length > 0);
      const knownMatchIds = existing.map((m) => m.id);

      const garminTimes = existing
        .filter((m) => m.source === 'garmin' || Boolean(m.garminActivityId))
        .map((m) => new Date(m.startTime).getTime())
        .filter((ms) => Number.isFinite(ms));

      const sinceMs = !opts.silent
        ? Date.now() - ONE_EIGHTY_DAYS_MS
        : garminTimes.length > 0
        ? Math.max(...garminTimes) - TWO_DAYS_MS
        : Date.now() - ONE_EIGHTY_DAYS_MS;
      const sinceIso = new Date(sinceMs).toISOString();

      let startOffset = 0;
      let totalAdded = 0;
      let totalSkipped = 0;
      let batches = 0;

      while (batches < 6) {
        const res = await fetch('/api/garmin/sync', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            sinceIso,
            knownGarminIds,
            knownMatchIds,
            startOffset,
          }),
        });

        if (res.status === 401) {
          setGarminStatus((prev) =>
            prev ? { ...prev, connected: false } : prev
          );
          if (!opts.silent) {
            setPinModalOpen(true);
          }
          return;
        }

        const payload = (await res.json()) as GarminSyncResponse & {
          error?: string;
        };

        if (!res.ok) {
          throw new Error(
            payload.error ?? `Garmin sync failed (${res.status}).`
          );
        }

        if (payload.matches.length > 0) {
          const { added, skipped } = await upsertMatchesDedup(payload.matches);
          totalAdded += added;
          totalSkipped += skipped;
          for (const m of payload.matches) {
            if (m.garminActivityId) knownGarminIds.push(m.garminActivityId);
            knownMatchIds.push(m.id);
          }
        } else {
          totalSkipped += payload.skippedCount;
        }

        batches += 1;
        if (!payload.hasMore) break;
        startOffset = payload.nextOffset;
      }

      const now = Date.now();
      window.localStorage.setItem(LAST_SYNC_STORAGE_KEY, String(now));
      setLastGarminSyncMs(now);

      if (totalAdded > 0) {
        setNotice({
          kind: 'success',
          message: `Synced ${totalAdded} new football ${
            totalAdded === 1 ? 'match' : 'matches'
          } from Garmin Connect.`,
        });
      } else if (!opts.silent) {
        setNotice({
          kind: 'info',
          message:
            totalSkipped > 0
              ? `Garmin Connect is up to date (${totalSkipped} already synced).`
              : 'Garmin Connect is up to date — no new football matches found.',
        });
      }
    } catch (err) {
      setNotice({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Garmin sync failed. Check your Personal API key.',
      });
    } finally {
      syncingRef.current = false;
      setGarminSyncing(false);
    }
  }, []);

  useEffect(() => {
    let ignore = false;

    async function initDashboard() {
      const dismissed =
        window.localStorage.getItem(GUIDE_DISMISSED_STORAGE_KEY) === '1';
      if (!ignore && !dismissed) {
        setGuideOpen(true);
      }

      const savedSyncRaw = window.localStorage.getItem(LAST_SYNC_STORAGE_KEY);
      const savedSyncMs = savedSyncRaw ? Number(savedSyncRaw) : null;
      if (!ignore && savedSyncMs && Number.isFinite(savedSyncMs)) {
        setLastGarminSyncMs(savedSyncMs);
      }

      try {
        const reconciled = await reconcileStoredMatches();
        if (!ignore && (reconciled.updatedFormats > 0 || reconciled.removedDrills > 0)) {
          const notes: string[] = [];
          if (reconciled.updatedFormats > 0) {
            notes.push(
              `refined ${reconciled.updatedFormats} match ${
                reconciled.updatedFormats === 1 ? 'format' : 'formats'
              } from GPS pitch size`
            );
          }
          if (reconciled.removedDrills > 0) {
            notes.push(
              `removed ${reconciled.removedDrills} non-match drill${
                reconciled.removedDrills === 1 ? '' : 's'
              }`
            );
          }
          setNotice({
            kind: 'info',
            message: `Auto-updated local matches: ${notes.join(' · ')}.`,
          });
        }
      } catch {
        // Non-fatal IndexedDB reconciliation error
      }

      try {
        const res = await fetch('/api/garmin/status', { cache: 'no-store' });
        if (!res.ok || ignore) return;
        const status = (await res.json()) as GarminSyncStatus;
        if (ignore) return;
        setGarminStatus(status);

        if (status.connected && !autoSyncTriggeredRef.current) {
          const isStale =
            !savedSyncMs ||
            !Number.isFinite(savedSyncMs) ||
            Date.now() - savedSyncMs > AUTO_SYNC_COOLDOWN_MS;
          if (isStale) {
            autoSyncTriggeredRef.current = true;
            await runGarminSync({ silent: true });
          }
        }
      } catch {
        // Offline or local static preview without server routes
      }
    }

    void initDashboard();
    return () => {
      ignore = true;
    };
  }, [runGarminSync]);

  const handleToggleGuide = () => {
    setGuideOpen((prev) => {
      const next = !prev;
      window.localStorage.setItem(
        GUIDE_DISMISSED_STORAGE_KEY,
        next ? '0' : '1'
      );
      return next;
    });
  };

  const handleDismissGuide = () => {
    setGuideOpen(false);
    window.localStorage.setItem(GUIDE_DISMISSED_STORAGE_KEY, '1');
  };

  const handleGarminAction = () => {
    if (!garminStatus) return;
    if (!garminStatus.connected) {
      setPinModalOpen(true);
      return;
    }
    void runGarminSync({ silent: false });
  };

  const handleGarminConnected = async () => {
    setPinModalOpen(false);
    setGarminStatus((prev) =>
      prev
        ? { ...prev, connected: true }
        : { connected: true, hasEnvKey: false }
    );
    await runGarminSync({ silent: false });
  };

  const handleGarminLock = async () => {
    try {
      await fetch('/api/garmin/lock', { method: 'POST' });
    } catch {
      // Ignore network errors on disconnect
    }
    setGarminStatus((prev) => (prev ? { ...prev, connected: false } : prev));
    setNotice({
      kind: 'info',
      message: 'Disconnected Garmin key from this browser.',
    });
  };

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

  const handleConfirmDeleteSingle = async () => {
    if (!pendingDeleteMatch) return;
    const removedTitle = pendingDeleteMatch.title;
    await deleteMatch(pendingDeleteMatch.id);
    setPendingDeleteMatch(null);
    setNotice({
      kind: 'info',
      message: `Removed "${removedTitle}" from local storage.`,
    });
  };

  const isLoading = matches === undefined;
  const lastSyncLabel = formatLastSyncTime(lastGarminSyncMs);

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        matchCount={allMatches.length}
        garminStatus={garminStatus}
        garminSyncing={garminSyncing}
        garminSyncLabel={lastSyncLabel}
        guideOpen={guideOpen}
        onToggleGuide={handleToggleGuide}
        onGarminAction={handleGarminAction}
        onGarminLock={handleGarminLock}
        onOpenAiCoach={() => setAiModalOpen(true)}
        onExportBackup={handleExportBackup}
        onImportBackupFile={handleImportBackup}
        onRequestClearAll={() => setClearModalOpen(true)}
      />

      <main className="mx-auto w-full max-w-7xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        {isLoading ? (
          <div className="space-y-4">
            <div className="h-36 animate-pulse rounded-2xl bg-[#131c2e] border border-slate-300/20" />
            <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div
                  key={i}
                  className="h-28 animate-pulse rounded-2xl bg-[#131c2e] border border-slate-300/20"
                />
              ))}
            </div>
          </div>
        ) : (
          <>
            <UploadZone
              compact={allMatches.length > 0}
              isBusy={isBusy || garminSyncing}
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
                  <p className="text-xs text-slate-200">
                    {lastSyncLabel && garminStatus?.connected
                      ? `Garmin synced ${lastSyncLabel} · `
                      : ''}
                    Defaults: 190 HRmax · 55 RHR · Fast &gt;15 km/h
                  </p>
                </div>

                {performanceSummary && (
                  <PerformanceSummaryCard
                    summary={performanceSummary}
                    guideOpen={guideOpen}
                    onToggleGuide={handleToggleGuide}
                  />
                )}

                <DashboardGuide open={guideOpen} onClose={handleDismissGuide} />

                <KpiStrip kpis={kpis} />

                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <WeeklyVolumeChart matches={filteredMatches} />
                  <HrZoneChart matches={filteredMatches} />
                </div>

                <WorkRateScatterChart matches={filteredMatches} />

                <MatchLog
                  matches={filteredMatches}
                  onFormatChange={handleFormatChange}
                  onRequestDelete={setPendingDeleteMatch}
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

      {garminStatus && (
        <PinUnlockModal
          open={pinModalOpen}
          onClose={() => setPinModalOpen(false)}
          onConnected={handleGarminConnected}
        />
      )}

      <ConfirmModal
        open={clearModalOpen}
        title="Clear all stored matches?"
        description={`This will permanently remove all ${allMatches.length} matches and post-match check-ins from your browser's IndexedDB. Export a JSON backup first if you want to keep a copy.`}
        confirmLabel="Clear All Data"
        onCancel={() => setClearModalOpen(false)}
        onConfirm={handleConfirmClearAll}
      />

      <ConfirmModal
        open={pendingDeleteMatch !== null}
        title={`Remove "${pendingDeleteMatch?.title ?? 'match'}"?`}
        description="This removes this session and its check-in notes from your browser's local IndexedDB storage."
        confirmLabel="Remove Match"
        onCancel={() => setPendingDeleteMatch(null)}
        onConfirm={handleConfirmDeleteSingle}
      />
    </div>
  );
}
