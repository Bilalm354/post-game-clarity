import Dexie, { type Table } from 'dexie';
import type { MatchCheckIn, MatchFormat, MatchRecord } from './types';

class PostGameClarityDB extends Dexie {
  matches!: Table<MatchRecord, string>;

  constructor() {
    super('postgame-clarity-v1');
    this.version(1).stores({
      matches: 'id, startTime, format',
    });
  }
}

export const db = new PostGameClarityDB();

export interface UpsertResult {
  added: number;
  skipped: number;
}

export async function upsertMatchesDedup(
  incoming: MatchRecord[]
): Promise<UpsertResult> {
  if (incoming.length === 0) {
    return { added: 0, skipped: 0 };
  }

  let added = 0;
  let skipped = 0;

  await db.transaction('rw', db.matches, async () => {
    const uniqueIncoming = new Map<string, MatchRecord>();
    for (const item of incoming) {
      if (!uniqueIncoming.has(item.id)) {
        uniqueIncoming.set(item.id, item);
      } else {
        skipped += 1;
      }
    }

    for (const [id, match] of uniqueIncoming.entries()) {
      const existing = await db.matches.get(id);
      if (existing) {
        skipped += 1;
      } else {
        await db.matches.put(match);
        added += 1;
      }
    }
  });

  return { added, skipped };
}

export async function restoreMatchesFromBackup(
  incoming: MatchRecord[]
): Promise<UpsertResult> {
  if (incoming.length === 0) {
    return { added: 0, skipped: 0 };
  }

  let added = 0;
  let skipped = 0;

  await db.transaction('rw', db.matches, async () => {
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

  return { added, skipped };
}

export async function updateMatchFormat(
  id: string,
  format: MatchFormat
): Promise<void> {
  await db.matches.update(id, { format });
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
