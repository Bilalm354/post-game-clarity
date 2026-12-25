'use client';

import { useState } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowLeft,
  Check,
  Clock,
  Gauge,
  HeartPulse,
  MapPinOff,
  Minus,
  Plus,
  Save,
  Target,
  Trash2,
  Zap,
} from 'lucide-react';
import {
  computeMatchBenchmark,
  type BenchmarkTone,
} from '@/lib/benchmarks';
import { buildMatchCoachingActions } from '@/lib/coaching';
import {
  HR_ZONE_META,
  MATCH_FORMATS,
  MATCH_RESULTS,
  PITCH_SURFACES,
  PLAYER_POSITIONS,
  SPEED_ZONE_META,
} from '@/lib/constants';
import {
  db,
  deleteMatch,
  updateMatchCheckIn,
  updateMatchFormat,
  upsertMatchesDedup,
} from '@/lib/db';
import type {
  GarminSyncResponse,
  MatchCheckIn,
  MatchFormat,
  MatchRecord,
  MatchResult,
  PitchSurface,
  PlayerPosition,
} from '@/lib/types';
import { CoachingFocusList } from './CoachingFocusList';
import { ConfirmModal } from './ConfirmModal';
import { DiaryPills } from './DiaryPills';
import { Header } from './Header';
import { MatchPacingCard } from './MatchPacingCard';
import { PitchCanvas } from './PitchCanvas';

interface CheckInFormProps {
  matchId: string;
  initialCheckIn: MatchCheckIn;
}

const RPE_LABELS: Record<number, string> = {
  1: 'Very Easy',
  2: 'Easy',
  3: 'Moderate',
  4: 'Somewhat Hard',
  5: 'Hard',
  6: 'Hard+',
  7: 'Very Hard',
  8: 'Very Hard+',
  9: 'Near Max',
  10: 'Maximal',
};

const FRESHNESS_LABELS: Record<number, string> = {
  1: 'Heavy / Sore',
  2: 'Fatigued',
  3: 'Manageable',
  4: 'Good',
  5: 'Snappy / Fresh',
};

const RESULT_BUTTON_LABELS: Record<MatchResult, { label: string; active: string }> = {
  W: {
    label: 'Win',
    active: 'border-emerald-400 bg-emerald-600/35 text-emerald-100',
  },
  D: {
    label: 'Draw',
    active: 'border-slate-300 bg-slate-600/40 text-white',
  },
  L: {
    label: 'Loss',
    active: 'border-red-400 bg-red-600/35 text-red-100',
  },
};

function CheckInForm({ matchId, initialCheckIn }: CheckInFormProps) {
  const [result, setResult] = useState<MatchResult | null>(
    initialCheckIn.result ?? null
  );
  const [score, setScore] = useState<string>(initialCheckIn.score ?? '');
  const [goals, setGoals] = useState<number | null>(
    initialCheckIn.goals ?? null
  );
  const [assists, setAssists] = useState<number | null>(
    initialCheckIn.assists ?? null
  );
  const [position, setPosition] = useState<PlayerPosition | null>(
    initialCheckIn.position ?? null
  );
  const [surface, setSurface] = useState<PitchSurface | null>(
    initialCheckIn.surface ?? null
  );
  const [rpe, setRpe] = useState<number | null>(initialCheckIn.rpe);
  const [legFreshness, setLegFreshness] = useState<number | null>(
    initialCheckIn.legFreshness
  );
  const [notes, setNotes] = useState<string>(initialCheckIn.notes);
  const [saving, setSaving] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      await updateMatchCheckIn(matchId, {
        rpe,
        legFreshness,
        result,
        score: score.trim() || undefined,
        goals,
        assists,
        position,
        surface,
        notes: notes.trim(),
      });
      setSavedNotice(true);
      setTimeout(() => setSavedNotice(false), 2200);
    } finally {
      setSaving(false);
    }
  };

  return (
    <form
      onSubmit={handleSave}
      className="surface-card rounded-2xl p-4 sm:p-6 space-y-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-white">
            Match Diary &amp; Check-In
          </h2>
          <p className="text-xs text-slate-200">
            Saved privately on this device and included in your Next Game Focus and AI Coach brief
          </p>
        </div>
        {initialCheckIn.updatedAt && (
          <span className="text-[11px] text-slate-200 telemetry-num">
            Updated{' '}
            {new Date(initialCheckIn.updatedAt).toLocaleDateString('en-US', {
              month: 'short',
              day: 'numeric',
            })}
          </span>
        )}
      </div>

      {/* Quick Match Diary: Result + Score + Goals/Assists */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div>
          <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200">
            Result
          </span>
          <div className="grid grid-cols-3 gap-1.5">
            {MATCH_RESULTS.map((val) => {
              const active = result === val;
              const meta = RESULT_BUTTON_LABELS[val];
              return (
                <button
                  key={val}
                  type="button"
                  onClick={() => setResult(active ? null : val)}
                  aria-pressed={active}
                  className={`rounded-lg border py-2 text-xs font-semibold transition-colors ${
                    active
                      ? meta.active
                      : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-slate-200/50 hover:text-white'
                  }`}
                >
                  {meta.label}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <label
            htmlFor="match-score"
            className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200"
          >
            Score (optional)
          </label>
          <input
            id="match-score"
            type="text"
            inputMode="text"
            maxLength={12}
            value={score}
            onChange={(e) => setScore(e.target.value)}
            placeholder="e.g. 5-3"
            className="w-full rounded-lg border border-slate-300/30 bg-[#0a101b] px-3 py-2 font-mono text-sm text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
          />
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200">
            Goals
          </span>
          <div className="flex items-center justify-between rounded-lg border border-slate-300/30 bg-[#0a101b] px-2 py-1">
            <button
              type="button"
              aria-label="Decrease goals"
              onClick={() =>
                setGoals((prev) =>
                  prev == null || prev <= 0 ? null : prev - 1
                )
              }
              className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="telemetry-num font-mono text-sm font-semibold text-white">
              {goals ?? 0}
            </span>
            <button
              type="button"
              aria-label="Increase goals"
              onClick={() => setGoals((prev) => (prev ?? 0) + 1)}
              className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200">
            Assists
          </span>
          <div className="flex items-center justify-between rounded-lg border border-slate-300/30 bg-[#0a101b] px-2 py-1">
            <button
              type="button"
              aria-label="Decrease assists"
              onClick={() =>
                setAssists((prev) =>
                  prev == null || prev <= 0 ? null : prev - 1
                )
              }
              className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Minus className="h-3.5 w-3.5" />
            </button>
            <span className="telemetry-num font-mono text-sm font-semibold text-white">
              {assists ?? 0}
            </span>
            <button
              type="button"
              aria-label="Increase assists"
              onClick={() => setAssists((prev) => (prev ?? 0) + 1)}
              className="rounded-md p-1.5 text-slate-200 transition-colors hover:bg-slate-800 hover:text-white"
            >
              <Plus className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>
      </div>

      {/* Position & Surface pills */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
        <div>
          <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200">
            Position
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PLAYER_POSITIONS.map((pos) => {
              const active = position === pos;
              return (
                <button
                  key={pos}
                  type="button"
                  onClick={() => setPosition(active ? null : pos)}
                  aria-pressed={active}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-blue-400 bg-blue-600 text-white'
                      : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-slate-200/50 hover:text-white'
                  }`}
                >
                  {pos}
                </button>
              );
            })}
          </div>
        </div>

        <div>
          <span className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200">
            Pitch Surface
          </span>
          <div className="flex flex-wrap gap-1.5">
            {PITCH_SURFACES.map((surf) => {
              const active = surface === surf;
              return (
                <button
                  key={surf}
                  type="button"
                  onClick={() => setSurface(active ? null : surf)}
                  aria-pressed={active}
                  className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                    active
                      ? 'border-sky-400 bg-sky-600/35 text-sky-100'
                      : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-slate-200/50 hover:text-white'
                  }`}
                >
                  {surf}
                </button>
              );
            })}
          </div>
        </div>
      </div>

      {/* RPE 1-10 */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-medium uppercase tracking-wider text-slate-200">
            How hard did it feel? (1-10)
          </label>
          <span className="text-xs font-medium text-sky-300 telemetry-num">
            {rpe != null ? `${rpe}/10 · ${RPE_LABELS[rpe]}` : 'Not rated'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-1.5 sm:grid-cols-10">
          {Array.from({ length: 10 }, (_, idx) => idx + 1).map((val) => {
            const active = rpe === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setRpe(active ? null : val)}
                aria-pressed={active}
                className={`telemetry-num rounded-lg border py-2 font-mono text-sm font-semibold transition-colors ${
                  active
                    ? 'border-blue-400 bg-blue-600 text-white'
                    : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-slate-200/50 hover:text-white'
                }`}
              >
                {val}
              </button>
            );
          })}
        </div>
      </div>

      {/* Leg Freshness 1-5 */}
      <div>
        <div className="mb-2 flex items-center justify-between">
          <label className="text-xs font-medium uppercase tracking-wider text-slate-200">
            Leg Freshness (1-5)
          </label>
          <span className="text-xs font-medium text-emerald-300 telemetry-num">
            {legFreshness != null
              ? `${legFreshness}/5 · ${FRESHNESS_LABELS[legFreshness]}`
              : 'Not rated'}
          </span>
        </div>
        <div className="grid grid-cols-5 gap-2">
          {Array.from({ length: 5 }, (_, idx) => idx + 1).map((val) => {
            const active = legFreshness === val;
            return (
              <button
                key={val}
                type="button"
                onClick={() => setLegFreshness(active ? null : val)}
                aria-pressed={active}
                className={`rounded-lg border px-2 py-2 text-center transition-colors ${
                  active
                    ? 'border-emerald-400/80 bg-emerald-600/30 text-emerald-100'
                    : 'border-slate-300/30 bg-[#0a101b] text-slate-100 hover:border-slate-200/50 hover:text-white'
                }`}
              >
                <span className="block font-mono text-sm font-semibold telemetry-num">
                  {val}
                </span>
                <span className="hidden sm:block text-[10px] text-slate-200 truncate">
                  {FRESHNESS_LABELS[val]}
                </span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Notes */}
      <div>
        <label
          htmlFor="match-notes"
          className="mb-2 block text-xs font-medium uppercase tracking-wider text-slate-200"
        >
          Match Notes (tactics, soreness, boots)
        </label>
        <textarea
          id="match-notes"
          rows={3}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="e.g., High pressing intensity in second half, calves tight on 3G turf..."
          className="w-full rounded-xl border border-slate-300/30 bg-[#0a101b] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-400 focus:border-blue-400 focus:outline-none"
        />
      </div>

      <div className="flex items-center justify-end gap-3">
        {savedNotice && (
          <span className="inline-flex items-center gap-1 text-xs font-medium text-emerald-300">
            <Check className="h-3.5 w-3.5" />
            Saved
          </span>
        )}
        <button
          type="submit"
          disabled={saving}
          className="inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white transition-colors hover:bg-blue-500 disabled:opacity-50"
        >
          <Save className="h-4 w-4" />
          <span>{saving ? 'Saving...' : 'Save Diary & Check-In'}</span>
        </button>
      </div>
    </form>
  );
}

interface MatchDetailClientProps {
  matchId: string;
}

const BENCHMARK_CHIP_STYLES: Record<BenchmarkTone, string> = {
  emerald: 'border-emerald-400/50 bg-emerald-500/20 text-emerald-200',
  sky: 'border-sky-400/45 bg-sky-500/15 text-sky-200',
  amber: 'border-amber-400/50 bg-amber-500/20 text-amber-200',
  slate: 'border-slate-300/30 bg-slate-600/20 text-slate-200',
};

export function MatchDetailClient({ matchId }: MatchDetailClientProps) {
  const router = useRouter();
  const [deleteModalOpen, setDeleteModalOpen] = useState(false);
  const [refreshingPacing, setRefreshingPacing] = useState(false);
  const [pacingNotice, setPacingNotice] = useState<{
    kind: 'success' | 'info' | 'error';
    message: string;
  } | null>(null);

  const queryResult = useLiveQuery(
    async (): Promise<{
      match: MatchRecord | undefined;
      allMatches: MatchRecord[];
    }> => {
      if (typeof window === 'undefined') {
        return { match: undefined, allMatches: [] };
      }
      const [match, allMatches] = await Promise.all([
        db.matches.get(matchId),
        db.matches.toArray(),
      ]);
      return { match, allMatches };
    },
    [matchId],
    undefined as
      | { match: MatchRecord | undefined; allMatches: MatchRecord[] }
      | undefined
  );

  const isLoading = queryResult === undefined;
  const match = queryResult?.match;
  const allMatches = queryResult?.allMatches ?? [];
  const benchmark = match ? computeMatchBenchmark(match, allMatches) : null;
  const coachingActions = match
    ? buildMatchCoachingActions(match, allMatches)
    : [];

  const handleDelete = async () => {
    await deleteMatch(matchId);
    setDeleteModalOpen(false);
    router.push('/');
  };

  const handleRefreshMatchPacing = async () => {
    if (!match || refreshingPacing) return;
    setRefreshingPacing(true);
    setPacingNotice(null);

    try {
      const existing = await db.matches.toArray();
      const knownGarminIds = existing
        .map((m) => m.garminActivityId)
        .filter(
          (v): v is string =>
            typeof v === 'string' &&
            v.length > 0 &&
            v !== match.garminActivityId
        );
      const knownMatchIds = existing
        .map((m) => m.id)
        .filter((id) => id !== match.id);

      const startMs = new Date(match.startTime).getTime();
      const twoDaysMs = 2 * 24 * 60 * 60 * 1000;
      const sinceMs = Number.isFinite(startMs)
        ? startMs - twoDaysMs
        : Date.now() - 180 * 24 * 60 * 60 * 1000;
      const sinceIso = new Date(sinceMs).toISOString();

      let startOffset = 0;
      let totalUpdated = 0;
      let totalAdded = 0;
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
          setPacingNotice({
            kind: 'error',
            message:
              'Garmin is not connected in this browser. Connect Garmin on the Dashboard first, then retry.',
          });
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
          const { added, updated } = await upsertMatchesDedup(payload.matches, {
            enrichExisting: true,
          });
          totalAdded += added;
          totalUpdated += updated;
          for (const m of payload.matches) {
            if (m.garminActivityId) knownGarminIds.push(m.garminActivityId);
            knownMatchIds.push(m.id);
          }

          const matchedTarget = payload.matches.some(
            (m) =>
              m.id === match.id ||
              (Boolean(match.garminActivityId) &&
                m.garminActivityId === match.garminActivityId)
          );
          if (matchedTarget) {
            break;
          }
        }

        batches += 1;
        if (!payload.hasMore) break;
        startOffset = payload.nextOffset;
      }

      const refreshed = await db.matches.get(match.id);
      if (refreshed?.pacing) {
        setPacingNotice({
          kind: 'success',
          message: 'Updated 5-minute pacing and half splits from Garmin.',
        });
      } else if (totalUpdated > 0 || totalAdded > 0) {
        setPacingNotice({
          kind: 'info',
          message:
            'Synced latest Garmin data, but this session did not have enough telemetry records for 5-minute pacing.',
        });
      } else {
        setPacingNotice({
          kind: 'info',
          message:
            'No updated .fit telemetry stream was returned by Garmin for this match.',
        });
      }
    } catch (err) {
      setPacingNotice({
        kind: 'error',
        message:
          err instanceof Error
            ? err.message
            : 'Failed to refresh pacing from Garmin.',
      });
    } finally {
      setRefreshingPacing(false);
    }
  };

  return (
    <div className="min-h-screen flex flex-col">
      <Header matchCount={match ? 1 : 0} isDetailPage />

      <main className="mx-auto w-full max-w-6xl flex-1 space-y-6 px-4 py-6 sm:px-6 sm:py-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <Link
            href="/"
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300/30 bg-[#131c2e] px-3 py-1.5 text-xs sm:text-sm font-medium text-slate-100 transition-colors hover:border-slate-200/50 hover:text-white"
          >
            <ArrowLeft className="h-4 w-4" />
            <span>Back to Dashboard</span>
          </Link>

          {match && (
            <button
              type="button"
              onClick={() => setDeleteModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-red-400/40 bg-red-500/20 px-3 py-1.5 text-xs font-medium text-red-200 transition-colors hover:bg-red-500/30"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>Delete Match</span>
            </button>
          )}
        </div>

        {isLoading ? (
          <div className="space-y-4">
            <div className="h-28 animate-pulse rounded-2xl bg-[#131c2e] border border-slate-300/20" />
            <div className="h-72 animate-pulse rounded-2xl bg-[#131c2e] border border-slate-300/20" />
          </div>
        ) : !match ? (
          <div className="surface-card rounded-2xl p-8 text-center">
            <h1 className="text-xl font-semibold text-white">
              Match not found
            </h1>
            <p className="mt-2 text-sm text-slate-200">
              This match is not in your local IndexedDB store (it may have been cleared or belongs to another browser).
            </p>
            <Link
              href="/"
              className="mt-5 inline-flex items-center gap-2 rounded-xl bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-500"
            >
              <ArrowLeft className="h-4 w-4" />
              <span>Return to Dashboard</span>
            </Link>
          </div>
        ) : (
          <>
            {/* Match Hero Header */}
            <section className="surface-card rounded-2xl p-5 sm:p-6">
              <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs text-slate-200">
                    <span>
                      {new Date(match.startTime).toLocaleString('en-US', {
                        weekday: 'short',
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                        timeZone: 'UTC',
                      })}{' '}
                      UTC
                    </span>
                    <span>·</span>
                    <span className="uppercase font-mono text-sky-300">
                      {match.source === 'garmin' ? 'Garmin Sync' : match.source}
                    </span>
                    {match.source === 'sample' && (
                      <span className="inline-flex items-center rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-semibold text-amber-200">
                        Sample Demo
                      </span>
                    )}
                    {match.pitchFootprint && (
                      <span className="inline-flex items-center rounded border border-sky-400/40 bg-sky-500/15 px-1.5 py-0.5 font-mono text-[11px] font-medium text-sky-200 telemetry-num">
                        ~{match.pitchFootprint.lengthM}×{match.pitchFootprint.widthM}m GPS pitch
                      </span>
                    )}
                    {!match.hasGps && (
                      <span className="inline-flex items-center gap-1 rounded border border-amber-400/45 bg-amber-500/20 px-1.5 py-0.5 text-[11px] font-medium text-amber-200">
                        <MapPinOff className="h-3 w-3" />
                        Indoor / No GPS
                      </span>
                    )}
                  </div>
                  <h1 className="mt-1 truncate text-xl sm:text-2xl font-semibold tracking-tight text-white">
                    {match.title}
                  </h1>
                  <div className="mt-2">
                    <DiaryPills checkIn={match.checkIn} />
                  </div>
                </div>

                <div className="flex items-center gap-2.5">
                  <label
                    htmlFor="detail-format-select"
                    className="text-xs font-medium text-slate-200"
                  >
                    Format:
                  </label>
                  <select
                    id="detail-format-select"
                    value={match.format}
                    onChange={(e) =>
                      updateMatchFormat(
                        match.id,
                        e.target.value as MatchFormat
                      )
                    }
                    className="rounded-lg border border-slate-300/35 bg-[#0a101b] px-3 py-1.5 text-sm font-medium text-white focus:border-blue-400 focus:outline-none"
                  >
                    {MATCH_FORMATS.map((fmt) => (
                      <option key={fmt} value={fmt}>
                        {fmt}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              {/* Detail KPI Strip */}
              <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                <div className="surface-well rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-200">
                    <span>Duration</span>
                    <Clock className="h-3.5 w-3.5 text-blue-300" />
                  </div>
                  <p className="mt-1.5 telemetry-num font-mono text-xl font-semibold text-white">
                    {Math.round(match.durationSec / 60)} min
                  </p>
                </div>

                <div className="surface-well rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-200">
                    <span>Distance</span>
                    <Gauge className="h-3.5 w-3.5 text-sky-300" />
                  </div>
                  <p className="mt-1.5 telemetry-num font-mono text-xl font-semibold text-white">
                    {match.distanceM > 0
                      ? `${(match.distanceM / 1000).toFixed(2)} km`
                      : '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200 telemetry-num">
                    {match.workRateMPerMin > 0
                      ? `${match.workRateMPerMin.toFixed(1)} m/min`
                      : 'No GPS speed'}
                  </p>
                </div>

                <div className="surface-well rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-200">
                    <span>Fast Running</span>
                    <Zap className="h-3.5 w-3.5 text-amber-300" />
                  </div>
                  <p className="mt-1.5 telemetry-num font-mono text-xl font-semibold text-white">
                    {match.hasGps ? `${match.sprintBursts} sprints` : '—'}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200 telemetry-num">
                    {match.distanceM > 0
                      ? `${(match.highIntensityDistanceM / 1000).toFixed(2)} km >15 · Max ${match.maxSpeedKmh} km/h`
                      : 'No speed data'}
                  </p>
                </div>

                <div className="surface-well rounded-xl p-3.5">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-200">
                    <span>Heart Rate</span>
                    <HeartPulse className="h-3.5 w-3.5 text-rose-300" />
                  </div>
                  <p className="mt-1.5 telemetry-num font-mono text-xl font-semibold text-white">
                    {match.avgHr ?? '—'}
                    {match.avgHr != null ? ' bpm' : ''}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200 telemetry-num">
                    Peak {match.peakHr ?? '—'} · Max {match.effectiveMaxHr}
                  </p>
                </div>

                <div className="surface-well rounded-xl p-3.5 col-span-2 sm:col-span-1">
                  <div className="flex items-center justify-between text-[11px] uppercase tracking-wider text-slate-200">
                    <span>Effort Score</span>
                  </div>
                  <p className="mt-1.5 telemetry-num font-mono text-xl font-semibold text-sky-300">
                    {match.trimp}
                    {match.trimpEstimated && (
                      <span className="ml-1.5 rounded bg-slate-800 px-1.5 py-0.5 text-[10px] font-normal text-slate-200">
                        est.
                      </span>
                    )}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-200">
                    {match.trimpEstimated
                      ? 'Estimated without HR'
                      : 'Heart rate × duration (TRIMP)'}
                  </p>
                </div>
              </div>

              {benchmark &&
                (benchmark.chips.length > 0 || benchmark.shiftHeadline) && (
                  <div className="mt-4 flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-300/20 pt-3.5">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-300">
                        vs Your {match.format} Avg
                      </span>
                      {benchmark.chips.map((chip) => (
                        <span
                          key={chip.label}
                          className={`telemetry-num rounded-md border px-2 py-0.5 text-[11px] font-semibold ${
                            BENCHMARK_CHIP_STYLES[chip.tone]
                          }`}
                        >
                          {chip.label}
                        </span>
                      ))}
                      {benchmark.pbs
                        .filter(
                          (pb) => !benchmark.chips.some((c) => c.label === pb.label)
                        )
                        .map((pb) => (
                          <span
                            key={pb.key}
                            className="telemetry-num rounded-md border border-emerald-400/45 bg-emerald-500/15 px-2 py-0.5 text-[11px] font-semibold text-emerald-200"
                          >
                            {pb.label}
                          </span>
                        ))}
                    </div>
                    {benchmark.shiftHeadline && (
                      <span className="text-xs text-slate-200">
                        {benchmark.shiftHeadline}
                      </span>
                    )}
                  </div>
                )}
            </section>

            {/* Match Pacing & Fade */}
            <MatchPacingCard
              match={match}
              isRefreshing={refreshingPacing}
              refreshNotice={pacingNotice}
              onRefreshFromGarmin={handleRefreshMatchPacing}
            />

            {/* Deterministic Next Game Focus */}
            {coachingActions.length > 0 && (
              <section
                aria-label="Next game focus"
                className="surface-card rounded-2xl p-4 sm:p-6 space-y-3"
              >
                <div className="flex items-center gap-2">
                  <Target className="h-4 w-4 text-sky-300" />
                  <h2 className="text-base font-semibold text-white">
                    Next Game Focus
                  </h2>
                </div>
                <CoachingFocusList actions={coachingActions} />
              </section>
            )}

            {/* Where You Ran (or automatic Indoor / No-GPS Notice) */}
            <PitchCanvas
              key={match.id}
              hasGps={match.hasGps}
              gpsTrack={match.gpsTrack}
              spikesFiltered={match.gpsSpikesFiltered}
              pitchFootprint={match.pitchFootprint}
            />

            {/* HR Zone & Speed Zone Split Bars */}
            <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
              {/* HR Zone Split Bars */}
              <section className="surface-card rounded-2xl p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Heart Rate Effort
                  </h2>
                  <p className="text-xs text-slate-200 telemetry-num">
                    Based on {match.effectiveMaxHr} bpm Max HR ceiling
                  </p>
                </div>

                {!match.hasHr ? (
                  <div className="surface-well rounded-xl p-5 text-center text-xs text-slate-200">
                    No heart rate sensor data recorded for this session.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {HR_ZONE_META.map((zone) => {
                      const pct = match.hrZones[zone.key];
                      const sec = match.hrZones.seconds?.[zone.key];
                      return (
                        <div key={zone.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-white">
                              {zone.label}{' '}
                              <span className="text-slate-300">{zone.range}</span>
                            </span>
                            <span className="telemetry-num font-mono text-white">
                              {pct}%
                              {sec != null ? ` · ${Math.round(sec / 60)}m` : ''}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0a101b] border border-slate-300/15">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: zone.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              {/* Speed Zone Split Bars */}
              <section className="surface-card rounded-2xl p-4 sm:p-6 space-y-4">
                <div>
                  <h2 className="text-base font-semibold text-white">
                    Running Speed Breakdown
                  </h2>
                  <p className="text-xs text-slate-200 telemetry-num">
                    Distance covered walking, jogging, running, and sprinting
                  </p>
                </div>

                {match.distanceM <= 0 ? (
                  <div className="surface-well rounded-xl p-5 text-center text-xs text-slate-200">
                    No distance / velocity telemetry recorded for this session.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {SPEED_ZONE_META.map((zone) => {
                      const pct = match.speedZones[zone.key];
                      const distM = match.speedZones.distanceM?.[zone.key];
                      return (
                        <div key={zone.key} className="space-y-1">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-white">
                              {zone.label}{' '}
                              <span className="text-slate-300">{zone.range}</span>
                            </span>
                            <span className="telemetry-num font-mono text-white">
                              {pct}%
                              {distM != null
                                ? ` · ${(distM / 1000).toFixed(2)} km`
                                : ''}
                            </span>
                          </div>
                          <div className="h-2.5 w-full overflow-hidden rounded-full bg-[#0a101b] border border-slate-300/15">
                            <div
                              className="h-full rounded-full transition-all"
                              style={{
                                width: `${pct}%`,
                                backgroundColor: zone.color,
                              }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>

            {/* Editable Post-Match Check-In */}
            <CheckInForm
              key={`${match.id}:${match.checkIn.updatedAt ?? 'initial'}:${match.checkIn.result ?? ''}:${match.checkIn.position ?? ''}:${match.checkIn.surface ?? ''}`}
              matchId={match.id}
              initialCheckIn={match.checkIn}
            />
          </>
        )}
      </main>

      <ConfirmModal
        open={deleteModalOpen}
        title="Delete this match?"
        description="This match and its post-match notes will be removed from this browser."
        confirmLabel="Delete Match"
        onCancel={() => setDeleteModalOpen(false)}
        onConfirm={handleDelete}
      />
    </div>
  );
}
