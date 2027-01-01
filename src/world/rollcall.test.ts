import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { ADMIRAL, admiralGaze, admiralHand, CHAIRS, CALLS_FIRST, HALL, HIS_CHAIR, CALLS_LAST, LAST_TICK, ANSWERS, ROLL_EYES, ROLL_SECONDS, rollcall, CALLS_SECOND, TICK, tickAt, TICKS_ON } from './rollcall';

describe('the scene chapter 14 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('sets forty chairs, his own beside the lectern, all of them in the hall', () => {
    expect(CHAIRS.rows * CHAIRS.seats).toBe(40);
    expect(CHAIRS.first - (CHAIRS.rows - 1) * CHAIRS.step).toBeGreaterThan(HALL.from + 8);
    expect(HIS_CHAIR.x).toBeGreaterThan(CHAIRS.first + 9);
    expect(HIS_CHAIR.x).toBeLessThan(ADMIRAL.x);
  });

  it('calls, waits and ticks off, one name after the other, the pen within his arm’s reach', () => {
    const order = [0, CALLS_FIRST, TICK, CALLS_SECOND, TICKS_ON, CALLS_LAST, ANSWERS, LAST_TICK, ROLL_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    const shoulder = ADMIRAL.clone().add(new THREE.Vector3(-1.5, 27.5, -3.5));
    for (let t = 0; t < ROLL_SECONDS; t += 0.05) {
      expect(admiralHand(t).distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(12.2);
      expect(Number.isFinite(admiralGaze(t).length())).toBe(true);
    }
    // the hand is at the page for each tick, down it from name to name, and off it as he waits
    for (const when of [TICK, TICKS_ON, LAST_TICK]) expect(admiralHand(when).distanceTo(tickAt(when))).toBeLessThan(4.5);
    expect(tickAt(TICK).x).toBeLessThan(tickAt(TICKS_ON).x);
    expect(tickAt(TICKS_ON).x).toBeLessThan(tickAt(LAST_TICK).x);
    expect(admiralGaze(ANSWERS - 1).distanceTo(HIS_CHAIR)).toBeLessThan(25);
  });

  it('shows it shot by shot, one man in it', () => {
    expect(ROLL_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(ROLL_SECONDS, 6);
    for (const { from } of ROLL_EYES) expect(from.x > HALL.from && from.x < HALL.to && from.y > 0 && from.y < HALL.high && Math.abs(from.z) < HALL.half).toBe(true);
    expect(planOf('rollcall').people.map(({ who }) => who)).toEqual(['vey']);
    const root = rollcall();
    for (let t = 0; t <= ROLL_SECONDS; t += 0.5) (root.userData.play as (t: number) => void)(t);
    expect(root.children.length).toBeGreaterThan(50);
  });
});
