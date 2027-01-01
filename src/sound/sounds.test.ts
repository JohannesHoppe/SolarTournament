import { describe, expect, it } from 'vitest';
import { synthesizeSounds } from './sounds';

/** The one thing of Web Audio the effects need: a buffer to write into. */
const context = {
  sampleRate: 8000,
  createBuffer: (_channels: number, length: number, sampleRate: number) => {
    const data = new Float32Array(length);
    return { length, duration: length / sampleRate, getChannelData: () => data };
  },
} as unknown as BaseAudioContext;

describe('The synthesized effects', () => {
  const sounds = Object.entries(synthesizeSounds(context));

  it('are heard, never clip, and start and end in silence, so none of them clicks', () => {
    expect(sounds.length).toBe(5);
    for (const [name, buffer] of sounds) {
      const data = buffer.getChannelData(0);
      const loudest = data.reduce((most, value) => Math.max(most, Math.abs(value)), 0);
      expect(loudest, name).toBeGreaterThan(0.2);
      expect(loudest, name).toBeLessThanOrEqual(1);
      expect(Math.abs(data[0]), name).toBeLessThan(0.1);
      expect(Math.abs(data[data.length - 1]), name).toBeLessThan(0.1);
    }
  });
});
