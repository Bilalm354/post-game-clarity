import type { MatchRecord } from '../types';
import { parseCsvText } from './csvParser';
import { parseFitBuffer } from './fitParser';

export async function parseMatchFile(file: File): Promise<MatchRecord[]> {
  const lower = file.name.toLowerCase();

  if (lower.endsWith('.fit')) {
    const buffer = await file.arrayBuffer();
    const match = await parseFitBuffer(buffer, file.name);
    return [match];
  }

  if (lower.endsWith('.csv')) {
    const text = await file.text();
    return parseCsvText(text, file.name);
  }

  throw new Error(
    `Unsupported file "${file.name}". Please upload Garmin .fit or .csv exports.`
  );
}

export { parseCsvText } from './csvParser';
export { parseFitBuffer } from './fitParser';
