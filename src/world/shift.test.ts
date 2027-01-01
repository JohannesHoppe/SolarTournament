import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { ALONE, ASKS_FUEL, BED, BELTED, DRINKS, GIVES_CUP, GIVES_KEY, HALF, HOW_LONG, KEEPER_AT, keeperGaze, keeperHand, keeperLies, LIES_DOWN, ONE_LOAD, reliefGaze, reliefHand, reliefStands, RING_RUNS, ringAt, shift, SHIFT_EYES, SHIFT_SECONDS, TAKES_CUP, THIRTY } from './shift';

/** A right shoulder of somebody standing at `at` facing `yaw`. */
const shoulder = (at: THREE.Vector3, yaw: number) => {
  const ahead = new THREE.Vector3(yaw > 1 ? 1 : yaw < -1 ? -1 : 0, 0, Math.abs(yaw) < 1 ? 1 : 0);
  return at.clone().add(new THREE.Vector3(-ahead.z * 3.5, 28.2, ahead.x * 3.5));
};

describe('the scene chapter 16 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('tells one thing after the other, each hand within its arm’s reach', () => {
    const order = [0, GIVES_KEY, BELTED, TAKES_CUP, GIVES_CUP, ASKS_FUEL, ONE_LOAD, LIES_DOWN, HOW_LONG, THIRTY, RING_RUNS, ALONE, DRINKS, SHIFT_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (let t = 0; t < SHIFT_SECONDS; t += 0.05) {
      const old = keeperHand(t);
      if (old.share > 0.9) expect(old.at.distanceTo(shoulder(KEEPER_AT, Math.PI / 2)), `the old one at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      const { at, yaw } = reliefStands(t);
      expect(reliefHand(t).at.distanceTo(shoulder(at, yaw)), `the young one at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      for (const gaze of [keeperGaze(t), reliefGaze(t)]) expect(Number.isFinite(gaze.length())).toBe(true);
    }
  });

  it('hands the things over: the fingers of both meet', () => {
    for (const when of [GIVES_KEY, GIVES_CUP]) {
      const apart = reliefHand(when).at.sub(keeperHand(when).at);
      // two hands' lengths between the wrists
      expect(apart.length()).toBeGreaterThan(5);
      expect(apart.length()).toBeLessThan(7.5);
    }
  });

  it('lays the old one on the bed the young one came from, the ring over all of him, and then nobody', () => {
    const { at, turn } = keeperLies(LIES_DOWN + 1);
    const head = new THREE.Vector3(0, 35, 0).applyQuaternion(turn).add(at);
    const front = new THREE.Vector3(0, 0, 1).applyQuaternion(turn);
    expect(front.y).toBeCloseTo(1, 6);
    for (const end of [at, head]) {
      expect(Math.abs(end.x - BED.x)).toBeLessThan(BED.long);
      expect(end.y).toBeGreaterThan(BED.top);
    }
    expect(ringAt(RING_RUNS)).toBeGreaterThan(at.x);
    expect(ringAt(ALONE)).toBeLessThan(head.x);
    expect(keeperLies(ALONE).at.y).toBeLessThan(-1000);
    expect(reliefStands(ALONE).at).toEqual(KEEPER_AT);
  });

  it('shows it shot by shot, one man twice', () => {
    expect(SHIFT_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(SHIFT_SECONDS, 6);
    for (const { from } of SHIFT_EYES) expect(Math.abs(from.x) < HALF.x && from.y < HALF.y * 2 && Math.abs(from.z) < HALF.z).toBe(true);
    expect(planOf('shift').people.map(({ who }) => who)).toEqual(['keeper', 'relief']);
    const root = shift();
    const hand = new THREE.Object3D();
    for (let t = 0; t <= SHIFT_SECONDS; t += 0.5) {
      (root.userData.play as (t: number) => void)(t);
      (root.userData.hold as (t: number, grip: THREE.Object3D) => void)(t, hand);
    }
    expect(root.children.length).toBeGreaterThan(20);
  });

  it('leaves the cup in the living one’s hand once the old one is gone', () => {
    const root = shift();
    (root.userData.play as (t: number) => void)(DRINKS);
    root.updateMatrixWorld(true);
    const cup = root.getObjectByName('cup')!;
    const held = cup.position.clone();
    const gone = new THREE.Object3D();
    gone.position.set(0, -4000, 0);
    gone.updateMatrixWorld(true);
    (root.userData.hold as (t: number, grip: THREE.Object3D) => void)(DRINKS, gone);
    expect(cup.position).toEqual(held);
    expect(held.distanceTo(reliefHand(DRINKS).at)).toBeLessThan(6);
  });
});
