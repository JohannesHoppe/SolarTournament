import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { BLOWS } from './blows';
import { loadRecordings } from './recordings';

afterEach(() => vi.restoreAllMocks());

describe('The recordings', () => {
  it('of everything that strikes the hull lie where the game fetches them', () => {
    for (const name of BLOWS) expect(existsSync(join(import.meta.dirname, `../../public/assets/sounds/hull/${name}.mp3`)), name).toBe(true);
  });

  it('are decoded under their names, and one that cannot be had stays silent without losing the others', async () => {
    const warned = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const context = { decodeAudioData: async (bytes: ArrayBuffer) => ({ length: bytes.byteLength }) } as unknown as BaseAudioContext;
    const buffers = new Map<string, AudioBuffer>();
    const get = async (url: string) => ({ ok: !url.includes('snap'), status: 404, arrayBuffer: async () => new ArrayBuffer(3) }) as Response;
    expect(await loadRecordings(context, 'hull', ['thud', 'snap', 'clang'], buffers, get)).toBe(false);
    expect([...buffers.keys()].sort()).toEqual(['clang', 'thud']);
    expect(warned).toHaveBeenCalledOnce();
    expect(await loadRecordings(context, 'hull', ['thud'], buffers, get)).toBe(true);
  });
});
