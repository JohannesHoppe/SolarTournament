import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { Randomizer } from '../random';
import { Blink, MOTIONS, Mouth, roleOf } from './gestures';
import { planOf } from '../campaign/scenes';

/** The JSON chunk of a binary glTF in public/assets/people. */
function gltf(name: string): { nodes: { name?: string }[]; animations?: { name: string; channels: { target: { path: string } }[] }[]; skins?: unknown[] } {
  const data = readFileSync(`public/assets/people/${name}.glb`);
  return JSON.parse(data.subarray(20, 20 + data.readUInt32LE(12)).toString('utf8'));
}

describe('the people moving in a scene in person', () => {
  it('talks while speaking, listens while another speaks, and stands about in silence', () => {
    expect(roleOf('rask', 'rask')).toBe('talk');
    expect(roleOf('hedda', 'rask')).toBe('listen');
    expect(roleOf('hedda', null)).toBe('idle');
  });

  it('finds every motion a person takes among the shared motions, each turning bones and nothing else', () => {
    const animations = gltf('moves').animations ?? [];
    const names = new Set(animations.map((a) => a.name));
    for (const [who, motions] of Object.entries(MOTIONS)) for (const clip of Object.values(motions)) expect(names.has(clip), `${who}: ${clip}`).toBe(true);
    for (const animation of animations) {
      expect(animation.channels.length).toBeGreaterThan(20);
      for (const channel of animation.channels) expect(channel.target.path).toBe('rotation');
    }
  });

  it('finds every silent one’s figure, a dancer’s rigged with its dance among the shared motions, a posed one with how it stands about', () => {
    const names = new Set((gltf('moves').animations ?? []).map((a) => a.name));
    for (const scene of ['ballroom', 'gullet'] as const) {
      for (const { figure, motion, cast } of planOf(scene).extras ?? []) {
        if (cast) continue;
        const doc = gltf(`extra-${figure}`);
        if (motion) {
          expect(names.has(motion), `${figure}: ${motion}`).toBe(true);
          expect(doc.skins?.length, figure).toBe(1);
        } else {
          expect(doc.skins ?? [], figure).toHaveLength(0);
          expect(doc.nodes.some((n) => typeof (n as { extras?: { idle?: string } }).extras?.idle === 'string'), `${figure}: idle`).toBe(true);
        }
      }
    }
  });

  it('gives every person met in the flesh a rigged figure with the jaw and lids the game moves', () => {
    for (const who of Object.keys(MOTIONS)) {
      const doc = gltf(who);
      const bones = new Set(doc.nodes.map((n) => n.name));
      expect(doc.skins?.length, who).toBe(1);
      for (const bone of ['Bip01 Pelvis', 'Bip01 Head', 'Bip01 MJaw', 'Bip01 LEyeBlinkTop', 'Bip01 REyeBlinkTop']) expect(bones.has(bone), `${who}: ${bone}`).toBe(true);
    }
  });

  it('moves the jaw only while speaking, open and shut by syllables, and shuts it after', () => {
    const random = new Randomizer(3);
    const mouth = new Mouth();
    const openings: number[] = [];
    for (let i = 0; i < 300; i++) openings.push(mouth.step(1 / 60, true, () => random.nextFloat()));
    expect(Math.max(...openings)).toBeGreaterThan(0.5);
    expect(Math.min(...openings.slice(60))).toBeLessThan(0.2);
    let open = 1;
    for (let i = 0; i < 60; i++) open = mouth.step(1 / 60, false, () => random.nextFloat());
    expect(open).toBeLessThan(0.01);
  });

  it('blinks every two to six seconds, each blink shut for a moment and open again', () => {
    const random = new Randomizer(4);
    const blink = new Blink(() => random.nextFloat());
    const shut: number[] = [];
    let last = -1;
    for (let i = 0; i < 60 * 60; i++) {
      const closed = blink.step(1 / 60, () => random.nextFloat());
      if (closed > 0.9 && i - last > 30) {
        shut.push(i / 60);
        last = i;
      }
    }
    expect(shut.length).toBeGreaterThanOrEqual(10);
    expect(shut.length).toBeLessThanOrEqual(30);
    for (let k = 1; k < shut.length; k++) expect(shut[k] - shut[k - 1]).toBeGreaterThan(1.9);
  });
});
