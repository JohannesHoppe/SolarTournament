import { describe, expect, it, vi } from 'vitest';
import { THUNDER, Thunder, thunderBright, thunderRange, thunderVolume } from './thunder';

const node = () => {
  const made = { connect: vi.fn((to: unknown) => to), disconnect: vi.fn(), start: vi.fn(), gain: { value: 0 }, frequency: { value: 0 }, Q: { value: 0 }, playbackRate: { value: 1 }, type: '', buffer: null, onended: null as (() => void) | null };
  return made;
};
function stage(answer: (url: string) => Partial<Response> = () => ({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) })) {
  const [sources, gains]: ReturnType<typeof node>[][] = [[], []];
  const context = {
    currentTime: 10,
    createBufferSource: () => sources[sources.push(node()) - 1],
    createGain: () => gains[gains.push(node()) - 1],
    createBiquadFilter: node,
    decodeAudioData: async () => ({}),
  };
  const get = vi.fn(async (url: string) => answer(url) as Response);
  return { sources, gains, get, thunder: new Thunder(context as unknown as BaseAudioContext, {} as AudioNode, {} as AudioNode, get) };
}

describe('thunder', () => {
  it('is louder and brighter the nearer, and of another kind of recording by its distance', () => {
    const far = [1000, 10000, 30000, 80000, 150000];
    for (let i = 1; i < far.length; i++) {
      expect(thunderVolume(far[i])).toBeLessThan(thunderVolume(far[i - 1]));
      expect(thunderBright(far[i])).toBeLessThan(thunderBright(far[i - 1]));
    }
    expect(far.map(thunderRange)).toEqual(['near', 'near', 'middle', 'far', 'far']);
  });

  it('never plays the same recording twice in a row, and comes as late as its sound takes', async () => {
    const { thunder, sources, get } = stage();
    await thunder.load();
    await thunder.load();
    expect(get).toHaveBeenCalledTimes(Object.values(THUNDER).flat().length);
    let last: string | null = null;
    for (let i = 0; i < 40; i++) {
      const name = thunder.play(5000, 1.5);
      expect(THUNDER.near).toContain(name);
      expect(name).not.toBe(last);
      last = name;
    }
    expect(sources[0].start).toHaveBeenCalledWith(11.5);
  });

  it('stays silent without its recordings, and once the ship is out of the air', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const without = stage(() => ({ ok: false, status: 404 }));
    expect(without.thunder.play(5000, 0)).toBeNull();
    await without.thunder.load();
    expect(without.thunder.play(5000, 0)).toBeNull();
    expect(warn).toHaveBeenCalled();
    warn.mockRestore();
    const { thunder, gains, sources } = stage();
    await thunder.load();
    thunder.play(5000, 3);
    sources[0].onended!();
    thunder.play(90000, 3);
    thunder.hush();
    for (const gain of gains) expect(gain.disconnect).toHaveBeenCalledTimes(1);
  });
});
