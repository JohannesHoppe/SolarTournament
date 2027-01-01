import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { HEAD_ON, HEDDA_AT, ICE, iceAt, MAIL, NINTH_EYES, NINTH_SECONDS, ninth, NO_SEA, ON_BRIDGE, OVER_BOW, patienceAt, THE_SEA } from './ninth';
import { patience } from './patience';

describe('the scene chapter 18 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('tells one thing after the other, and Hedda alone stands in it, on her bridge', () => {
    const order = [0, THE_SEA, OVER_BOW, ON_BRIDGE, NO_SEA, ICE, HEAD_ON, MAIL, NINTH_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(NINTH_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(NINTH_SECONDS, 6);
    const { people, empty } = planOf('ninth');
    expect(people.map(({ who, at }) => [who, at])).toEqual([['hedda', HEDDA_AT]]);
    // the arena's rocks would hang in the picture
    expect(empty).toBe(true);
  });

  it('keeps Patience out of the hole, over its disk, and large enough to be seen in the first picture', () => {
    for (let t = 0; t <= NINTH_SECONDS; t += 0.5) expect(patienceAt(t).length()).toBeGreaterThan(14000 + 6500 / 2);
    // 650 m of her over some 25° of the picture
    const seen = 13000 / NINTH_EYES[0].from.distanceTo(patienceAt(1.5));
    expect(seen).toBeGreaterThan(0.35);
    expect(seen).toBeLessThan(0.55);
  });

  it('rides along with her, the camera as far from her at the end as at the start', () => {
    const { from, to } = NINTH_EYES[1];
    expect(to!.clone().sub(patienceAt(ON_BRIDGE)).distanceTo(from.clone().sub(patienceAt(OVER_BOW)))).toBeLessThan(1);
  });

  it('lets the ice fall into the disk and be gone', () => {
    expect(iceAt(ICE).at.y).toBeGreaterThan(9000);
    expect(iceAt(ICE + 3.7).at.y).toBeCloseTo(0, 6);
    expect(iceAt(ICE + 3.7).burns).toBeCloseTo(1, 6);
    const root = ninth();
    const play = root.userData.play as (t: number) => void;
    const [ship, block, spark] = root.children;
    play(ICE + 1);
    expect([block.visible, spark.visible]).toEqual([true, false]);
    play(ICE + 3.5);
    expect([block.visible, spark.visible]).toEqual([expect.any(Boolean), true]);
    play(HEAD_ON + 1);
    expect([block.visible, spark.visible]).toEqual([false, false]);
    expect(ship.position.distanceTo(patienceAt(HEAD_ON + 1))).toBe(0);
    // a copy: the hauler the jobs set out stays theirs
    expect(ship).not.toBe(patience().root);
    expect(new THREE.Box3().setFromObject(ship).isEmpty()).toBe(false);
  });
});
