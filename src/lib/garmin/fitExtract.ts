import { unzipSync } from 'fflate';

function toUint8Array(raw: Uint8Array | ArrayBuffer): Uint8Array {
  return raw instanceof Uint8Array ? raw : new Uint8Array(raw);
}

function hasZipMagic(bytes: Uint8Array): boolean {
  return bytes.length >= 4 && bytes[0] === 0x50 && bytes[1] === 0x4b;
}

function hasFitMagic(bytes: Uint8Array): boolean {
  return (
    bytes.length >= 12 &&
    bytes[8] === 0x2e &&
    bytes[9] === 0x46 &&
    bytes[10] === 0x49 &&
    bytes[11] === 0x54
  );
}

/**
 * Garmin Connect download endpoints can return either a ZIP wrapping `<id>_ACTIVITY.fit`
 * or raw `.FIT` bytes directly. Extracts and returns the `.FIT` binary bytes in memory.
 */
export function extractFitBytes(raw: Uint8Array | ArrayBuffer): Uint8Array {
  const bytes = toUint8Array(raw);

  if (hasZipMagic(bytes)) {
    const archive = unzipSync(bytes);
    const entries = Object.entries(archive);
    const fitEntry = entries.find(([name]) =>
      name.toLowerCase().endsWith('.fit')
    );

    if (!fitEntry) {
      throw new Error('Downloaded Garmin ZIP archive contains no .fit file.');
    }

    return fitEntry[1];
  }

  if (hasFitMagic(bytes)) {
    return bytes;
  }

  throw new Error(
    'Downloaded activity file is neither a valid .FIT binary nor a ZIP archive.'
  );
}
