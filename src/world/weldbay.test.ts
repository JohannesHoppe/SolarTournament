import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arcAt, COVER_OFF, coverAt, gripAt, LAMP, LAMP_HIT, lampAt, SEAM, TURNED, WELD_SPOTS, welding } from './weldbay';
import { PSYCHE_FALL } from './yard';

describe('the scene chapter 1 begins with', () => {
  it('lets the cover go off the hull’s shoulder, slowly and in Psyche’s pull alone, until it meets the lamp', () => {
    const at = (t: number) => coverAt(t).clone();
    expect(at(0)).toEqual(at(COVER_OFF));
    expect(at(LAMP_HIT).distanceTo(LAMP)).toBeLessThan(25);
    // no faster than a slow walk, and nothing but the pull changes its flight
    const step = 0.1;
    for (let t = COVER_OFF + 0.5; t < LAMP_HIT - 0.5; t += 0.5) {
      const bend = at(t + step).add(at(t - step)).addScaledVector(at(t), -2).divideScalar(step * step);
      expect(bend.distanceTo(new THREE.Vector3(0, -PSYCHE_FALL, 0))).toBeLessThan(0.01);
      expect(at(t + step).distanceTo(at(t)) / step).toBeLessThan(45);
    }
    // it bounces off
    expect(at(LAMP_HIT + 2).distanceTo(LAMP)).toBeGreaterThan(at(LAMP_HIT).distanceTo(LAMP));
  });

  it('passes behind Pim’s back, never through her', () => {
    const chest = WELD_SPOTS.pim.clone().setY(WELD_SPOTS.pim.y + 22);
    for (let t = COVER_OFF; t < TURNED; t += 0.1) expect(coverAt(t).distanceTo(chest), `${t}`).toBeGreaterThan(50);
  });

  it('has her weld within an arm and a torch of the seam, and stop once her lamp is out', () => {
    const shoulder = WELD_SPOTS.pim.clone().setY(WELD_SPOTS.pim.y + 26);
    for (let t = 0; t < LAMP_HIT; t += 0.5) {
      expect(gripAt(t).distanceTo(shoulder)).toBeLessThan(15);
      expect(gripAt(t).distanceTo(SEAM)).toBeLessThan(20);
      expect(welding(t)).toBe(1);
    }
    expect(Math.max(...[1, 2, 4, 5].map((t) => arcAt(t, false)))).toBeGreaterThan(0.6);
    expect(arcAt(TURNED, false)).toBe(0);
    expect(welding(TURNED + 1)).toBe(0);
    expect(lampAt(LAMP_HIT - 1, false)).toBe(1);
    expect(lampAt(LAMP_HIT + 1, false)).toBe(0);
    // it comes back, dimmer; without a flicker where motion is to be reduced
    expect(lampAt(TURNED, true)).toBe(lampAt(TURNED + 3, true));
    expect(lampAt(TURNED + 1, false)).toBeLessThan(0.8);
  });
});
