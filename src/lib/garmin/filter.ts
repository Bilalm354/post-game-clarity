export interface GarminActivityTypeInfo {
  typeId?: number;
  typeKey?: string;
  parentTypeId?: number;
}

export interface GarminActivitySummary {
  activityId: number | string;
  activityName?: string | null;
  startTimeGMT?: string | null;
  startTimeLocal?: string | null;
  beginTimestamp?: number | null;
  duration?: number | null;
  elapsedDuration?: number | null;
  movingDuration?: number | null;
  distance?: number | null;
  averageHR?: number | null;
  maxHR?: number | null;
  averageSpeed?: number | null;
  maxSpeed?: number | null;
  activityType?: GarminActivityTypeInfo | string | null;
}

const FOOTBALL_TYPE_KEYS = new Set([
  'soccer',
  'football',
  'futsal',
  'indoor_soccer',
  'beach_soccer',
  'street_soccer',
  'outdoor_soccer',
]);

const FOOTBALL_TITLE_REGEX =
  /\b(football|soccer|futsal|5\s*-?\s*a\s*-?\s*side|5v5|6\s*-?\s*a\s*-?\s*side|6v6|7\s*-?\s*a\s*-?\s*side|7v7|8\s*-?\s*a\s*-?\s*side|8v8|9\s*-?\s*a\s*-?\s*side|9v9|11\s*-?\s*a\s*-?\s*side|11v11)\b/i;

export const NON_MATCH_DRILL_REGEX =
  /\b(skills?|drills?|warm\s*-?\s*up|cool\s*-?\s*down|stretch(ing)?|mobility|recovery|gym|strength|juggling|conditioning|training)\b/i;

export function isNonMatchDrillTitle(title: string): boolean {
  return NON_MATCH_DRILL_REGEX.test(title.trim());
}

export function getGarminActivityTypeKey(
  activity: GarminActivitySummary
): string {
  if (!activity.activityType) return '';
  if (typeof activity.activityType === 'string') {
    return activity.activityType.trim().toLowerCase();
  }
  return (activity.activityType.typeKey ?? '').trim().toLowerCase();
}

/**
 * Parses Garmin GMT/epoch activity timestamps strictly as UTC Date instances.
 */
export function parseGarminStartTime(
  activity: GarminActivitySummary
): Date | null {
  if (activity.startTimeGMT) {
    const raw = activity.startTimeGMT.trim();
    if (raw.length > 0) {
      const hasZone = /([zZ]|[+-]\d{2}:?\d{2})$/.test(raw);
      const isoLike = raw.includes('T') ? raw : raw.replace(' ', 'T');
      const d = new Date(hasZone ? isoLike : `${isoLike}Z`);
      if (Number.isFinite(d.getTime())) {
        return d;
      }
    }
  }

  if (
    activity.beginTimestamp != null &&
    Number.isFinite(activity.beginTimestamp) &&
    activity.beginTimestamp > 0
  ) {
    const d = new Date(activity.beginTimestamp);
    if (Number.isFinite(d.getTime())) {
      return d;
    }
  }

  if (activity.startTimeLocal) {
    const raw = activity.startTimeLocal.trim();
    const d = new Date(raw.includes('T') ? raw : raw.replace(' ', 'T'));
    if (Number.isFinite(d.getTime())) {
      return d;
    }
  }

  return null;
}

/**
 * Matches Garmin football/soccer sport types PLUS title keyword fallback
 * (e.g., indoor matches logged under Cardio/Other with titles like "Tuesday 5v5"),
 * while filtering out non-match drills like "Football Skills".
 */
export function isFootballActivity(activity: GarminActivitySummary): boolean {
  const typeKey = getGarminActivityTypeKey(activity);
  const title = (activity.activityName ?? '').trim();
  const durationSec =
    activity.duration ?? activity.elapsedDuration ?? activity.movingDuration ?? null;

  if (typeKey === 'american_football') {
    return false;
  }

  const isSoccerSportType =
    Boolean(typeKey) &&
    (FOOTBALL_TYPE_KEYS.has(typeKey) ||
      typeKey.includes('soccer') ||
      typeKey.includes('futsal'));

  if (isSoccerSportType) {
    if (durationSec != null && durationSec < 600 && isNonMatchDrillTitle(title)) {
      return false;
    }
    return true;
  }

  if (isNonMatchDrillTitle(title)) {
    return false;
  }

  if (durationSec != null && durationSec < 900) {
    return false;
  }

  return FOOTBALL_TITLE_REGEX.test(title);
}
