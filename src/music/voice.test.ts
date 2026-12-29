import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// the cutting has tests of its own (mp3.test.ts): here a sprite's file is four bytes
vi.mock('./mp3', () => ({
  HEAD_BYTES: 4,
  Mp3: class {
    span = () => [0, 4];
    cut = () => Promise.resolve({ file: new ArrayBuffer(4), offset: 0.25 });
  },
}));

/** A decoded sprite: just its length, in samples of a rate of 1. */
class FakeBuffer {
  readonly sampleRate = 1;
  constructor(readonly length: number) {}
  get duration() {
    return this.length;
  }
  getChannelData() {
    return new Float32Array(this.length);
  }
  copyToChannel() {}
}

/** A voice file as the server answers it: a sprite's manifest, or four bytes of its audio. */
const served = (url: string, manifest: object) => new Response(url.endsWith('.json') ? JSON.stringify(manifest) : new Uint8Array(4));

/** The voice files as the server has them; `down` lists the sprites that fail to load. */
function serve(down: Set<string>) {
  return vi.fn((url: string) => {
    const sprite = /voice-(\w+)\./.exec(url)![1];
    if (down.has(sprite)) return Promise.reject(new Error('offline'));
    const manifest = { sampleRate: 1, version: '1', clips: { [`${sprite === 'radio' ? 'en' : 'mod'}:clip`]: [0, 1], ...(sprite === 'radio' ? {} : { 'sys:line': [3, 2] }) } };
    return Promise.resolve(served(url, manifest));
  });
}

describe('loading the voices', () => {
  let now = 0;
  beforeEach(() => {
    vi.resetModules();
    now = 0;
    vi.spyOn(performance, 'now').mockImplementation(() => now);
    vi.stubGlobal('AudioBuffer', class extends FakeBuffer {
      constructor({ length }: { length: number }) {
        super(length);
      }
    });
    vi.stubGlobal('OfflineAudioContext', class {
      decodeAudioData = () => Promise.resolve(new FakeBuffer(2));
    });
    vi.spyOn(console, 'warn').mockImplementation(() => {});
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  });

  it("tries the language's sprite again after a pause once it failed, and keeps the radio's", async () => {
    const down = new Set(['en']);
    const fetch = serve(down);
    vi.stubGlobal('fetch', fetch);
    const { loadVoice } = await import('./voice');
    const first = await loadVoice();
    expect(first.partial).toBe(true);
    expect(Object.keys(first.clips)).toEqual(['en:clip']);
    // wanted again at once: the same voice, nothing fetched
    const calls = fetch.mock.calls.length;
    expect(await loadVoice()).toBe(first);
    expect(fetch.mock.calls.length).toBe(calls);
    // after the pause, the language's sprite is there
    down.clear();
    now = 11000;
    const second = await loadVoice();
    expect(second.partial).toBeFalsy();
    expect(Object.keys(second.clips).sort()).toEqual(['en:clip', 'mod:clip']);
    // the flight computer's lines stay on the server until they are said
    expect(first.lines).toEqual({});
    expect(second.lines).toEqual({ 'sys:line': 2 });
    expect((await second.line('sys:line')).offset).toBe(0.25);
    // the radio's sprite was not loaded twice
    expect(fetch.mock.calls.filter(([url]) => String(url).includes('voice-radio')).length).toBe(2);
    expect(await loadVoice()).toBe(second);
  });

  it('waits twice as long after each further failure', async () => {
    const fetch = serve(new Set(['en']));
    vi.stubGlobal('fetch', fetch);
    const { loadVoice } = await import('./voice');
    await loadVoice();
    now = 11000;
    await loadVoice();
    const tries = () => fetch.mock.calls.filter(([url]) => String(url).includes('voice-en')).length;
    expect(tries()).toBe(2);
    now = 25000;
    await loadVoice();
    expect(tries()).toBe(2);
    now = 32000;
    await loadVoice();
    expect(tries()).toBe(3);
  });

  it("ignores the failure of a language's load that a newer load has overtaken", async () => {
    let failEnglish: (error: Error) => void = () => {};
    const manifest = (sprite: string) => ({ sampleRate: 1, version: '1', clips: { [`${sprite === 'radio' ? 'en' : 'mod'}:clip`]: [0, 1], ...(sprite === 'radio' ? {} : { 'sys:line': [3, 2] }) } });
    let radioCalls = 0;
    let englishCalls = 0;
    const fetch = vi.fn((url: string) => {
      const sprite = /voice-(\w+)\./.exec(url)![1];
      if (sprite === 'radio' && url.endsWith('.json') && radioCalls++ === 0) return Promise.reject(new Error('offline'));
      if (sprite === 'en' && url.endsWith('.json') && englishCalls++ === 0) return new Promise((_, reject) => (failEnglish = reject));
      return Promise.resolve(served(url, manifest(sprite)));
    });
    vi.stubGlobal('fetch', fetch);
    const { loadVoice } = await import('./voice');
    // the first load loses its radio sprite while its language's fetch hangs; a second one succeeds
    await expect(loadVoice()).rejects.toThrow();
    const second = await loadVoice();
    expect(second.partial).toBeFalsy();
    failEnglish(new Error('late'));
    await new Promise((resolve) => setTimeout(resolve, 0));
    now = 11000;
    expect(await loadVoice()).toBe(second);
  });
});
