import { mkdtempSync, readdirSync, rmSync, utimesSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { ClipCache } from '../tools/voice/clipcache';
import type { Recipe } from '../tools/voice/clips';

describe("the build cache's voice clips", () => {
  let dir = '';
  beforeEach(() => void (dir = mkdtempSync(join(tmpdir(), 'clipcache-'))));
  afterEach(() => rmSync(dir, { recursive: true, force: true }));

  const espeak = (text: string): Recipe => ({ engine: 'espeak', settings: { voice: 'de+m3', rate: 170, pitch: 45, range: 60 }, text });
  const samples = (seed: number) => Int16Array.from({ length: 999 }, (_, i) => ((i * seed * 7919) % 65536) - 32768);
  /** A clip made by counting the calls, so a test sees whether it was made or taken from the cache. */
  const maker = () => {
    const calls: string[] = [];
    return { calls, make: (seed: number) => async () => (calls.push(String(seed)), samples(seed)) };
  };
  const clips = () => readdirSync(dir, { recursive: true }).filter((entry) => String(entry).endsWith('.pcm.gz')).length;

  it('makes a clip once and hands out the very same samples after, in a new render too', async () => {
    const { calls, make } = maker();
    const first = new ClipCache(dir, 'v1');
    expect(await first.clip(espeak('Kill!'), make(1))).toEqual(samples(1));
    expect(await first.clip(espeak('Kill!'), make(1))).toEqual(samples(1));
    expect(await new ClipCache(dir, 'v1').clip(espeak('Kill!'), make(1))).toEqual(samples(1));
    expect(calls).toEqual(['1']);
    expect([first.hits, first.made]).toEqual([1, 1]);
  });

  it('keys a clip by everything that decides it: its recipe and the version of what makes it', async () => {
    const { calls, make } = maker();
    const cache = new ClipCache(dir, 'v1');
    await cache.clip(espeak('Kill!'), make(1));
    await cache.clip(espeak('Kill'), make(2));
    await cache.clip({ engine: 'espeak', settings: { voice: 'de+m3', rate: 171, pitch: 45, range: 60 }, text: 'Kill!' }, make(3));
    await new ClipCache(dir, 'v2').clip(espeak('Kill!'), make(4));
    expect(calls).toEqual(['1', '2', '3', '4']);
    const kokoro: Recipe = { engine: 'kokoro', model: 'm', revision: 'r', voice: 'am_onyx', speed: 1.05, spelledIn: null, text: 'Rise and shine!', tempo: 0.92 };
    expect(cache.key(kokoro)).not.toBe(cache.key({ ...kokoro, tempo: 1 }));
    expect(cache.key(kokoro)).not.toBe(cache.key({ ...kokoro, spelledIn: 'de' }));
    expect(cache.key(kokoro)).not.toBe(cache.key({ ...kokoro, revision: 's' }));
    const clone: Recipe = { engine: 'clone', audio: 'ab'.repeat(32), sampleRate: 24000, at: [100, 2000], tempo: 1 };
    expect(cache.key(clone)).not.toBe(cache.key({ ...clone, at: [100, 2001] }));
    expect(cache.key(clone)).not.toBe(cache.key({ ...clone, audio: 'cd'.repeat(32) }));
  });

  it('passes on a clip that could not be made and keeps nothing of it', async () => {
    const cache = new ClipCache(dir, 'v1');
    expect(await cache.clip(espeak('Kill!'), async () => null)).toBeNull();
    expect(clips()).toBe(0);
  });

  it('makes a damaged clip again instead of trusting it', async () => {
    const { calls, make } = maker();
    const cache = new ClipCache(dir, 'v1');
    await cache.clip(espeak('Kill!'), make(1));
    const key = cache.key(espeak('Kill!'));
    writeFileSync(join(dir, key.slice(0, 2), `${key}.pcm.gz`), 'not gzip');
    expect(await new ClipCache(dir, 'v1').clip(espeak('Kill!'), make(1))).toEqual(samples(1));
    expect(calls).toEqual(['1', '1']);
  });

  it('keeps nothing without a folder, and makes every clip', async () => {
    const { calls, make } = maker();
    const cache = new ClipCache(null, 'v1');
    await cache.clip(espeak('Kill!'), make(1));
    await cache.clip(espeak('Kill!'), make(1));
    cache.finish(3);
    expect(calls).toEqual(['1', '1']);
  });

  it('keeps the clips the last renders used and removes those none of them used', async () => {
    const old = new Date(Date.now() - 3_600_000);
    const first = new ClipCache(dir, 'v1');
    await first.clip(espeak('one'), async () => samples(1));
    await first.clip(espeak('two'), async () => samples(2));
    first.finish(2);
    // an hour on: the first render long done, its clips marked then
    for (const text of ['one', 'two']) {
      const key = first.key(espeak(text));
      utimesSync(join(dir, key.slice(0, 2), `${key}.pcm.gz`), old, old);
    }
    writeFileSync(join(dir, 'renders.json'), JSON.stringify([old.getTime() - 1]));
    const second = new ClipCache(dir, 'v1');
    await second.clip(espeak('one'), async () => samples(9));
    second.finish(2);
    // the second render's record holds the first: nothing it used is removed yet
    expect(clips()).toBe(2);
    const third = new ClipCache(dir, 'v1');
    await third.clip(espeak('three'), async () => samples(3));
    third.finish(2);
    // the last two renders used "one" and "three"; "two" was used only by the first
    expect(clips()).toBe(2);
    const { calls, make } = maker();
    const fourth = new ClipCache(dir, 'v1');
    for (const text of ['one', 'two', 'three']) await fourth.clip(espeak(text), make(text.length));
    expect(calls).toEqual(['3']);
  });
});
