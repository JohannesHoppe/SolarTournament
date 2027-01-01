import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { ADA_SEAT, adaGaze, adaHand, COIN, COIN_USED, FITS, HALF, HIGHER, inSeaview, IS_LOVELY, LAID_DOWN, offBy, RING, seaview, SEAVIEW_EYES, SEAVIEW_SECONDS, SLOT, sunBurns, TELL_THEM, THE_SUN, WALT_SEAT, waltGaze, waltHand, WRITES, writing } from './seaview';

describe('the scene chapter 17 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('tells one thing after the other, each hand within its arm’s reach', () => {
    const order = [0, HIGHER, FITS, THE_SUN, LAID_DOWN, COIN, TELL_THEM, IS_LOVELY, ...WRITES, COIN_USED, SEAVIEW_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // facing the window, the right is towards +x; measured on the two figures sitting so
    const [his, hers] = [WALT_SEAT.clone().add(new THREE.Vector3(4.4, 12, -1.4)), ADA_SEAT.clone().add(new THREE.Vector3(3.4, 10.3, -1.6))];
    for (let t = 0; t < SEAVIEW_SECONDS; t += 0.05) {
      expect(waltHand(t).at.distanceTo(his), `his at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      expect(adaHand(t).at.distanceTo(hers), `hers at ${t.toFixed(2)} s`).toBeLessThan(10.8);
      for (const gaze of [waltGaze(t), adaGaze(t)]) expect(Number.isFinite(gaze.length())).toBe(true);
    }
  });

  it('brings the printed sun into the ring on the glass, as the eye behind them sees it', () => {
    expect(offBy(HIGHER).length()).toBeGreaterThan(3);
    for (let t = FITS; t < LAID_DOWN - 1.2; t += 0.1) expect(offBy(t).length()).toBeLessThan(0.12);
    // the ring is on the pane
    expect(Math.abs(RING.at.x)).toBeLessThan(25 - RING.radius);
    expect(Math.abs(RING.at.y - 27)).toBeLessThan(13 - RING.radius);
  });

  it('puts the coin into the slot as the lamp comes on, which burns until it is used up', () => {
    expect(waltHand(COIN).at.distanceTo(SLOT)).toBeLessThan(3.8);
    expect([COIN - 0.1, COIN + 0.1, COIN_USED - 0.1, COIN_USED + 0.1].map(sunBurns)).toEqual([false, true, true, false]);
  });

  it('writes three rows, one after the other', () => {
    expect(writing(0)).toEqual({ row: 0, share: 0 });
    expect(writing((WRITES[0] + WRITES[1]) / 2)).toEqual({ row: 1, share: expect.closeTo(0.5, 5) });
    expect(writing(SEAVIEW_SECONDS)).toEqual({ row: 2, share: 1 });
  });

  it('shows it shot by shot, the two in their chairs', () => {
    expect(SEAVIEW_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(SEAVIEW_SECONDS, 6);
    for (const { from } of SEAVIEW_EYES) expect(Math.abs(from.x) < HALF.x && from.y < HALF.y * 2 && Math.abs(from.z) < HALF.z).toBe(true);
    const { people, film } = planOf('seaview');
    expect(people.map(({ who, seated }) => [who, seated])).toEqual([['walt', true], ['ada', true]]);
    expect(film![0].from.distanceTo(inSeaview(SEAVIEW_EYES[0].from))).toBe(0);
    const root = seaview();
    const hand = new THREE.Object3D();
    for (let t = 0; t <= SEAVIEW_SECONDS; t += 0.25) {
      (root.userData.play as (t: number) => void)(t);
      for (const reach of [waltHand(t), adaHand(t)]) {
        hand.position.copy(inSeaview(reach.at));
        hand.updateMatrixWorld();
        (root.userData.hold as (t: number, wrist: THREE.Object3D) => void)(t, hand);
      }
    }
    expect(root.children.length).toBeGreaterThan(20);
  });
});
