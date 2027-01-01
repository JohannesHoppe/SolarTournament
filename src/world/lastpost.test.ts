import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { setFromEuler } from '../detthree';
import { stubCanvas } from '../test/canvas';
import { POST_CLERK, postFacing, postGaze, postHand, COUNTER, DROPS, DUST, FEELS, HEAP, heapHigh, lastpost, letterFalls, LIES, MOUTH, NEXT, NINTH, POST_EYES, POST_SECONDS, PUTS_DOWN, STAMPS, TAKES, TAKES_STAMP, TURNS_BACK, TURNS_ROUND } from './lastpost';

describe('the scene chapter 15 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('heaps the letters as high as she is, clear of where she stands', () => {
    expect(heapHigh(HEAP.at.x, HEAP.at.z)).toBeCloseTo(HEAP.high, 0);
    expect(HEAP.high / 20).toBeGreaterThan(1.6);
    expect(heapHigh(POST_CLERK.x - 3, POST_CLERK.z)).toBe(0);
    // and nowhere steeper than letters lying on letters hold, some 40 degrees where the walls hold them
    for (let x = HEAP.at.x + 2; x < 0; x += 2)
      for (let z = HEAP.at.z + 2; z < HEAP.at.z + HEAP.out; z += 2) {
        const [across, along] = [heapHigh(x + 1, z) - heapHigh(x - 1, z), heapHigh(x, z + 1) - heapHigh(x, z - 1)];
        expect(Math.sqrt(across * across + along * along) / 2, `${x}, ${z}`).toBeLessThan(0.85);
      }
  });

  it('drops the letter through the sack and out of it onto the heap', () => {
    expect(letterFalls(DROPS).at.y).toBeGreaterThan(MOUTH.y);
    let above = letterFalls(DROPS).at;
    for (let t = DROPS + 0.05; t <= LIES + 0.5; t += 0.05) {
      const { at } = letterFalls(t);
      expect(at.y, `at ${t.toFixed(2)} s`).toBeLessThanOrEqual(above.y + 1e-6);
      expect(at.distanceTo(above), `at ${t.toFixed(2)} s`).toBeLessThan(1.6);
      expect(at.y).toBeGreaterThan(heapHigh(at.x, at.z) - 0.6);
      above = at;
    }
    expect(above.y).toBeCloseTo(heapHigh(above.x, above.z) + 0.5, 1);
  });

  it('tells one thing after the other, her hand within her arm’s reach', () => {
    const order = [0, STAMPS, PUTS_DOWN, TAKES, DROPS, LIES, TURNS_ROUND, FEELS, DUST, TURNS_BACK, TAKES_STAMP, NEXT, POST_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (let t = 0; t < POST_SECONDS; t += 0.05) {
      // on her way round the hand goes with her
      if (Math.abs(t - TURNS_ROUND) < 0.9 || (t > TURNS_BACK - 0.2 && t < TURNS_BACK + 1.1)) continue;
      const shoulder = new THREE.Vector3(-3.4, 27.5, 0).applyQuaternion(setFromEuler(new THREE.Quaternion(), 0, postFacing(t), 0)).add(POST_CLERK);
      expect(postHand(t).distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      expect(Number.isFinite(postGaze(t).length())).toBe(true);
    }
    expect(postHand(STAMPS).y).toBeGreaterThan(COUNTER.top);
    // the fingers are in the hole, a hand's length ahead of the wrist
    expect(postHand(FEELS).distanceTo(NINTH)).toBeLessThan(1.5);
  });

  it('shows it shot by shot, one woman in it', () => {
    expect(POST_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(POST_SECONDS, 6);
    for (const { from } of POST_EYES) expect(Math.abs(from.x) < 48 && from.y < 58 && Math.abs(from.z) < 44).toBe(true);
    expect(planOf('lastpost').people.map(({ figure }) => figure)).toEqual(['clerk']);
    const root = lastpost();
    for (let t = 0; t <= POST_SECONDS; t += 0.5) (root.userData.play as (t: number) => void)(t);
    expect(root.children.length).toBeGreaterThan(20);
  });
});
