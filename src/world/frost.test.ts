import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FROST_VALUES, mirrorGiant } from './frost';

describe('the giant planet bare ice mirrors', () => {
  const { frostGiant, frostGiantLight } = FROST_VALUES;

  it('stands where the sky shows it, as wide as it is there', () => {
    mirrorGiant(new THREE.Vector3(0, 300, 400), 300, 0x808080);
    expect(frostGiant.value.x).toBe(0);
    expect(frostGiant.value.y).toBeCloseTo(0.6, 9);
    expect(frostGiant.value.z).toBeCloseTo(0.8, 9);
    // a radius of 300 at 500: the sine of its half angle is 0.6
    expect(frostGiant.value.w).toBeCloseTo(0.8, 9);
    expect(frostGiantLight.value.getHex()).toBe(0x808080);
  });

  it('leaves nothing of the last world in a sky without one', () => {
    mirrorGiant(new THREE.Vector3(0, 0, 10), 1, 0xffffff);
    mirrorGiant();
    expect(frostGiantLight.value.getHex()).toBe(0);
    // no cosine: the shader skips it
    expect(frostGiant.value.w).toBeGreaterThan(1);
  });
});
