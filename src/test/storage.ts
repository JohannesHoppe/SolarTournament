import { vi } from 'vitest';

/** A localStorage in memory for the test file, until `vi.unstubAllGlobals` (see storage.ts): its entries are the map returned. */
export function memoryStorage(): Map<string, string> {
  const kept = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (key: string) => kept.get(key) ?? null, setItem: (key: string, value: string) => void kept.set(key, value) });
  return kept;
}
