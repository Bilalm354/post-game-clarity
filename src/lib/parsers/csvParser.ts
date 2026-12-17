import Papa from 'papaparse';
import { GPS_SPIKE_SPEED_KMH, PACING_MIN_SPAN_SEC } from '../constants';
import { computeMatchMetrics } from '../metrics';
import type { GpsPoint, MatchRecord, TelemetrySample } from '../types';

type CsvRow = Record<string, string | undefined>;

function cleanCell(value: string | undefined): string {
  if (!value) return '';
  const trimmed = value.trim();
  if (trimmed === '--' || trimmed === '-' || trimmed.toLowerCase() === 'n/a') {
    return '';
  }
  return trimmed;
}

function parseNumber(value: string | undefined): number | null {
  const cleaned = cleanCell(value).replace(/,/g, '');
  if (!cleaned) return null;
  const match = cleaned.match(/-?\d+(\.\d+)?/);
  if (!match) return null;
  const num = Number(match[0]);
  return Number.isFinite(num) ? num : null;
}

function parseDurationSeconds(value: string | undefined): number | null {
  const cleaned = cleanCell(value);
  if (!cleaned) return null;

  // Handle HH:MM:SS(.ms) or MM:SS(.ms)
  if (cleaned.includes(':')) {
    const parts = cleaned.split(':').map((p) => Number(p));
    if (parts.some((n) => !Number.isFinite(n) || n < 0)) return null;
    if (parts.length === 3) {
      return Math.round(parts[0] * 3600 + parts[1] * 60 + parts[2]);
    }
    if (parts.length === 2) {
      return Math.round(parts[0] * 60 + parts[1]);
    }
  }

  const numeric = parseNumber(cleaned);
  if (numeric == null || numeric <= 0) return null;
  return Math.round(numeric);
}

function parseDateSafe(value: string | undefined): Date | null {
  const cleaned = cleanCell(value);
  if (!cleaned) return null;
  const parsed = new Date(cleaned);
  if (Number.isFinite(parsed.getTime())) return parsed;
  // Support "YYYY-MM-DD HH:mm:ss"
  const normalized = cleaned.replace(' ', 'T');
  const retry = new Date(normalized);
  return Number.isFinite(retry.getTime()) ? retry : null;
}

function findHeaderKey(
  headers: string[],
  candidates: readonly string[]
): string | undefined {
  const lowerMap = new Map(headers.map((h) => [h.toLowerCase().trim(), h]));
  for (const candidate of candidates) {
    const found = lowerMap.get(candidate.toLowerCase());
    if (found) return found;
  }
  for (const h of headers) {
    const hl = h.toLowerCase();
    for (const candidate of candidates) {
      if (hl.includes(candidate.toLowerCase())) return h;
    }
  }
  return undefined;
}

function parseDistanceMeters(
  rawValue: string | undefined,
  headerName: string | undefined
): number {
  const cleaned = cleanCell(rawValue);
  if (!cleaned) return 0;
  const num = parseNumber(cleaned);
  if (num == null || num <= 0) return 0;

  const lowerRaw = cleaned.toLowerCase();
  const lowerHeader = (headerName ?? '').toLowerCase();

  if (lowerRaw.includes('km') || lowerHeader.includes('(km)')) {
    return Math.round(num * 1000);
  }
  if (lowerRaw.includes('mi') || lowerHeader.includes('(mi)')) {
    return Math.round(num * 1609.344);
  }
  if (
    lowerHeader.includes('(m)') ||
    lowerHeader.includes('meter') ||
    lowerHeader.includes('metre')
  ) {
    return Math.round(num);
  }
  // Garmin Connect CSV exports distance in km without unit label (e.g. "4.82")
  return num < 100 ? Math.round(num * 1000) : Math.round(num);
}

function parseSpeedOrPaceKmh(
  rawValue: string | undefined,
  headerName: string | undefined
): number | null {
  const cleaned = cleanCell(rawValue);
  if (!cleaned) return null;
  const lowerHeader = (headerName ?? '').toLowerCase();

  if (lowerHeader.includes('pace') || cleaned.includes(':')) {
    const parts = cleaned.split(':').map((p) => Number(p));
    if (
      parts.length === 2 &&
      Number.isFinite(parts[0]) &&
      Number.isFinite(parts[1]) &&
      parts[0] + parts[1] > 0
    ) {
      const minPerKm = parts[0] + parts[1] / 60;
      return minPerKm > 0 ? Math.round((60 / minPerKm) * 10) / 10 : null;
    }
  }

  const num = parseNumber(cleaned);
  if (num == null || num < 0) return null;

  if (lowerHeader.includes('m/s') || lowerHeader.includes('mps')) {
    return Math.round(num * 3.6 * 10) / 10;
  }
  return Math.round(num * 10) / 10;
}

function cleanFileBaseName(fileName?: string): string {
  if (!fileName) return 'CSV Football Match';
  return (
    fileName
      .replace(/\.csv$/i, '')
      .replace(/[_-]+/g, ' ')
      .trim() || 'CSV Football Match'
  );
}

function isSummaryCsv(headers: string[], rows: CsvRow[]): boolean {
  const lower = headers.map((h) => h.toLowerCase().trim());
  const hasDateCol = lower.some(
    (h) => h === 'date' || h === 'start time' || h === 'activity date'
  );
  const hasDurationCol = lower.some(
    (h) =>
      h === 'time' ||
      h === 'elapsed time' ||
      h === 'moving time' ||
      h === 'duration' ||
      h === 'duration_s'
  );
  const hasRecordTimeCol = lower.some(
    (h) =>
      h === 'timestamp' ||
      h === 'elapsed_s' ||
      h === 'elapsed_sec' ||
      h === 'time_s' ||
      h === 'seconds'
  );
  const hasSummaryMeta = lower.some(
    (h) => h === 'activity type' || h === 'title' || h === 'avg hr'
  );

  if (hasDateCol && hasDurationCol && !hasRecordTimeCol) return true;
  if (hasSummaryMeta && rows.length <= 200 && !hasRecordTimeCol) return true;
  return false;
}

function parseSummaryRows(
  headers: string[],
  rows: CsvRow[],
  fileName?: string
): MatchRecord[] {
  const dateKey = findHeaderKey(headers, ['date', 'start time', 'activity date']);
  const titleKey = findHeaderKey(headers, ['title', 'activity name', 'name']);
  const typeKey = findHeaderKey(headers, ['activity type', 'sport', 'format']);
  const timeKey = findHeaderKey(headers, [
    'time',
    'moving time',
    'elapsed time',
    'duration',
    'duration_s',
  ]);
  const distKey = findHeaderKey(headers, ['distance']);
  const avgHrKey = findHeaderKey(headers, ['avg hr', 'average hr', 'avg heart rate']);
  const maxHrKey = findHeaderKey(headers, ['max hr', 'max heart rate']);
  const avgSpeedKey = findHeaderKey(headers, [
    'avg speed',
    'average speed',
    'avg pace',
  ]);
  const maxSpeedKey = findHeaderKey(headers, [
    'max speed',
    'best pace',
    'max pace',
  ]);

  const matches: MatchRecord[] = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const startTime = parseDateSafe(dateKey ? row[dateKey] : undefined);
    const durationSec = parseDurationSeconds(timeKey ? row[timeKey] : undefined);

    if (!startTime || !durationSec || durationSec <= 0) {
      continue;
    }

    const rawTitle = cleanCell(titleKey ? row[titleKey] : undefined);
    const rawType = cleanCell(typeKey ? row[typeKey] : undefined);
    const title =
      rawTitle || rawType || `${cleanFileBaseName(fileName)} #${i + 1}`;

    const distanceM = parseDistanceMeters(
      distKey ? row[distKey] : undefined,
      distKey
    );
    const avgHr = parseNumber(avgHrKey ? row[avgHrKey] : undefined);
    const peakHr = parseNumber(maxHrKey ? row[maxHrKey] : undefined);
    const avgSpeedKmh = parseSpeedOrPaceKmh(
      avgSpeedKey ? row[avgSpeedKey] : undefined,
      avgSpeedKey
    );
    const maxSpeedKmh = parseSpeedOrPaceKmh(
      maxSpeedKey ? row[maxSpeedKey] : undefined,
      maxSpeedKey
    );

    const isIndoor =
      distanceM <= 0 ||
      /(indoor|treadmill|futsal|gym)/i.test(`${title} ${rawType}`);

    matches.push(
      computeMatchMetrics({
        title,
        startTime,
        durationSec,
        source: 'csv',
        sourceFileName: fileName,
        hasGpsOverride: false,
        gpsTrack: [],
        totalDistanceOverrideM: isIndoor && distanceM <= 0 ? 0 : distanceM,
        avgHrOverride: avgHr,
        peakHrOverride: peakHr,
        avgSpeedOverrideKmh: avgSpeedKmh,
        maxSpeedOverrideKmh: maxSpeedKmh,
      })
    );
  }

  return matches;
}

function parseTelemetryRecordsCsv(
  headers: string[],
  rows: CsvRow[],
  fileName?: string
): MatchRecord[] {
  const tsKey = findHeaderKey(headers, [
    'timestamp',
    'time',
    'elapsed_s',
    'elapsed_sec',
    'seconds',
    'elapsed',
  ]);
  const speedKey = findHeaderKey(headers, [
    'speed_kmh',
    'speed (km/h)',
    'speed_mps',
    'speed_ms',
    'speed',
  ]);
  const hrKey = findHeaderKey(headers, ['heart_rate', 'hr', 'bpm']);
  const latKey = findHeaderKey(headers, ['lat', 'latitude', 'position_lat']);
  const lonKey = findHeaderKey(headers, [
    'lon',
    'lng',
    'longitude',
    'position_long',
  ]);
  const distKey = findHeaderKey(headers, ['distance_m', 'distance']);

  const speedInMps =
    speedKey != null &&
    /(m\/s|mps|_ms)/i.test(speedKey.toLowerCase());

  let baseDate: Date | null = null;
  let baseMs: number | null = null;

  const samples: TelemetrySample[] = [];
  const rawGpsPoints: Array<GpsPoint & { tsSec: number }> = [];

  for (let i = 0; i < rows.length; i += 1) {
    const row = rows[i];
    const rawTs = tsKey ? cleanCell(row[tsKey]) : '';
    let timestampSec = i;

    if (rawTs) {
      const parsedDate = parseDateSafe(rawTs);
      if (parsedDate) {
        if (baseDate === null) {
          baseDate = parsedDate;
          baseMs = parsedDate.getTime();
        }
        timestampSec = Math.max(
          0,
          (parsedDate.getTime() - (baseMs ?? parsedDate.getTime())) / 1000
        );
      } else {
        const numericTs = parseNumber(rawTs);
        if (numericTs != null && numericTs >= 0) {
          timestampSec = numericTs;
        }
      }
    }

    let speedKmh = parseNumber(speedKey ? row[speedKey] : undefined);
    if (speedKmh != null && speedInMps) {
      speedKmh = speedKmh * 3.6;
    }

    const hr = parseNumber(hrKey ? row[hrKey] : undefined);
    const lat = parseNumber(latKey ? row[latKey] : undefined);
    const lon = parseNumber(lonKey ? row[lonKey] : undefined);
    const dist = parseNumber(distKey ? row[distKey] : undefined);

    if (
      lat != null &&
      lon != null &&
      Math.abs(lat) <= 90 &&
      Math.abs(lon) <= 180 &&
      (Math.abs(lat) > 0.001 || Math.abs(lon) > 0.001) &&
      (speedKmh == null || speedKmh <= GPS_SPIKE_SPEED_KMH)
    ) {
      rawGpsPoints.push({
        lat,
        lon,
        speedKmh: speedKmh != null ? Math.round(speedKmh * 10) / 10 : 0,
        tsSec: timestampSec,
      });
    }

    samples.push({
      timestampSec,
      speedKmh,
      hr,
      lat,
      lon,
      distanceM: dist,
    });
  }

  if (samples.length === 0) {
    return [];
  }

  let gpsTrack: GpsPoint[];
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
      gpsTrack = rawGpsPoints.map(({ lat, lon, speedKmh, tsSec }) => ({
        lat,
        lon,
        speedKmh,
        half: tsSec < halfSplitSec ? 1 : 2,
      }));
    } else {
      gpsTrack = rawGpsPoints.map(({ lat, lon, speedKmh }) => ({
        lat,
        lon,
        speedKmh,
      }));
    }
  } else {
    gpsTrack = rawGpsPoints.map(({ lat, lon, speedKmh }) => ({
      lat,
      lon,
      speedKmh,
    }));
  }

  const startTime = baseDate ?? new Date();
  const lastTs = samples[samples.length - 1]?.timestampSec ?? samples.length;
  const firstTs = samples[0]?.timestampSec ?? 0;
  const durationSec = Math.max(1, Math.round(lastTs - firstTs) || samples.length);

  const lastDist = [...samples]
    .reverse()
    .find((s) => s.distanceM != null && s.distanceM > 0)?.distanceM;

  return [
    computeMatchMetrics({
      title: cleanFileBaseName(fileName),
      startTime,
      durationSec,
      source: 'csv',
      sourceFileName: fileName,
      samples,
      gpsTrack,
      hasGpsOverride: gpsTrack.length >= 10,
      totalDistanceOverrideM: lastDist ?? null,
    }),
  ];
}

export function parseCsvText(
  csvText: string,
  fileName?: string
): MatchRecord[] {
  const result = Papa.parse<CsvRow>(csvText, {
    header: true,
    skipEmptyLines: true,
    transformHeader: (header) => header.trim(),
  });

  const headers = result.meta.fields ?? [];
  const rows = result.data ?? [];

  if (headers.length === 0 || rows.length === 0) {
    throw new Error(
      `CSV file${fileName ? ` "${fileName}"` : ''} has no valid headers or rows.`
    );
  }

  const matches = isSummaryCsv(headers, rows)
    ? parseSummaryRows(headers, rows, fileName)
    : parseTelemetryRecordsCsv(headers, rows, fileName);

  if (matches.length === 0) {
    throw new Error(
      `Could not parse any valid match records from CSV${fileName ? ` "${fileName}"` : ''}.`
    );
  }

  return matches;
}
