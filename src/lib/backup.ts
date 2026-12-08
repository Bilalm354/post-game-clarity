import { MATCH_FORMATS } from './constants';
import type { BackupPayload, MatchFormat, MatchRecord } from './types';

function isValidFormat(value: unknown): value is MatchFormat {
  return typeof value === 'string' && (MATCH_FORMATS as readonly string[]).includes(value);
}

function isObject(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function serializeBackup(matches: MatchRecord[]): string {
  const payload: BackupPayload = {
    app: 'PostGameClarity',
    version: 1,
    exportedAt: new Date().toISOString(),
    matches,
  };
  return JSON.stringify(payload, null, 2);
}

export function parseAndValidateBackup(rawJson: string): MatchRecord[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    throw new Error('Backup file is not valid JSON.');
  }

  let candidateList: unknown;
  if (Array.isArray(parsed)) {
    candidateList = parsed;
  } else if (isObject(parsed) && Array.isArray(parsed.matches)) {
    candidateList = parsed.matches;
  } else {
    throw new Error(
      'Invalid backup format. Expected a PostGameClarity JSON export.'
    );
  }

  if (!Array.isArray(candidateList)) {
    throw new Error('Backup contains no matches array.');
  }

  const validMatches: MatchRecord[] = [];
  for (const item of candidateList) {
    if (!isObject(item)) continue;
    if (
      typeof item.id !== 'string' ||
      typeof item.startTime !== 'string' ||
      typeof item.durationSec !== 'number' ||
      typeof item.trimp !== 'number' ||
      !isValidFormat(item.format)
    ) {
      continue;
    }

    validMatches.push(item as unknown as MatchRecord);
  }

  if (validMatches.length === 0 && candidateList.length > 0) {
    throw new Error('No valid match records found in backup file.');
  }

  return validMatches;
}
