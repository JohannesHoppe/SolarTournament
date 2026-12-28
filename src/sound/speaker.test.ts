import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { COMPUTER, SCHOOL } from '../music/lines';

/** What the voice hands out: every line two seconds long, its sound arriving when the test says so. */
const arrivals = new Map<string, { resolve: () => void; reject: () => void }>();
vi.mock('../music/voice', () => ({
  loadVoice: () =>
    Promise.resolve({
      clips: {},
      lines: new Proxy({}, { get: () => 2 }),
      line: (key: string) => new Promise((resolve, reject) => arrivals.set(key, { resolve: () => resolve({ buffer: key, offset: 0.5 }), reject: () => reject(new Error('offline')) })),
    }),
}));

/** A node that takes every connection and parameter. */
const node = (): unknown => ({ connect: (to: unknown) => to, gain: {}, frequency: {}, Q: {} });

describe('the flight computer speaking', () => {
  let time = 0;
  let played: { buffer: string; at: number; stopped: boolean }[] = [];
  const settle = () => new Promise((resolve) => setTimeout(resolve, 0));
  const arrive = async (line: string) => {
    arrivals.get([...arrivals.keys()].find((key) => key.endsWith(line.toLowerCase()) || key.endsWith(line))!)!.resolve();
    await settle();
  };
  const context = {
    get currentTime() {
      return time;
    },
    state: 'running',
    createGain: node,
    createBiquadFilter: node,
    createWaveShaper: node,
    createBufferSource: () => {
      const source = { buffer: '', at: 0, stopped: false, playbackRate: { value: 1 }, connect: () => {}, start: (at: number) => ((source.at = at), played.push(source)), stop: () => (source.stopped = true) };
      return source;
    },
  };
  const speaker = async () => {
    const { Speaker } = await import('./speaker');
    const made = new Speaker(context as unknown as AudioContext, node() as AudioNode);
    made.prepare();
    await settle();
    return made;
  };
  beforeEach(() => {
    time = 10;
    played = [];
    arrivals.clear();
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  it('says lines in the order given, whichever arrives first, one after the other', async () => {
    const voice = await speaker();
    expect(voice.say([SCHOOL.hookLetGo, COMPUTER.nova], 'lesson')).toBe(true);
    await arrive([...arrivals.keys()][1]);
    expect(played).toHaveLength(0);
    // on its way it counts as being said: chatter stays out
    time = 16;
    expect(voice.speaking).toBe(true);
    expect(voice.say(COMPUTER.asteroid)).toBe(false);
    await arrive([...arrivals.keys()][0]);
    expect(played.map((source) => source.at)).toEqual([16, 18.3]);
  });

  it('leaves a warning unsaid that arrives too late, and never plays a line cut off on its way', async () => {
    const voice = await speaker();
    voice.say(COMPUTER.nova, 'urgent');
    time = 12;
    await arrive([...arrivals.keys()][0]);
    expect(played).toHaveLength(0);
    expect(voice.speaking).toBe(true); // until the line would have been over
    time = 20;
    expect(voice.speaking).toBe(false);
    arrivals.clear();
    voice.say(COMPUTER.asteroid);
    voice.say(COMPUTER.flare, 'urgent');
    const [first, second] = [...arrivals.keys()];
    // the new one does not wait for the one it cut off
    await arrive(second);
    expect(played.map((source) => source.buffer)).toEqual([second]);
    await arrive(first);
    expect(played).toHaveLength(1);
    voice.stop();
    expect(played[0].stopped).toBe(true);
  });

  it('goes on with the next line where one cannot be had', async () => {
    const voice = await speaker();
    voice.say([SCHOOL.hookLetGo, COMPUTER.nova], 'lesson');
    const [first, second] = [...arrivals.keys()];
    arrivals.get(first)!.reject();
    await arrive(second);
    expect(played.map((source) => source.buffer)).toEqual([second]);
  });
});
