import { describe, expect, it } from 'vitest';
import { FitBaseType, FitEncoder } from 'fit-file-parser/encoder';
import { generateMatchId } from '../dedup';
import { parseCsvText } from '../parsers/csvParser';
import { parseFitBuffer } from '../parsers/fitParser';

function degToSemicircles(deg: number): number {
  return Math.round((deg * 2 ** 31) / 180);
}

describe('FIT binary parser', () => {
  it('parses an outdoor Garmin .fit file with GPS, HR, sustained sprint, and >38 km/h spike filtering', async () => {
    const encoder = new FitEncoder();
    const start = new Date('2026-11-26T20:00:15Z');
    const startFitSec = FitEncoder.toFitTimestamp(start);

    // file_id (0)
    encoder.writeMessage(0, [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 },
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
      { number: 2, size: 2, baseType: FitBaseType.Uint16, value: 3943 },
    ]);

    // 14 GPS telemetry records at 1s intervals
    const speedsKmh = [
      6.0, 9.0, 13.5, 16.5, 19.5, 21.0, 20.2, 12.0, 48.0, 14.0, 19.2, 20.4, 11.0, 8.0,
    ];
    for (let i = 0; i < speedsKmh.length; i += 1) {
      const mpsScaled = Math.round((speedsKmh[i] / 3.6) * 1000);
      encoder.writeMessage(20, [
        { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + i },
        {
          number: 0,
          size: 4,
          baseType: FitBaseType.Sint32,
          value: degToSemicircles(51.519 + i * 0.00004),
        },
        {
          number: 1,
          size: 4,
          baseType: FitBaseType.Sint32,
          value: degToSemicircles(-0.075 + i * 0.00003),
        },
        { number: 3, size: 1, baseType: FitBaseType.Uint8, value: 155 + (i % 15) },
        { number: 6, size: 2, baseType: FitBaseType.Uint16, value: mpsScaled },
      ]);
    }

    // session (18)
    encoder.writeMessage(18, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + 14 },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: startFitSec },
      { number: 5, size: 1, baseType: FitBaseType.Enum, value: 11 },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 3600 * 1000 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 3600 * 1000 },
      { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 162 },
      { number: 17, size: 1, baseType: FitBaseType.Uint8, value: 188 },
    ]);

    const fitBytes = encoder.close();
    const match = await parseFitBuffer(fitBytes, 'Thursday_8_a_side.fit');

    expect(match.source).toBe('fit');
    expect(match.format).toBe('8-a-side');
    expect(match.durationSec).toBe(3600);
    expect(match.hasGps).toBe(true);
    expect(match.gpsTrack.length).toBeGreaterThanOrEqual(10);
    expect(match.gpsSpikesFiltered).toBeGreaterThanOrEqual(1);
    expect(match.maxSpeedKmh).toBeLessThanOrEqual(38);
    expect(match.sprintBursts).toBe(2);
    expect(match.hasHr).toBe(true);
    expect(match.trimpEstimated).toBe(false);
    expect(match.trimp).toBeGreaterThan(0);
  });

  it('parses an indoor no-GPS .fit file cleanly', async () => {
    const encoder = new FitEncoder();
    const start = new Date('2026-11-24T19:00:00Z');
    const startFitSec = FitEncoder.toFitTimestamp(start);

    encoder.writeMessage(0, [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 },
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
    ]);

    for (let i = 0; i < 6; i += 1) {
      encoder.writeMessage(20, [
        { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + i * 10 },
        { number: 3, size: 1, baseType: FitBaseType.Uint8, value: 168 + i },
      ]);
    }

    encoder.writeMessage(18, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + 3000 },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: startFitSec },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 3000 * 1000 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 3000 * 1000 },
      { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 170 },
      { number: 17, size: 1, baseType: FitBaseType.Uint8, value: 192 },
    ]);

    const match = await parseFitBuffer(encoder.close(), 'Indoor_5v5.fit');
    expect(match.hasGps).toBe(false);
    expect(match.gpsTrack).toEqual([]);
    expect(match.distanceM).toBe(0);
    expect(match.effectiveMaxHr).toBe(192);
    expect(match.hasHr).toBe(true);
    expect(match.trimp).toBeGreaterThan(0);
  });

  it('computes 5-minute pacing profile and half-tagged GPS track for a 40-min FIT match', async () => {
    const encoder = new FitEncoder();
    const start = new Date('2026-12-03T19:00:00Z');
    const startFitSec = FitEncoder.toFitTimestamp(start);

    encoder.writeMessage(0, [
      { number: 0, size: 1, baseType: FitBaseType.Enum, value: 4 },
      { number: 1, size: 2, baseType: FitBaseType.Uint16, value: 1 },
    ]);

    // 40 min at 10s intervals (241 records, within MAX_GAP_SEC = 15s)
    for (let i = 0; i <= 240; i += 1) {
      const tSec = i * 10;
      const speedKmh = i < 120 ? 7.8 : 5.4;
      const hr = i < 120 ? 155 : 164;
      const mpsScaled = Math.round((speedKmh / 3.6) * 1000);
      encoder.writeMessage(20, [
        { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + tSec },
        {
          number: 0,
          size: 4,
          baseType: FitBaseType.Sint32,
          value: degToSemicircles(51.519 + Math.sin(i * 0.1) * 0.0002),
        },
        {
          number: 1,
          size: 4,
          baseType: FitBaseType.Sint32,
          value: degToSemicircles(-0.075 + Math.cos(i * 0.1) * 0.0002),
        },
        { number: 3, size: 1, baseType: FitBaseType.Uint8, value: hr },
        { number: 6, size: 2, baseType: FitBaseType.Uint16, value: mpsScaled },
      ]);
    }

    encoder.writeMessage(18, [
      { number: 253, size: 4, baseType: FitBaseType.Uint32, value: startFitSec + 2400 },
      { number: 2, size: 4, baseType: FitBaseType.Uint32, value: startFitSec },
      { number: 5, size: 1, baseType: FitBaseType.Enum, value: 11 },
      { number: 7, size: 4, baseType: FitBaseType.Uint32, value: 2400 * 1000 },
      { number: 8, size: 4, baseType: FitBaseType.Uint32, value: 2400 * 1000 },
      { number: 16, size: 1, baseType: FitBaseType.Uint8, value: 160 },
      { number: 17, size: 1, baseType: FitBaseType.Uint8, value: 178 },
    ]);

    const match = await parseFitBuffer(encoder.close(), 'Thursday_8v8.fit');
    expect(match.pacing).toBeDefined();
    expect(match.pacing!.bins).toHaveLength(8);
    expect(match.pacing!.firstHalf.workRateMPerMin).toBeGreaterThan(
      match.pacing!.secondHalf.workRateMPerMin
    );
    expect(match.pacing!.hrDriftBpm).toBeGreaterThan(0);
    expect(match.gpsTrack.some((pt) => pt.half === 1)).toBe(true);
    expect(match.gpsTrack.some((pt) => pt.half === 2)).toBe(true);
  });
});

describe('CSV parser (Garmin summary & per-record telemetry)', () => {
  it('parses Garmin Connect summary CSV including missing-HR fallback and matching dedup IDs', () => {
    const csv = [
      'Activity Type,Date,Title,Distance,Time,Avg HR,Max HR,Avg Speed,Max Speed',
      'Soccer,2026-11-26T20:00:40Z,Thursday 8-a-side,5.40,1:00:00,162,188,5.4,22.4',
      'Indoor,2026-11-28T18:30:00Z,Indoor 5v5 No Strap,0,48:00,--,--,--,--',
    ].join('\n');

    const matches = parseCsvText(csv, 'garmin_activities.csv');
    expect(matches).toHaveLength(2);

    const [outdoor, noHrIndoor] = matches;
    expect(outdoor.format).toBe('8-a-side');
    expect(outdoor.distanceM).toBe(5400);
    expect(outdoor.workRateMPerMin).toBe(90);
    expect(outdoor.trimpEstimated).toBe(false);
    // Matches the exact deterministic ID of a FIT file from 2026-11-26T20:00:15Z & 3600s
    expect(outdoor.id).toBe(generateMatchId('2026-11-26T20:00:15Z', 3600));

    expect(noHrIndoor.format).toBe('5-a-side');
    expect(noHrIndoor.hasHr).toBe(false);
    expect(noHrIndoor.trimpEstimated).toBe(true);
    expect(noHrIndoor.trimp).toBeGreaterThan(0);
  });

  it('parses per-record telemetry CSV with speed spikes and GPS track', () => {
    const rows = [
      'timestamp,lat,lon,speed_kmh,heart_rate',
      '2026-12-01T19:00:00Z,51.5190,-0.0750,8.5,142',
      '2026-12-01T19:00:02Z,51.5191,-0.0749,19.4,162',
      '2026-12-01T19:00:04Z,51.5192,-0.0748,21.2,168',
      '2026-12-01T19:00:06Z,51.5193,-0.0747,44.0,170',
      '2026-12-01T19:00:08Z,51.5194,-0.0746,12.0,160',
      '2026-12-01T19:00:10Z,51.5195,-0.0745,10.0,155',
      '2026-12-01T19:00:12Z,51.5196,-0.0744,11.0,156',
      '2026-12-01T19:00:14Z,51.5197,-0.0743,12.0,158',
      '2026-12-01T19:00:16Z,51.5198,-0.0742,10.5,154',
      '2026-12-01T19:00:18Z,51.5199,-0.0741,9.0,150',
      '2026-12-01T19:00:20Z,51.5200,-0.0740,8.0,148',
    ].join('\n');

    const matches = parseCsvText(rows, 'Tuesday_5v5_track.csv');
    expect(matches).toHaveLength(1);
    const m = matches[0];
    expect(m.hasGps).toBe(true);
    expect(m.gpsSpikesFiltered).toBe(1);
    expect(m.maxSpeedKmh).toBe(21.2);
    expect(m.sprintBursts).toBe(1);
    expect(m.gpsTrack.length).toBe(10); // spike point excluded from track
  });
});
