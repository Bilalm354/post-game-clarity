import { describe, expect, it } from 'vitest';
import { generateMatchId } from '../dedup';

describe('generateMatchId deduplication hash', () => {
  it('produces identical IDs for timestamps within the same UTC minute and identical duration', () => {
    const idA = generateMatchId('2026-11-18T19:00:08.000Z', 3000);
    const idB = generateMatchId('2026-11-18T19:00:52.900Z', 3000);
    const idC = generateMatchId(new Date('2026-11-18T19:00:31Z'), 3000.4);

    expect(idA).toBe(idB);
    expect(idA).toBe(idC);
    expect(idA).toMatch(/^m_[0-9a-f]{16}$/);
  });

  it('produces different IDs across a minute boundary', () => {
    const idA = generateMatchId('2026-11-18T19:00:59.000Z', 3000);
    const idB = generateMatchId('2026-11-18T19:01:00.000Z', 3000);

    expect(idA).not.toBe(idB);
  });

  it('produces different IDs when duration changes', () => {
    const idA = generateMatchId('2026-11-18T19:00:00Z', 3000);
    const idB = generateMatchId('2026-11-18T19:00:00Z', 3005);

    expect(idA).not.toBe(idB);
  });

  it('normalizes timezone offsets to the same UTC minute', () => {
    const utcId = generateMatchId('2026-11-18T19:00:15Z', 3600);
    const offsetId = generateMatchId('2026-11-18T20:00:45+01:00', 3600);

    expect(utcId).toBe(offsetId);
  });
});
