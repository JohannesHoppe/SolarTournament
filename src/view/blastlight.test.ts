import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BlastLights, DARK_BEFORE, flashAt, novaLight } from './blastlight';

const FIRE = new THREE.Color(1, 0.85, 0.6);
const still = new THREE.Vector3();
const lightsOf = (lights: BlastLights) => lights.group.children as THREE.PointLight[];

describe('the light of an explosion', () => {
  it('is full within a tenth of a second and glows out over half a second more', () => {
    expect(flashAt(0)).toBe(0);
    expect(flashAt(0.05)).toBeCloseTo(1, 5);
    expect(flashAt(0.3)).toBeGreaterThan(0.25);
    expect(flashAt(0.6)).toBeLessThan(0.12);
    expect(flashAt(2)).toBe(0);
    for (let t = 0.06; t < 1.1; t += 0.01) expect(flashAt(t + 0.01)).toBeLessThan(flashAt(t));
  });

  it('burns with a fixed number of lights, the dimmest making way, cooling towards ember and going out', () => {
    const lights = new BlastLights(() => false, new THREE.Vector3(0, 0, 5000));
    const count = lightsOf(lights).length;
    for (let k = 0; k < 8; k++) {
      lights.flash(new THREE.Vector3(k * 1e6, 0, 0), 1000, still, FIRE);
      lights.update(0.05);
    }
    expect(lightsOf(lights)).toHaveLength(count);
    expect(lightsOf(lights).map((l) => l.position.x / 1e6).sort()).toEqual([5, 6, 7]);
    const newest = lightsOf(lights).find((l) => l.position.x === 7e6)!;
    const hot = newest.color.b / newest.color.r;
    for (let k = 0; k < 6; k++) lights.update(0.05);
    expect(newest.color.b / newest.color.r).toBeLessThan(hot);
    for (let k = 0; k < 30; k++) lights.update(0.05);
    expect(lightsOf(lights).every((l) => l.intensity === 0)).toBe(true);
  });

  it('never strobes under a laser held on one spot: hit after hit it goes on glowing', () => {
    const lights = new BlastLights(() => false, new THREE.Vector3(0, 0, 5000));
    let least = Infinity;
    for (let k = 0; k < 120; k++) {
      if (k % 10 === 0) lights.flash(new THREE.Vector3(k, 0, 0), 60, still, FIRE);
      lights.update(1 / 60);
      const burning = lightsOf(lights).filter((l) => l.intensity > 0);
      expect(burning).toHaveLength(1);
      if (k > 5) least = Math.min(least, burning[0].intensity);
    }
    // a third of the flash's full light at the least
    expect(least).toBeGreaterThan((3.2 * (3.5 * 60) * (3.5 * 60)) / 3);
  });

  it('stands a hit\'s light off the surface, towards the eye', () => {
    const lights = new BlastLights(() => false, new THREE.Vector3(0, 0, 5000));
    lights.hit(new THREE.Vector3(), 60, new THREE.Color(0, 0, 1));
    lights.update(0.05);
    const [light] = lightsOf(lights).filter((l) => l.intensity > 0);
    expect(light.position.z).toBeGreaterThan(100);
    expect(light.color.r).toBeGreaterThan(0.2);
    expect(light.color.b).toBeGreaterThan(light.color.r);
  });

  it('glows out slower for a blast as large as the battleship\'s end', () => {
    const share = (radius: number) => {
      const lights = new BlastLights(() => false, new THREE.Vector3(0, 0, 5000));
      lights.flash(new THREE.Vector3(), radius, new THREE.Vector3(), new THREE.Color(1, 1, 1));
      lights.update(0.05);
      const full = lightsOf(lights)[0].intensity;
      lights.update(0.5);
      return lightsOf(lights)[0].intensity / full;
    };
    expect(share(4000)).toBeCloseTo(share(400), 6);
    expect(share(12000)).toBeGreaterThan(3 * share(4000));
  });

  it('lights pale pieces less than rock, and goes dark when a round is left', () => {
    const lights = new BlastLights(() => false, new THREE.Vector3());
    const lit = (among: BlastLights['among']) => {
      lights.clear();
      lights.among = among;
      lights.flash(new THREE.Vector3(), 400, new THREE.Vector3(), new THREE.Color(1, 1, 1));
      lights.update(0.05);
      return Math.max(...lightsOf(lights).map((l) => l.intensity));
    };
    expect(lit('ice')).toBeCloseTo(0.3 * lit('rock'), 3);
    expect(lit('hull')).toBeLessThan(lit('ice'));
    lights.clear();
    expect(lightsOf(lights).every((l) => l.intensity === 0)).toBe(true);
  });

  it('stands an explosion\'s light off the wall it went off on, never past the eye', () => {
    const stand = (radius: number, eye: number) => {
      const lights = new BlastLights(() => false, new THREE.Vector3(0, 0, eye));
      lights.blast(new THREE.Vector3(), radius, new THREE.Vector3(), new THREE.Color(1, 1, 1));
      lights.update(0.05);
      return Math.max(...lightsOf(lights).map((l) => l.position.z));
    };
    expect(stand(680, 9000)).toBeCloseTo(680, 6);
    expect(stand(12000, 90000)).toBeCloseTo(1000, 6);
    expect(stand(680, 500)).toBeCloseTo(150, 6);
  });

  it('stays dark where motion is to be reduced', () => {
    const lights = new BlastLights(() => true, new THREE.Vector3());
    lights.flash(new THREE.Vector3(), 1000, still, FIRE);
    lights.update(0.05);
    expect(lightsOf(lights).every((l) => l.intensity === 0)).toBe(true);
  });

  it('comes out of a breath of dark at a nova alone', () => {
    expect(novaLight(0)).toBeLessThan(0.1);
    expect(novaLight(DARK_BEFORE)).toBe(1);
    expect(novaLight(Infinity)).toBe(1);
    expect(novaLight(-1)).toBe(1);
  });
});
