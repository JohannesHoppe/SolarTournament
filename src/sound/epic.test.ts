import { describe, expect, it, vi } from 'vitest';
import { CUES } from '../../tools/sounds/cues';
import { mixCue, peakFrame, RATE } from '../../tools/sounds/mix';
import { INTRO_SECONDS, START_AT } from '../game/opening';
import { followStart, loadEpic, RADIO_BACK, SHOW_DRIFT, SHOW_LATE, START_SILENCE, startLight } from './epic';

const context = { decodeAudioData: async () => ({ duration: 40 }) } as unknown as BaseAudioContext;
const answers = (index: Response, audio = new Response('mp3')) => vi.fn(async (url: unknown) => (String(url).includes('.json') ? index : audio)) as unknown as typeof fetch;
const json = () => new Response(JSON.stringify({ version: 'abc', cues: { start: [0.3, 13] } }), { headers: { 'content-type': 'application/json' } });

describe('the recorded sounds', () => {
  it('are loaded with their cuts, the file under its fingerprint', async () => {
    const get = answers(json());
    expect(await loadEpic(context, get)).toEqual({ buffer: { duration: 40 }, cues: { start: [0.3, 13] } });
    expect(vi.mocked(get).mock.calls[1][0]).toContain('epic.mp3?v=abc');
  });

  it('are missing without a fuss where the build has none', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await loadEpic(context, answers(new Response('', { status: 404 })))).toBeNull();
    // a development server answers with the page
    expect(await loadEpic(context, answers(new Response('<html>', { headers: { 'content-type': 'text/html' } })))).toBeNull();
    expect(await loadEpic(context, answers(json(), new Response('', { status: 404 })))).toBeNull();
    expect(await loadEpic(context, (async () => Promise.reject(new Error('offline'))) as typeof fetch)).toBeNull();
    expect(warn).toHaveBeenCalledTimes(1);
    warn.mockRestore();
  });
});

describe("the show of a round's start", () => {
  it('begins where the round stands, is set right when it drifts, and never starts after the hit', () => {
    expect(followStart(0, null)).toBe('play');
    expect(followStart(INTRO_SECONDS, 2)).toBe('play');
    expect(followStart(6, 6 + SHOW_DRIFT / 2)).toBe('keep');
    expect(followStart(START_AT + SHOW_LATE + 0.01, null)).toBe('keep');
  });

  it('darkens the world with the pull, blackens it in the silence and lights it all at the hit, once', () => {
    expect(startLight(INTRO_SECONDS)).toBe(1);
    expect(startLight(START_SILENCE[0] - 0.01)).toBeLessThan(0.4);
    expect(startLight(START_AT - 0.1)).toBeLessThan(0.05);
    // all of it back at the hit, and never more than that: nothing in the world glows
    expect(startLight(START_AT)).toBe(1);
    expect(startLight(START_AT + 5)).toBe(1);
    let rises = 0;
    for (let t = 0.05; t < START_AT + 3; t += 0.05) if (startLight(t) > startLight(t - 0.05) + 0.2) rises++;
    expect(rises).toBe(1);
  });

  it('is mixed with its hit on the moment the clamps let go, silent just before it', () => {
    expect(CUES.start.silence[0]).toBeCloseTo(START_SILENCE[0]);
    expect(CUES.start.silence[1]).toBeCloseTo(START_SILENCE[1]);
    expect(CUES.start.layers.filter((layer) => layer.at === START_AT).length).toBeGreaterThan(1);
  });
});

describe('the radio behind a blow', () => {
  it('stands back for mixes that exist, the farther the harder the blow', () => {
    for (const [name, [share, seconds]] of Object.entries(RADIO_BACK)) {
      expect(Object.keys(CUES)).toContain(name);
      expect(share).toBeLessThan(1);
      expect(seconds).toBeGreaterThan(0);
    }
    expect(RADIO_BACK.nova[0]).toBeLessThan(RADIO_BACK.hitHard[0]);
    expect(RADIO_BACK.hitHard[0]).toBeLessThan(RADIO_BACK.hit[0]);
  });
});

describe('a mix', () => {
  /** Quiet, but for one loud frame's worth of sound at `at` seconds. */
  const click = (at: number, length = 1) => {
    const samples = new Float32Array(2 * length * RATE).fill(0.01);
    samples.fill(0.5, 2 * at * RATE, 2 * (at * RATE + 480));
    return samples;
  };

  it("lays a sound's loudest moment where it belongs, whole or cut", () => {
    for (const from of ['peak', 'cut'] as const) {
      const mix = mixCue({ length: 3, layers: [{ sound: 'a', at: 2, db: 0, from }] }, () => click(0.5));
      expect(peakFrame(mix) / RATE).toBeCloseTo(from === 'peak' ? 2 : 2.012, 2);
    }
  });

  it('plays a slowed sound from its beginning, louder on the side it is panned to', () => {
    const mix = mixCue({ length: 3, layers: [{ sound: 'a', at: 0, db: 0, from: 'start', rate: 0.5, pan: 0.5, length: 2 }] }, () => click(0.5));
    expect(peakFrame(mix) / RATE).toBeCloseTo(1, 1);
    const loud = 2 * peakFrame(mix);
    expect(mix[loud]).toBeCloseTo(mix[loud + 1] / 2, 2);
  });

  it('holds its breath where it should, and cuts what would sound before it begins', () => {
    const mix = mixCue({ length: 1, layers: [{ sound: 'a', at: 0.1, db: 0 }], silence: [0.3, 0.4] }, () => click(0.5));
    expect(mix.length).toBe(2 * RATE);
    expect(Math.max(...mix.subarray(2 * 0.3 * RATE, 2 * 0.4 * RATE))).toBe(0);
    expect(mix[2 * 0.2 * RATE]).toBeGreaterThan(0);
  });
});
