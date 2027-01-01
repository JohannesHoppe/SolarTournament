import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { sin } from '../detmath';
import { stubCanvas } from '../test/canvas';
import { ENCELADUS_FALL, SATURN_AT } from './enceladus';
import { BANDIT, COLD, DEAD, DIRECTOR, fallen, inLounge, LANDED, LOUNGE_ROOM, LOVELY, MOTHER, REHEARSAL_EYES, REHEARSAL_SECONDS, rehearsal, SHEET, SINKING, tilt, TIPS, WATCH } from './rehearsal';

describe('the scene chapter 10 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('lets him fall as a rod falls in the moon’s pull, for some ten seconds', () => {
    // upright to the eye as the film begins, flat on the carpet at LANDED
    expect(tilt(0)).toBeLessThan(0.04);
    expect(tilt(LANDED)).toBeCloseTo(Math.PI / 2, 9);
    const step = 1e-3;
    for (let t = 1; t < LANDED - 0.1; t += 0.5) {
      const speeding = (tilt(t + step) - 2 * tilt(t) + tilt(t - step)) / (step * step);
      expect(speeding, `at ${t} s`).toBeCloseTo(TIPS * TIPS * sin(tilt(t)), 4);
    }
    // in the air for as long as from two degrees over to the ground
    let begun = 0;
    while (tilt(begun) < Math.PI / 90) begun += 0.01;
    expect(LANDED - begun).toBeGreaterThan(9);
    expect(ENCELADUS_FALL * 0.05).toBeCloseTo(0.115, 2);
  });

  it('never sinks him into the carpet, and has him still at the end', () => {
    const back = new THREE.Vector3();
    for (let t = 0; t < REHEARSAL_SECONDS; t += 0.1) {
      const { at, turn } = fallen(t);
      for (const [x, y, z] of [[0, 0, -2.6], [0, 20, -2.6], [0, 36, -2.6]]) expect(back.set(x, y, z).applyQuaternion(turn).add(at).y, `at ${t} s`).toBeGreaterThan(-0.05);
    }
    expect(tilt(LANDED + 0.9)).toBeLessThan(Math.PI / 2 - 0.02);
    expect(tilt(LANDED + 1.9)).toBe(Math.PI / 2);
    // he has room to lie, beside the dead one, clear of the director
    expect(BANDIT.z - 40).toBeGreaterThan(-LOUNGE_ROOM.z);
    expect(Math.abs(BANDIT.x - DEAD.x)).toBeGreaterThan(24);
    expect(DIRECTOR.z - BANDIT.z).toBeGreaterThan(30);
  });

  it('tells it shot by shot, the cameras inside the lounge, Saturn in the window behind him', () => {
    expect(REHEARSAL_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(REHEARSAL_SECONDS, 6);
    for (const { from } of REHEARSAL_EYES) expect(Math.abs(from.x) < LOUNGE_ROOM.x && from.y < LOUNGE_ROOM.high && Math.abs(from.z) < LOUNGE_ROOM.z).toBe(true);
    const order = [MOTHER, SINKING, COLD, WATCH, LANDED, LOVELY, SHEET, REHEARSAL_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    // where the way to Saturn leaves through the window
    const { from } = REHEARSAL_EYES[1];
    const way = SATURN_AT.clone().sub(inLounge(from));
    const out = from.clone().addScaledVector(way, (-LOUNGE_ROOM.x - from.x) / way.x);
    expect(Math.abs(out.z), `z ${out.z}`).toBeLessThan(LOUNGE_ROOM.z);
    expect(out.y, `y ${out.y}`).toBeLessThan(LOUNGE_ROOM.high);
    expect(out.y).toBeGreaterThan(10);
  });

  it('has its people in their places', () => {
    const { people, extras, acts } = planOf('rehearsal');
    expect(people.map(({ who }) => who)).toEqual(['bandit', 'crisp']);
    expect(extras?.map(({ figure }) => figure)).toEqual(['corpse']);
    expect(acts?.[0].body?.(0).at.distanceTo(inLounge(BANDIT))).toBeLessThan(0.2);
    expect(rehearsal().children.length).toBeGreaterThan(8);
  });
});
