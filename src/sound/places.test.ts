import { describe, expect, it, vi } from 'vitest';
import { existsSync } from 'node:fs';
import { loop, RATE } from '../../tools/sounds/mix';
import { sin } from '../detmath';
import { LOOP_EDGE, LOOP_SECONDS, RoomSound } from './places';

/** An audio context that notes what plays, and a fetch that answers when told. */
function room(ok = true) {
  const sources: { loop: boolean; loopStart: number; loopEnd: number; start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const param = { setValueAtTime() {}, linearRampToValueAtTime() {}, setTargetAtTime() {}, cancelScheduledValues() {} };
  const context = {
    currentTime: 0,
    decodeAudioData: async () => ({ duration: 41 }),
    createGain: () => ({ gain: param, connect: (next: unknown) => next }),
    createBufferSource: () => {
      const source = { loop: false, loopStart: 0, loopEnd: 0, start: vi.fn(), stop: vi.fn(), connect: (next: unknown) => next };
      sources.push(source);
      return source;
    },
  } as unknown as AudioContext;
  const get = vi.fn(async (_url: string) => new Response('mp3', { status: ok ? 200 : 404 }));
  return { sources, get, sound: new RoomSound(context, {} as AudioNode, get as unknown as typeof fetch) };
}

describe('the sound of a room', () => {
  it('goes round between the edges of its file, fetched once', async () => {
    const { sources, get, sound } = room();
    await sound.enter('gullet');
    expect(sources[0]).toMatchObject({ loop: true, loopStart: LOOP_EDGE, loopEnd: LOOP_EDGE + LOOP_SECONDS.bar });
    await sound.enter(null);
    expect(sources[0].stop).toHaveBeenCalled();
    await sound.enter('gullet');
    expect(sources).toHaveLength(2);
    expect(get).toHaveBeenCalledTimes(1);
  });

  it('goes on through scenes of the same room, and gives way to another room', async () => {
    const { sources, sound } = room();
    await sound.enter('galley');
    await sound.enter('visit');
    expect(sources).toHaveLength(1);
    await sound.enter('ballroom');
    expect(sources[0].stop).toHaveBeenCalled();
    expect(sources).toHaveLength(2);
  });

  it('does not begin once the clone has left while it loaded, and stays silent without its file', async () => {
    const left = room();
    const entering = left.sound.enter('office');
    await left.sound.enter(null);
    await entering;
    expect(left.sources).toHaveLength(0);
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const missing = room(false);
    await missing.sound.enter('couch');
    await missing.sound.enter('couch');
    expect(missing.sources).toHaveLength(0);
    expect(missing.get).toHaveBeenCalledTimes(2);
    warn.mockRestore();
  });

  it('has its file', () => {
    for (const name of ['bar', 'galley', 'yard', 'ball', 'ward', 'cellar', 'hands', 'table']) expect(existsSync(`public/assets/sounds/places/${name}.mp3`)).toBe(true);
  });
});

describe('a loop', () => {
  /** A steady tone of so many seconds. */
  const tone = (seconds: number) => Float32Array.from({ length: 2 * seconds * RATE }, (_, i) => 0.5 * sin((i >> 1) / 40));

  it('has no jump anywhere, its end and beginning included, from a longer and a shorter recording', () => {
    for (const seconds of [10, 3]) {
      const round = loop(tone(seconds), 5 * RATE);
      expect(round).toHaveLength(2 * 5 * RATE);
      let jump = 0;
      for (let i = 0; i < round.length; i += 2) jump = Math.max(jump, Math.abs(round[(i + 2) % round.length] - round[i]));
      // a tone's own steepest step is 0.0125, two of them melting into each other at most 1.42 times that
      expect(jump).toBeLessThan(0.02);
    }
  });

  it('leaves a piece of its own length as it is', () => {
    const piece = tone(5);
    expect(loop(piece, 5 * RATE)).toEqual(piece);
  });
});
