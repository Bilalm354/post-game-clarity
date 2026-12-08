function fnv1a32(input: string, seed: number): number {
  let hash = seed >>> 0;
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i);
    hash = Math.imul(hash, 0x01000193) >>> 0;
  }
  return hash >>> 0;
}

/**
 * Generates a deterministic match ID from start time (UTC minute resolution)
 * and match duration (rounded seconds), ensuring re-uploading the same .fit
 * or .csv export produces the exact same ID and never duplicates.
 */
export function generateMatchId(
  startTime: Date | string,
  durationSec: number
): string {
  const date = startTime instanceof Date ? startTime : new Date(startTime);
  const ms = date.getTime();
  const safeMs = Number.isFinite(ms) ? ms : 0;
  const startEpochMinutes = Math.floor(safeMs / 60_000);
  const roundedDurationSec = Math.round(
    Number.isFinite(durationSec) && durationSec > 0 ? durationSec : 0
  );

  const canonical = `pgc-v1:${startEpochMinutes}:${roundedDurationSec}`;
  const reverseCanonical = `${roundedDurationSec}:${startEpochMinutes}:pgc-v1`;

  const h1 = fnv1a32(canonical, 0x811c9dc5);
  const h2 = fnv1a32(reverseCanonical, 0x9e3779b1);

  return `m_${h1.toString(16).padStart(8, '0')}${h2.toString(16).padStart(8, '0')}`;
}
