import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { AT_TABLE, bends, CARD_OUT, COVER_EYES, COVER_SECONDS, coverHall, GONE, inCover, knifeAt, MEASURES, NUDGES, PLATE, READS, SETS_DOWN, STEWARD, stewardGaze, stewardHand, stewardStands } from './cover';
import { PLATES_AT, SEATS } from './hall';

describe('the scene chapter 19 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('tells one thing after the other, his hand within his arm’s reach', () => {
    const order = [0, AT_TABLE, MEASURES, NUDGES, CARD_OUT, READS, SETS_DOWN, GONE, COVER_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    for (let t = 0; t < GONE; t += 0.05) {
      const { at, turn } = stewardStands(t);
      // the table before him at -z: his right is towards +x
      const shoulder = new THREE.Vector3(-3.5, 28, 0).applyQuaternion(turn).add(at);
      expect(shoulder.x).toBeCloseTo(3.5, 5);
      expect(shoulder.z).toBeLessThan(STEWARD.z + 1e-6);
      expect(stewardHand(t).at.distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      expect(Number.isFinite(stewardGaze(t).length())).toBe(true);
    }
    expect(bends(READS + 1)).toBeCloseTo(0, 6);
  });

  it('finds room for a ninth plate between two of the eight, and moves the knife by a hair', () => {
    const next = new THREE.Vector3(Math.sqrt(0.5 - Math.SQRT1_2 / 2) * PLATES_AT, PLATE.y, Math.sqrt(0.5 + Math.SQRT1_2 / 2) * PLATES_AT);
    expect(SEATS).toBe(8);
    expect(next.distanceTo(PLATE)).toBeGreaterThan(10.4);
    const moved = knifeAt(0) - knifeAt(COVER_SECONDS);
    expect(moved).toBeGreaterThan(0.2);
    expect(moved).toBeLessThan(1);
  });

  it('shows it shot by shot, and leaves the cover alone at the end', () => {
    expect(COVER_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(COVER_SECONDS, 6);
    expect(stewardStands(GONE + 0.1).at.y).toBeLessThan(-1000);
    const { people, film } = planOf('cover');
    expect(people.map(({ figure }) => figure)).toEqual(['steward']);
    expect(film![1].at.distanceTo(inCover(COVER_EYES[1].at))).toBe(0);
    const root = coverHall();
    const hand = new THREE.Object3D();
    for (let t = 0; t <= COVER_SECONDS; t += 0.5) {
      (root.userData.play as (t: number) => void)(t);
      hand.position.copy(inCover(stewardHand(t).at));
      hand.updateMatrixWorld();
      (root.userData.hold as (t: number, wrist: THREE.Object3D) => void)(t, hand);
    }
    // entered again, the hall is in it again
    expect(coverHall().children).toHaveLength(2);
  });
});
