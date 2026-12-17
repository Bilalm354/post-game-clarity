'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { ChevronDown, ChevronUp, FileUp } from 'lucide-react';
import { computeOverviewKpis } from '@/lib/acwr';
import { parseAndValidateBackup, serializeBackup } from '@/lib/backup';
import { computeMatchBenchmark } from '@/lib/benchmarks';
import { buildDashboardCoachingActions } from '@/lib/coaching';
import {
  clearAllMatches,
  clearSampleMatches,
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
import { LatestMatchCard } from './LatestMatchCard';
import { MatchLog } from './MatchLog';
import { PerformanceSummaryCard } from './PerformanceSummaryCard';
import { PersonalBestsBar } from './PersonalBestsBar';
import { PinUnlockModal } from './PinUnlockModal';
import {
  UploadNoticeBanner,
  UploadZone,
  type UploadNotice,
} from './UploadZone';
import { HrZoneChart } from './charts/HrZoneChart';
import { WeeklyVolumeChart } from './charts/WeeklyVolumeChart';
import { WorkRateScatterChart } from './charts/WorkRateScatterChart';

type DashboardTab = 'overview' | 'trends' | 'matches';

const LAST_SYNC_STORAGE_KEY = 'pgc_last_garmin_sync';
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

  const [activeTab, setActiveTab] = useState<DashboardTab>('overview');
  const [activeFormat, setActiveFormat] = useState<FormatFilter>('all');
  const [showAdvancedScatter, setShowAdvancedScatter] = useState(false);
  const [isBusy, setIsBusy] = useState(false);
  const [isDraggingFile, setIsDraggingFile] = useState(false);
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

  const hasRealMatches = useMemo(
    () => allMatches.some((m) => m.source !== 'sample'),
    [allMatches]
  );

  const sampleCount = useMemo(
    () => allMatches.filter((m) => m.source === 'sample').length,
    [allMatches]
  );

  const filteredMatches = useMemo(() => {
    if (activeFormat === 'all') return allMatches;
    return allMatches.filter((m) => m.format === activeFormat);
  }, [allMatches, activeFormat]);

  const latestFilteredMatch = useMemo(() => {
    if (filteredMatches.length === 0) return null;
    return [...filteredMatches].sort(
      (a, b) =>
        new Date(b.startTime).getTime() - new Date(a.startTime).getTime()
    )[0];
  }, [filteredMatches]);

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

  const latestMatchBenchmark = useMemo(() => {
    if (!latestFilteredMatch) return undefined;
    return computeMatchBenchmark(latestFilteredMatch, allMatches);
  }, [latestFilteredMatch, allMatches]);

  const coachingActions = useMemo(
    () => buildDashboardCoachingActions(filteredMatches),
    [filteredMatches]
  );

  const missingPacingCount = useMemo(
    () =>
      allMatches.filter(
        (m) =>
          m.source === 'garmin' &&
          (!m.pacing || (m.hasGps && !m.gpsTrack.some((p) => p.half != null)))
      ).length,
    [allMatches]
  );

  const runGarminSync = useCallback(
    async (opts: { silent?: boolean; refreshPacing?: boolean } = {}) => {
      if (syncingRef.current) return;
      syncingRef.current = true;
      setGarminSyncing(true);
      if (!opts.silent) {
        setNotice(null);
      }

      try {
        const existing = await db.matches.toArray();
        const missingPacingList = opts.refreshPacing
          ? existing.filter(
              (m) =>
                m.source === 'garmin' &&
                (!m.pacing ||
                  (m.hasGps && !m.gpsTrack.some((p) => p.half != null)))
            )
          : [];
        const refreshTargetIds = new Set(missingPacingList.map((m) => m.id));
        const refreshTargetGarminIds = new Set(
          missingPacingList
            .map((m) => m.garminActivityId)
            .filter((v): v is string => typeof v === 'string' && v.length > 0)
        );

        const knownGarminIds = existing
          .map((m) => m.garminActivityId)
          .filter(
            (v): v is string =>
              typeof v === 'string' &&
              v.length > 0 &&
              !refreshTargetGarminIds.has(v)
          );
        const knownMatchIds = existing
          .map((m) => m.id)
          .filter((id) => !refreshTargetIds.has(id));

        const garminTimes = existing
          .filter((m) => m.source === 'garmin' || Boolean(m.garminActivityId))
          .map((m) => new Date(m.startTime).getTime())
          .filter((ms) => Number.isFinite(ms));

        const missingTimes = missingPacingList
          .map((m) => new Date(m.startTime).getTime())
          .filter((ms) => Number.isFinite(ms));

        const sinceMs =
          opts.refreshPacing && missingTimes.length > 0
            ? Math.min(...missingTimes) - TWO_DAYS_MS
            : !opts.silent
            ? Date.now() - ONE_EIGHTY_DAYS_MS
            : garminTimes.length > 0
            ? Math.max(...garminTimes) - TWO_DAYS_MS
            : Date.now() - ONE_EIGHTY_DAYS_MS;
        const sinceIso = new Date(sinceMs).toISOString();

        let startOffset = 0;
        let totalAdded = 0;
        let totalUpdated = 0;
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
            const { added, skipped, updated } = await upsertMatchesDedup(
              payload.matches,
              { enrichExisting: true }
            );
            totalAdded += added;
            totalUpdated += updated;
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

        if (opts.refreshPacing) {
          if (totalUpdated > 0 || totalAdded > 0) {
            const parts: string[] = [];
            if (totalUpdated > 0) {
              parts.push(
                `Updated pacing for ${totalUpdated} ${
                  totalUpdated === 1 ? 'match' : 'matches'
                }`
              );
            }
            if (totalAdded > 0) {
              parts.push(
                `synced ${totalAdded} new ${
                  totalAdded === 1 ? 'match' : 'matches'
                }`
              );
            }
            setNotice({
              kind: 'success',
              message: `${parts.join(' and ')} from Garmin Connect.`,
            });
          } else {
            setNotice({
              kind: 'info',
              message:
                'No additional pacing telemetry was returned for existing Garmin matches.',
            });
          }
        } else if (totalAdded > 0 || totalUpdated > 0) {
          const parts: string[] = [];
          if (totalAdded > 0) {
            parts.push(
              `Synced ${totalAdded} new football ${
                totalAdded === 1 ? 'match' : 'matches'
              }`
            );
          }
          if (totalUpdated > 0) {
            parts.push(
              `updated pacing for ${totalUpdated} existing ${
                totalUpdated === 1 ? 'match' : 'matches'
              }`
            );
          }
          setNotice({
            kind: 'success',
            message: `${parts.join(' and ')} from Garmin Connect.`,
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
    },
    []
  );

  useEffect(() => {
    let ignore = false;

    async function initDashboard() {
      const savedSyncRaw = window.localStorage.getItem(LAST_SYNC_STORAGE_KEY);
      const savedSyncMs = savedSyncRaw ? Number(savedSyncRaw) : null;
      if (!ignore && savedSyncMs && Number.isFinite(savedSyncMs)) {
        setLastGarminSyncMs(savedSyncMs);
      }

      try {
        const reconciled = await reconcileStoredMatches();
        if (
          !ignore &&
          (reconciled.removedSamples > 0 ||
            reconciled.updatedFormats > 0 ||
            reconciled.removedDrills > 0)
        ) {
          const notes: string[] = [];
          if (reconciled.removedSamples > 0) {
            notes.push(
              `removed ${reconciled.removedSamples} sample demo ${
                reconciled.removedSamples === 1 ? 'match' : 'matches'
              }`
            );
          }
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
    setGuideOpen((prev) => !prev);
  };

  const handleDismissGuide = () => {
    setGuideOpen(false);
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
      const { added, skipped, updated } = await upsertMatchesDedup(parsedAll, {
        enrichExisting: true,
      });

      if (errors.length > 0 && added === 0 && updated === 0 && skipped === 0) {
        setNotice({
          kind: 'error',
          message: errors[0],
        });
      } else {
        const parts: string[] = [];
        if (added > 0) {
          parts.push(`Imported ${added} ${added === 1 ? 'match' : 'matches'}`);
        }
        if (updated > 0) {
          parts.push(
            `updated pacing on ${updated} ${
              updated === 1 ? 'match' : 'matches'
            }`
          );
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
          kind:
            errors.length > 0
              ? 'info'
              : added > 0 || updated > 0
              ? 'success'
              : 'info',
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
            : 'Failed to save matches to this browser.',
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
      const { added, skipped, updated } = await upsertMatchesDedup(samples, {
        enrichExisting: true,
      });
      setNotice({
        kind: added > 0 || updated > 0 ? 'success' : 'info',
        message:
          added > 0
            ? `Loaded ${added} sample football matches.`
            : updated > 0
            ? `Updated pacing on ${updated} sample football matches.`
            : `All ${skipped} sample matches are already loaded.`,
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
      message: `Exported backup (${allMatches.length} matches).`,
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

  const handleClearSampleData = async () => {
    const removed = await clearSampleMatches();
    setActiveFormat('all');
    setActiveTab('overview');
    setNotice({
      kind: 'info',
      message: `Cleared ${removed} sample demo ${
        removed === 1 ? 'match' : 'matches'
      } from this browser.`,
    });
  };

  const handleConfirmClearAll = async () => {
    await clearAllMatches();
    setActiveFormat('all');
    setActiveTab('overview');
    setClearModalOpen(false);
    setNotice({
      kind: 'info',
      message: 'Cleared all matches from this browser.',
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
      message: `Removed "${removedTitle}" from this browser.`,
    });
  };

  const isLoading = matches === undefined;
  const lastSyncLabel = formatLastSyncTime(lastGarminSyncMs);

  const handleDashboardDragOver = (e: React.DragEvent<HTMLElement>) => {
    if (allMatches.length === 0) return;
    if (Array.from(e.dataTransfer.types).includes('Files')) {
      e.preventDefault();
      e.stopPropagation();
      setIsDraggingFile(true);
    }
  };

  const handleDashboardDragLeave = (e: React.DragEvent<HTMLElement>) => {
    if (e.currentTarget === e.target) {
      setIsDraggingFile(false);
    }
  };

  const handleDashboardDrop = (e: React.DragEvent<HTMLElement>) => {
    if (allMatches.length === 0) return;
    e.preventDefault();
    e.stopPropagation();
    setIsDraggingFile(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header
        matchCount={allMatches.length}
        garminStatus={garminStatus}
        garminSyncing={garminSyncing || isBusy}
        garminSyncLabel={lastSyncLabel}
        missingPacingCount={missingPacingCount}
        guideOpen={guideOpen}
        onToggleGuide={handleToggleGuide}
        onGarminAction={handleGarminAction}
        onRefreshPacing={() =>
          void runGarminSync({ silent: false, refreshPacing: true })
        }
        onGarminLock={handleGarminLock}
        onOpenAiCoach={() => setAiModalOpen(true)}
        onUploadMatchFiles={(files) => void handleFilesSelected(files)}
        onLoadSampleData={
          !hasRealMatches ? () => void handleLoadSampleData() : undefined
        }
        onExportBackup={handleExportBackup}
        onImportBackupFile={handleImportBackup}
        onRequestClearAll={() => setClearModalOpen(true)}
      />

      <main
        onDragOver={handleDashboardDragOver}
        onDragLeave={handleDashboardDragLeave}
        onDrop={handleDashboardDrop}
        className="mx-auto w-full max-w-6xl flex-1 space-y-5 px-4 py-6 sm:px-6 sm:py-8"
      >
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
        ) : allMatches.length === 0 ? (
          <UploadZone
            compact={false}
            isBusy={isBusy || garminSyncing}
            notice={notice}
            garminStatus={garminStatus}
            onConnectGarmin={() => setPinModalOpen(true)}
            onFilesSelected={handleFilesSelected}
            onLoadSampleData={handleLoadSampleData}
            onDismissNotice={() => setNotice(null)}
          />
        ) : (
          <>
            {isDraggingFile && (
              <div className="flex items-center justify-center gap-2 rounded-2xl border-2 border-dashed border-sky-400/70 bg-blue-950/40 px-4 py-6 text-sm font-medium text-sky-200">
                <FileUp className="h-4 w-4" />
                <span>Drop .fit or .csv match files anywhere to import</span>
              </div>
            )}

            <UploadNoticeBanner
              notice={notice}
              onDismiss={() => setNotice(null)}
            />

            {sampleCount > 0 && (
              <div
                role="status"
                className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-amber-400/45 bg-amber-500/15 px-4 py-2.5 text-xs text-amber-100"
              >
                <span>
                  Demo mode — showing {sampleCount} fictional sample{' '}
                  {sampleCount === 1 ? 'match' : 'matches'} (with example
                  check-in notes).
                </span>
                <button
                  type="button"
                  onClick={() => void handleClearSampleData()}
                  className="shrink-0 rounded-lg border border-amber-300/45 bg-[#0a101b] px-2.5 py-1 text-xs font-medium text-amber-200 transition-colors hover:border-amber-200 hover:text-white"
                >
                  Clear sample data
                </button>
              </div>
            )}

            {/* Primary tab navigation & format filter */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div
                role="tablist"
                aria-label="Dashboard sections"
                className="inline-flex w-fit items-center rounded-xl border border-slate-300/25 bg-[#0a101b] p-1"
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'overview'}
                  onClick={() => setActiveTab('overview')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === 'overview'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Overview
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'trends'}
                  onClick={() => setActiveTab('trends')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === 'trends'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Trends
                </button>
                <button
                  type="button"
                  role="tab"
                  aria-selected={activeTab === 'matches'}
                  onClick={() => setActiveTab('matches')}
                  className={`rounded-lg px-3.5 py-1.5 text-xs sm:text-sm font-medium transition-colors ${
                    activeTab === 'matches'
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-200 hover:text-white'
                  }`}
                >
                  Matches ({filteredMatches.length})
                </button>
              </div>

              <FormatFilterPills
                activeFormat={activeFormat}
                matches={allMatches}
                onChange={setActiveFormat}
              />
            </div>

            <DashboardGuide open={guideOpen} onClose={handleDismissGuide} />

            {activeTab === 'overview' && (
              <div className="space-y-5">
                {performanceSummary && (
                  <PerformanceSummaryCard
                    summary={performanceSummary}
                    coachingActions={coachingActions}
                    guideOpen={guideOpen}
                    onToggleGuide={handleToggleGuide}
                  />
                )}

                {latestFilteredMatch && (
                  <LatestMatchCard
                    match={latestFilteredMatch}
                    benchmark={latestMatchBenchmark}
                  />
                )}

                <KpiStrip kpis={kpis} />

                <PersonalBestsBar
                  matches={filteredMatches}
                  activeFormat={activeFormat}
                />

                <MatchLog
                  title="Recent Matches"
                  matches={filteredMatches}
                  limit={5}
                  totalCount={filteredMatches.length}
                  onViewAll={() => setActiveTab('matches')}
                  onFormatChange={handleFormatChange}
                  onRequestDelete={setPendingDeleteMatch}
                />
              </div>
            )}

            {activeTab === 'trends' && (
              <div className="space-y-5">
                <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                  <WeeklyVolumeChart matches={filteredMatches} />
                  <HrZoneChart matches={filteredMatches} />
                </div>

                <div className="space-y-3">
                  <button
                    type="button"
                    onClick={() => setShowAdvancedScatter((prev) => !prev)}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-300/30 bg-[#131c2e] px-3.5 py-2 text-xs font-medium text-slate-100 transition-colors hover:border-sky-400/50 hover:text-white"
                  >
                    {showAdvancedScatter ? (
                      <ChevronUp className="h-3.5 w-3.5 text-sky-300" />
                    ) : (
                      <ChevronDown className="h-3.5 w-3.5 text-sky-300" />
                    )}
                    <span>
                      {showAdvancedScatter
                        ? 'Hide Pace vs Heart Rate scatter chart'
                        : 'Show Pace vs Heart Rate scatter chart'}
                    </span>
                  </button>

                  {showAdvancedScatter && (
                    <WorkRateScatterChart matches={filteredMatches} />
                  )}
                </div>
              </div>
            )}

            {activeTab === 'matches' && (
              <MatchLog
                matches={filteredMatches}
                onFormatChange={handleFormatChange}
                onRequestDelete={setPendingDeleteMatch}
              />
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
        description={`This will permanently remove all ${allMatches.length} matches and post-match check-ins from this browser. Export a JSON backup first if you want to keep a copy.`}
        confirmLabel="Clear All Data"
        onCancel={() => setClearModalOpen(false)}
        onConfirm={handleConfirmClearAll}
      />

      <ConfirmModal
        open={pendingDeleteMatch !== null}
        title={`Remove "${pendingDeleteMatch?.title ?? 'match'}"?`}
        description="This removes this session and its check-in notes from this browser."
        confirmLabel="Remove Match"
        onCancel={() => setPendingDeleteMatch(null)}
        onConfirm={handleConfirmDeleteSingle}
      />
    </div>
  );
}
