import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { AT_TRACK, BITES, cards, cardTurn, GRASPS, KINDS, LAYS, LOOKS_RIGHT, ROAR, ROWS, soldout, STAIRS, STAND, STAND_EYES, STAND_SECONDS, USHER, usherHand, usherMouth, BITTEN } from './soldout';

describe('the scene chapter 12 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('is sold out: every place taken by cardboard but his own and the last one’s, never two of a kind side by side', () => {
    const all = cards();
    expect(all.length).toBe(ROWS.count * ROWS.seats - 2 - 2 * STAIRS.length);
    expect(cards()).toEqual(all);
    for (let i = 1; i < all.length; i++) if (all[i].at.y === all[i - 1].at.y && all[i].at.z - all[i - 1].at.z < ROWS.apart * 1.5) expect(all[i].kind).not.toBe(all[i - 1].kind);
    for (const { at, kind } of all) {
      expect(kind >= 0 && kind < KINDS).toBe(true);
      expect(Math.abs(at.z)).toBeLessThan(STAND.half - 2);
      expect(at.y + 39).toBeLessThan(STAND.high);
    }
  });

  it('eats, looks at the last one, and turns it to the track', () => {
    const order = [0, ROAR[0], BITES, ROAR[1], LOOKS_RIGHT, LAYS, GRASPS, AT_TRACK, STAND_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(cardTurn(GRASPS)).toBeCloseTo(0, 9);
    expect(cardTurn(AT_TRACK)).toBeCloseTo(-Math.PI / 2, 9);
  });

  it('keeps his wrist within an arm’s reach of his shoulder', () => {
    // seated: the shoulders some 1.1 m over the floor, the right one towards -z as he faces the track
    const shoulder = USHER.clone().add(new THREE.Vector3(0, 11.5, -3.5));
    for (let t = 0; t < STAND_SECONDS; t += 0.05) expect(usherHand(t).distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(11.8);
  });

  it('tells it shot by shot, the cameras inside the stand, the backs of the crowd in one of them', () => {
    expect(STAND_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(STAND_SECONDS, 6);
    for (const { from } of STAND_EYES) expect(from.x > STAND.glass && from.x < STAND.back && Math.abs(from.z) < STAND.half && from.y < STAND.high).toBe(true);
    expect(STAND_EYES.some(({ from, at }) => from.x > at.x + 40)).toBe(true);
  });

  it('has one living soul in it', () => {
    const { people, extras } = planOf('soldout');
    expect(people.length).toBe(1);
    expect(extras).toBeUndefined();
    const root = soldout();
    for (let t = 0; t <= STAND_SECONDS; t += 0.5) (root.userData.play as (t: number) => void)(t);
    expect(root.children.length).toBeGreaterThan(12);
  });

  it('has his mouth open before the bread is at it, wide enough for it, closes it on the bite and chews on', () => {
    // from the jaw's joint to the lip some 2.1 units; the bread and what is in it 0.55 thick
    const gap = (t: number) => 2.1 * usherMouth(t).open;
    for (let t = 0; t < STAND_SECONDS; t += 0.02) if (t < BITES + 0.1 && usherMouth(t).near > 0.85) expect(gap(t), `at ${t.toFixed(2)} s`).toBeGreaterThan(0.55);
    // its edge goes no farther in than the teeth
    const { held } = usherMouth(BITES);
    expect(1.15 - held.z).toBeLessThan(0.6);
    expect(usherMouth(BITTEN).open).toBeLessThan(0.05);
    const chewing = Array.from({ length: 60 }, (_, k) => usherMouth(BITTEN + 1 + k * 0.05).open);
    expect(Math.max(...chewing)).toBeGreaterThan(0.08);
    expect(Math.min(...chewing)).toBeLessThan(0.02);
    expect(usherMouth(LOOKS_RIGHT).open).toBeLessThan(0.02);
  });
});
