import Dexie, { type Table } from 'dexie';
import { isNonMatchDrillTitle } from './garmin/filter';
import { estimatePitchFootprint, inferMatchFormat } from './metrics';
import type { MatchCheckIn, MatchFormat, MatchRecord } from './types';

class PostGameClarityDB extends Dexie {
  matches!: Table<MatchRecord, string>;

  constructor() {
    super('postgame-clarity-v1');
    this.version(1).stores({
      matches: 'id, startTime, format',
    });
    this.version(2).stores({
      matches: 'id, startTime, format, garminActivityId',
    });
  }
}

export const db = new PostGameClarityDB();

export interface UpsertResult {
  added: number;
  skipped: number;
  updated: number;
}

function buildEnrichmentPatch(
  existing: MatchRecord,
  incoming: MatchRecord
): Partial<MatchRecord> | null {
  const patch: Partial<MatchRecord> = {};
  let hasChanges = false;

  if (incoming.garminActivityId && !existing.garminActivityId) {
    patch.garminActivityId = incoming.garminActivityId;
    hasChanges = true;
  }

  if (incoming.pacing && !existing.pacing) {
    patch.pacing = incoming.pacing;
    hasChanges = true;
  }

  const existingHasHalves = existing.gpsTrack.some((p) => p.half != null);
  const incomingHasHalves = incoming.gpsTrack.some((p) => p.half != null);
  if (
    incoming.hasGps &&
    incoming.gpsTrack.length >= 10 &&
    !existingHasHalves &&
    incomingHasHalves
  ) {
    patch.gpsTrack = incoming.gpsTrack;
    hasChanges = true;
  }

  if (incoming.pitchFootprint && !existing.pitchFootprint) {
    patch.pitchFootprint = incoming.pitchFootprint;
    hasChanges = true;
  }

  if (
    existing.source === 'sample' &&
    incoming.source === 'sample' &&
    existing.checkIn.result == null &&
    existing.checkIn.position == null &&
    existing.checkIn.surface == null &&
    (incoming.checkIn.result != null ||
      incoming.checkIn.position != null ||
      incoming.checkIn.surface != null)
  ) {
    patch.checkIn = {
      ...existing.checkIn,
      result: incoming.checkIn.result,
      score: incoming.checkIn.score,
      goals: incoming.checkIn.goals,
      assists: incoming.checkIn.assists,
      position: incoming.checkIn.position,
      surface: incoming.checkIn.surface,
    };
    hasChanges = true;
  }

  return hasChanges ? patch : null;
}

export async function upsertMatchesDedup(
  incoming: MatchRecord[],
  options?: { enrichExisting?: boolean }
): Promise<UpsertResult> {
  if (incoming.length === 0) {
    return { added: 0, skipped: 0, updated: 0 };
  }

  let added = 0;
  let skipped = 0;
  let updated = 0;
  const enrichExisting = options?.enrichExisting ?? false;

  await db.transaction('rw', db.matches, async () => {
    const uniqueIncoming = new Map<string, MatchRecord>();
    const seenGarminIds = new Set<string>();
    for (const item of incoming) {
      if (
        uniqueIncoming.has(item.id) ||
        (item.garminActivityId && seenGarminIds.has(item.garminActivityId))
      ) {
        skipped += 1;
        continue;
      }
      uniqueIncoming.set(item.id, item);
      if (item.garminActivityId) {
        seenGarminIds.add(item.garminActivityId);
      }
    }

    if (incoming.some((m) => m.source !== 'sample')) {
      const existingAll = await db.matches.toArray();
      for (const existing of existingAll) {
        if (existing.source === 'sample') {
          await db.matches.delete(existing.id);
        }
      }
    }

    for (const [id, match] of uniqueIncoming.entries()) {
      const existingById = await db.matches.get(id);
      if (existingById) {
        if (enrichExisting) {
          const patch = buildEnrichmentPatch(existingById, match);
          if (patch) {
            await db.matches.update(existingById.id, patch);
            updated += 1;
            continue;
          }
        } else if (match.garminActivityId && !existingById.garminActivityId) {
          await db.matches.update(id, {
            garminActivityId: match.garminActivityId,
          });
        }
        skipped += 1;
        continue;
      }

      if (match.garminActivityId) {
        const existingByGarmin = await db.matches
          .where('garminActivityId')
          .equals(match.garminActivityId)
          .first();
        if (existingByGarmin) {
          if (enrichExisting) {
            const patch = buildEnrichmentPatch(existingByGarmin, match);
            if (patch) {
              await db.matches.update(existingByGarmin.id, patch);
              updated += 1;
              continue;
            }
          }
          skipped += 1;
          continue;
        }
      }

      await db.matches.put(match);
      added += 1;
    }
  });

  return { added, skipped, updated };
}

export async function restoreMatchesFromBackup(
  incoming: MatchRecord[]
): Promise<UpsertResult> {
  if (incoming.length === 0) {
    return { added: 0, skipped: 0, updated: 0 };
  }

  let added = 0;
  let skipped = 0;

  await db.transaction('rw', db.matches, async () => {
    if (incoming.some((m) => m.source !== 'sample')) {
      const existingAll = await db.matches.toArray();
      for (const existing of existingAll) {
        if (existing.source === 'sample') {
          await db.matches.delete(existing.id);
        }
      }
    }

    for (const match of incoming) {
      const existing = await db.matches.get(match.id);
      if (existing) {
        // Update check-in / format if backup carries newer edits, while still counting dedup
        await db.matches.put({
          ...match,
          format: match.format,
          checkIn: match.checkIn,
        });
        skipped += 1;
      } else {
        await db.matches.put(match);
        added += 1;
      }
    }
  });

  return { added, skipped, updated: 0 };
}

export async function clearSampleMatches(): Promise<number> {
  let removed = 0;
  await db.transaction('rw', db.matches, async () => {
    const all = await db.matches.toArray();
    for (const m of all) {
      if (m.source === 'sample') {
        await db.matches.delete(m.id);
        removed += 1;
      }
    }
  });
  return removed;
}

export async function updateMatchFormat(
  id: string,
  format: MatchFormat
): Promise<void> {
  await db.matches.update(id, { format, formatLocked: true });
}

export interface ReconcileStoredResult {
  updatedFormats: number;
  updatedFootprints: number;
  removedDrills: number;
  removedSamples: number;
}

/**
 * Non-destructively reconciles existing local matches after classifier upgrades:
 * - Removes demo sample matches automatically whenever any real match exists.
 * - Removes previously synced empty Garmin non-match drills (e.g. "Football Skills")
 *   unless the user added check-in notes/ratings.
 * - Computes GPS pitch footprint & refines format unless the user locked format manually.
 */
export async function reconcileStoredMatches(): Promise<ReconcileStoredResult> {
  let updatedFormats = 0;
  let updatedFootprints = 0;
  let removedDrills = 0;
  let removedSamples = 0;

  await db.transaction('rw', db.matches, async () => {
    const all = await db.matches.toArray();
    const hasRealMatches = all.some((m) => m.source !== 'sample');

    for (const m of all) {
      if (hasRealMatches && m.source === 'sample') {
        await db.matches.delete(m.id);
        removedSamples += 1;
        continue;
      }

      const hasCheckInData =
        m.checkIn.rpe != null ||
        m.checkIn.legFreshness != null ||
        m.checkIn.notes.trim().length > 0;

      if (
        m.source === 'garmin' &&
        !m.hasGps &&
        m.distanceM === 0 &&
        isNonMatchDrillTitle(m.title) &&
        !hasCheckInData
      ) {
        await db.matches.delete(m.id);
        removedDrills += 1;
        continue;
      }

      if (m.hasGps && m.gpsTrack.length >= 20 && !m.pitchFootprint) {
        const fp = estimatePitchFootprint(m.gpsTrack);
        if (fp) {
          const nextFormat = m.formatLocked
            ? m.format
            : inferMatchFormat({
                fileName: m.sourceFileName,
                title: m.title,
                durationSec: m.durationSec,
                distanceM: m.distanceM,
                pitchFootprint: fp,
              });
          const formatChanged = nextFormat !== m.format;
          await db.matches.update(m.id, {
            pitchFootprint: fp,
            ...(formatChanged ? { format: nextFormat } : {}),
          });
          updatedFootprints += 1;
          if (formatChanged) {
            updatedFormats += 1;
          }
        }
      }
    }
  });

  return { updatedFormats, updatedFootprints, removedDrills, removedSamples };
}

export async function updateMatchCheckIn(
  id: string,
  checkIn: MatchCheckIn
): Promise<void> {
  await db.matches.update(id, {
    checkIn: {
      ...checkIn,
      updatedAt: new Date().toISOString(),
    },
  });
}

export async function deleteMatch(id: string): Promise<void> {
  await db.matches.delete(id);
}

export async function clearAllMatches(): Promise<void> {
  await db.matches.clear();
}
