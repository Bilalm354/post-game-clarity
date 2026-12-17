import FitParser, { type ParsedFit } from 'fit-file-parser';
import {
  GPS_SPIKE_SPEED_KMH,
  MAX_GAP_SEC,
  PACING_MIN_SPAN_SEC,
} from '../constants';
import { computeMatchMetrics } from '../metrics';
import type { GpsPoint, MatchRecord, MatchSource, TelemetrySample } from '../types';

type ExtendedParsedRecord = NonNullable<ParsedFit['records']>[number] & {
  elapsed_time?: number;
  timer_time?: number;
};

function haversineMeters(
  lat1: number,
  lon1: number,
  lat2: number,
  lon2: number
): number {
  const R = 6_371_000;
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(lat2 - lat1);
  const dLon = toRad(lon2 - lon1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) *
      Math.cos(toRad(lat2)) *
      Math.sin(dLon / 2) *
      Math.sin(dLon / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

function isValidCoord(lat?: number | null, lon?: number | null): boolean {
  if (
    lat == null ||
    lon == null ||
    !Number.isFinite(lat) ||
    !Number.isFinite(lon)
  ) {
    return false;
  }
  if (Math.abs(lat) > 90 || Math.abs(lon) > 180) return false;
  if (Math.abs(lat) < 0.001 && Math.abs(lon) < 0.001) return false;
  return true;
}

function downsampleTrack(points: GpsPoint[], maxPoints = 480): GpsPoint[] {
  if (points.length <= maxPoints) return points;
  const result: GpsPoint[] = [];
  const step = (points.length - 1) / (maxPoints - 1);
  for (let i = 0; i < maxPoints; i += 1) {
    const idx = Math.round(i * step);
    result.push(points[idx]);
  }
  return result;
}

function cleanFileBaseName(fileName?: string): string {
  if (!fileName) return '';
  return fileName
    .replace(/\.(fit|csv)$/i, '')
    .replace(/[_-]+/g, ' ')
    .trim();
}

function toArrayBuffer(input: ArrayBuffer | Uint8Array): ArrayBuffer {
  if (input instanceof ArrayBuffer) {
    return input;
  }
  const copy = new Uint8Array(input.byteLength);
  copy.set(input);
  return copy.buffer;
}

export interface ParseFitOptions {
  titleOverride?: string;
  sourceOverride?: MatchSource;
  garminActivityId?: string;
}

export async function parseFitBuffer(
  buffer: ArrayBuffer | Uint8Array,
  fileName?: string,
  options?: ParseFitOptions
): Promise<MatchRecord> {
  const parser = new FitParser({
    force: true,
    speedUnit: 'km/h',
    lengthUnit: 'm',
    mode: 'list',
    elapsedRecordField: true,
  });

  const arrayBuffer = toArrayBuffer(buffer);
  const parsed = await parser.parseAsync(arrayBuffer);

  const session = parsed.sessions?.[0];
  const records = parsed.records ?? [];

  if (!session && records.length === 0) {
    throw new Error(
      `FIT file${fileName ? ` "${fileName}"` : ''} contains no session or telemetry records.`
    );
  }

  const firstRecordTs = records.find((r) => r.timestamp instanceof Date)?.timestamp;
  const lastRecordTs = [...records]
    .reverse()
    .find((r) => r.timestamp instanceof Date)?.timestamp;

  const startTime: Date =
    session?.start_time instanceof Date
      ? session.start_time
      : firstRecordTs ??
        (parsed.activity?.timestamp instanceof Date
          ? parsed.activity.timestamp
          : new Date());

  const startMs = startTime.getTime();

  let durationSec = 0;
  if (
    session?.total_timer_time != null &&
    Number.isFinite(session.total_timer_time) &&
    session.total_timer_time > 0
  ) {
    durationSec = session.total_timer_time;
  } else if (
    session?.total_elapsed_time != null &&
    Number.isFinite(session.total_elapsed_time) &&
    session.total_elapsed_time > 0
  ) {
    durationSec = session.total_elapsed_time;
  } else if (firstRecordTs && lastRecordTs) {
    durationSec = Math.max(
      1,
      (lastRecordTs.getTime() - firstRecordTs.getTime()) / 1000
    );
  } else {
    durationSec = Math.max(1, records.length);
  }

  const samples: TelemetrySample[] = [];
  const rawGpsPoints: Array<GpsPoint & { tsSec: number }> = [];
  let lastValidGps: { lat: number; lon: number; tsSec: number } | null = null;
  let extraSpikesFiltered = 0;

  for (let i = 0; i < records.length; i += 1) {
    const r = records[i] as ExtendedParsedRecord;
    let timestampSec = i;
    if (r.timestamp instanceof Date) {
      timestampSec = Math.max(0, (r.timestamp.getTime() - startMs) / 1000);
    } else if (
      r.elapsed_time != null &&
      Number.isFinite(r.elapsed_time)
    ) {
      timestampSec = r.elapsed_time;
    } else if (r.timer_time != null && Number.isFinite(r.timer_time)) {
      timestampSec = r.timer_time;
    }

    let speedKmh: number | null =
      r.enhanced_speed != null && Number.isFinite(r.enhanced_speed)
        ? r.enhanced_speed
        : r.speed != null && Number.isFinite(r.speed)
        ? r.speed
        : null;

    const hr =
      r.heart_rate != null && Number.isFinite(r.heart_rate)
        ? r.heart_rate
        : null;

    const lat = r.position_lat ?? null;
    const lon = r.position_long ?? null;

    if (isValidCoord(lat, lon) && lat != null && lon != null) {
      let teleportSpike = false;
      if (lastValidGps) {
        const dt = timestampSec - lastValidGps.tsSec;
        if (dt > 0 && dt <= MAX_GAP_SEC) {
          const distM = haversineMeters(
            lastValidGps.lat,
            lastValidGps.lon,
            lat,
            lon
          );
          const derivedKmh = (distM / dt) * 3.6;
          if (speedKmh == null) {
            speedKmh = derivedKmh;
          } else if (
            derivedKmh > GPS_SPIKE_SPEED_KMH &&
            speedKmh <= GPS_SPIKE_SPEED_KMH
          ) {
            teleportSpike = true;
            extraSpikesFiltered += 1;
          }
        }
      }

      if (
        !teleportSpike &&
        (speedKmh == null || speedKmh <= GPS_SPIKE_SPEED_KMH)
      ) {
        rawGpsPoints.push({
          lat,
          lon,
          speedKmh:
            speedKmh != null && Number.isFinite(speedKmh)
              ? Math.max(0, Math.round(speedKmh * 10) / 10)
              : 0,
          tsSec: timestampSec,
        });
        lastValidGps = { lat, lon, tsSec: timestampSec };
      }
    }

    samples.push({
      timestampSec,
      speedKmh,
      hr,
      lat,
      lon,
      distanceM:
        r.distance != null && Number.isFinite(r.distance) ? r.distance : null,
    });
  }

  let taggedGpsPoints: GpsPoint[];
  if (rawGpsPoints.length >= 2) {
    let minTs = rawGpsPoints[0].tsSec;
    let maxTs = rawGpsPoints[0].tsSec;
    for (const pt of rawGpsPoints) {
      if (pt.tsSec < minTs) minTs = pt.tsSec;
      if (pt.tsSec > maxTs) maxTs = pt.tsSec;
    }
    const spanSec = maxTs - minTs;
    if (spanSec >= PACING_MIN_SPAN_SEC) {
      const halfSplitSec = minTs + spanSec / 2;
      taggedGpsPoints = rawGpsPoints.map(({ lat, lon, speedKmh, tsSec }) => ({
        lat,
        lon,
        speedKmh,
        half: tsSec < halfSplitSec ? 1 : 2,
      }));
    } else {
      taggedGpsPoints = rawGpsPoints.map(({ lat, lon, speedKmh }) => ({
        lat,
        lon,
        speedKmh,
      }));
    }
  } else {
    taggedGpsPoints = rawGpsPoints.map(({ lat, lon, speedKmh }) => ({
      lat,
      lon,
      speedKmh,
    }));
  }

  const gpsTrack = downsampleTrack(taggedGpsPoints, 480);

  const sessionAvgSpeed =
    session?.enhanced_avg_speed ?? session?.avg_speed ?? null;
  const sessionMaxSpeed =
    session?.enhanced_max_speed ?? session?.max_speed ?? null;

  const baseTitle = cleanFileBaseName(fileName);
  const sportLabel =
    session?.sport_profile_name?.trim() ||
    (session?.sub_sport && String(session.sub_sport) !== 'generic'
      ? String(session.sub_sport).replace(/_/g, ' ')
      : '');

  const title =
    options?.titleOverride?.trim() ||
    (baseTitle && !/^\d+$/.test(baseTitle)
      ? baseTitle
      : sportLabel || 'Football Match');

  return computeMatchMetrics({
    title,
    startTime,
    durationSec,
    source: options?.sourceOverride ?? 'fit',
    sourceFileName: fileName,
    garminActivityId: options?.garminActivityId,
    samples,
    gpsTrack,
    hasGpsOverride: gpsTrack.length >= 10,
    totalDistanceOverrideM:
      session?.total_distance != null && Number.isFinite(session.total_distance)
        ? session.total_distance
        : null,
    avgHrOverride:
      session?.avg_heart_rate != null && Number.isFinite(session.avg_heart_rate)
        ? session.avg_heart_rate
        : null,
    peakHrOverride:
      session?.max_heart_rate != null && Number.isFinite(session.max_heart_rate)
        ? session.max_heart_rate
        : null,
    avgSpeedOverrideKmh: sessionAvgSpeed,
    maxSpeedOverrideKmh: sessionMaxSpeed,
    extraSpikesFiltered,
  });
}
