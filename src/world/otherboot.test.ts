import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { setFromEuler } from '../detthree';
import { stubCanvas } from '../test/canvas';
import { FOOT, offFace } from './miranda';
import { ANOTHER, DOORMAN, doormanFacing, doormanHand, EDGE, FALLING, fallsAt, GIVES, LOOKS_DOWN, NEWCOMER, newcomerHand, onSill, otherboot, PASSES, PASSING, SILL_EYES, SILL_SECONDS, sillGaze, TAKES_IT, TO_RACK, WEARS } from './otherboot';

describe('the scene chapter 13 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('lets the boot fall as long and as fast as Miranda pulls it from the cliff’s edge', () => {
    // three and a half minutes, at 17 m/s: what the caption says
    expect(FALLING / 60).toBeCloseTo(3.5, 0);
    expect(PASSING / 20).toBeGreaterThan(16);
    expect(PASSING / 20).toBeLessThan(18);
    // still falling as they look at his foot, and clear of the sill
    expect(onSill(fallsAt(LOOKS_DOWN - 1, PASSES)).y).toBeGreaterThan(FOOT);
    expect(fallsAt(PASSES, PASSES).z).toBeGreaterThan(EDGE);
    const at = onSill(fallsAt(PASSES, PASSES));
    expect(offFace(at.x, at.z)).toBeGreaterThan(0);
  });

  it('seats him high enough for his soles to stand on the sill, not in it', () => {
    expect(NEWCOMER.y).toBeGreaterThan(12);
  });

  it('tells one thing after the other, the hands within an arm’s reach', () => {
    const order = [0, PASSES, LOOKS_DOWN, TO_RACK, TAKES_IT, GIVES, WEARS, ANOTHER, SILL_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (let t = 0; t < SILL_SECONDS; t += 0.05) {
      const turn = doormanFacing(t);
      const his = new THREE.Vector3(-3.6, 28.5, 0).applyQuaternion(setFromEuler(new THREE.Quaternion(), 0, turn, 0)).add(DOORMAN);
      const watch = doormanHand(t);
      if (watch.share > 0.95) expect(watch.at.distanceTo(his), `the watch at ${t.toFixed(2)} s`).toBeLessThan(12.2);
      const other = newcomerHand(t);
      if (other.share > 0.95) expect(other.at.distanceTo(NEWCOMER.clone().add(new THREE.Vector3(-3.5, 11.5, 0))), `the newcomer at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      for (const doorman of [true, false]) expect(Number.isFinite(sillGaze(t, doorman).length())).toBe(true);
    }
  });

  it('shows it shot by shot, two people in it', () => {
    expect(SILL_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(SILL_SECONDS, 6);
    for (const { from } of SILL_EYES) expect(from.y > 0 && from.z > 60).toBe(true);
    expect(planOf('otherboot').people.map(({ figure }) => figure)).toEqual(['doorman', 'newcomer']);
    const root = otherboot();
    for (let t = 0; t <= SILL_SECONDS; t += 0.5) (root.userData.play as (t: number) => void)(t);
    expect(root.children.length).toBeGreaterThan(8);
  });
});
