import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { PLACES } from './arenas';
import { Space, SUN_DIRECTION } from './space';
import { stubCanvas } from '../test/canvas';

/**
 * The sky's sun and its light (world/space): the sun's shadow map follows the camera in whole
 * texels across the sun's rays (so the shadows' edges hold still while it moves), the sun stands
 * where the arena's sun stands, and a solar flare swells it and makes it burn brighter.
 */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

/** The eye the near tile lies round (see world/sunshadow.test). */
const eye = new THREE.PerspectiveCamera();
const SUN = { size: 30000, intensity: 3.2, color: 0xfff0dd };
const lightOf = (space: Space) => space.lights.children.find((child): child is THREE.DirectionalLight => child instanceof THREE.DirectionalLight)!;

describe("the sky's sun", () => {
  it('its shadow map follows the camera across the rays in whole texels, the light always up the sun\'s direction from its target', () => {
    const space = new Space();
    space.setLook(1024, 1);
    space.setSun(SUN);
    const light = lightOf(space);
    const texel = 140000 / 1024;
    const across = new THREE.Vector3().crossVectors(THREE.Object3D.DEFAULT_UP, SUN_DIRECTION).normalize();
    // a camera on a texel of the map, so a third of a texel either way stays on it
    const start = across.clone().multiplyScalar(7 * texel).addScaledVector(SUN_DIRECTION, 3000);
    space.shadowAround(start.clone(), eye);
    const target = light.target.position.clone();
    // the light hangs up the sun's direction from the target
    const offset = light.position.clone().sub(target);
    expect(offset.clone().normalize().dot(SUN_DIRECTION)).toBeCloseTo(1, 9);
    expect(offset.length()).toBeCloseTo(140000, 3);
    // a move of less than half a texel across the rays leaves the map where it is
    space.shadowAround(start.clone().addScaledVector(across, texel * 0.3), eye);
    expect(light.target.position.distanceTo(target)).toBeLessThan(1e-6);
    // a move of a whole texel moves it by one
    space.shadowAround(start.clone().addScaledVector(across, texel), eye);
    expect(light.target.position.distanceTo(target)).toBeCloseTo(texel, 3);
    // a move along the rays moves it along them, unrounded
    space.shadowAround(start.clone().addScaledVector(SUN_DIRECTION, 777), eye);
    expect(light.target.position.clone().sub(target).dot(SUN_DIRECTION)).toBeCloseTo(777, 3);
    // no camera: on the field's middle
    space.shadowAround(null, eye);
    expect(light.target.position.length()).toBe(0);
  });

  it("stands where a place's own sun stands, straight overhead too", () => {
    const space = new Space();
    const overhead = new THREE.Vector3(0, 1, 0);
    space.setSun({ ...SUN, direction: overhead });
    expect(space.sunDirection.toArray()).toEqual([0, 1, 0]);
    space.shadowAround(new THREE.Vector3(500, 0, 500), eye);
    const light = lightOf(space);
    expect(light.position.clone().sub(light.target.position).normalize().y).toBeCloseTo(1, 9);
    space.setSun(SUN);
    expect(space.sunDirection.equals(SUN_DIRECTION)).toBe(true);
  });

  it('a bare ground throws the sun\'s light back up in its own color, the higher the sun the more, and none with the sun on the horizon, in open space or in an air', () => {
    const space = new Space();
    const sky = space.daylight.sky;
    const mood = PLACES.find((place) => place.id === 'enceladus')!.mood;
    const below = (height: number, bare = true) => {
      space.setSun({ ...SUN, color: 0xffffff, direction: new THREE.Vector3(1, height, 0).normalize() }, bare);
      space.setMood(mood, bare);
      return sky.groundColor.clone().multiplyScalar(sky.intensity);
    };
    const [horizon, low, high] = [below(0), below(0.15), below(0.5)];
    const plain = new THREE.Color(mood.ground).multiplyScalar(sky.intensity);
    expect(horizon.r).toBeCloseTo(plain.r, 10);
    expect(low.g).toBeGreaterThan(5 * horizon.g);
    expect(high.g).toBeGreaterThan(2.5 * low.g);
    // never more than the ground gets, in the ice's tone
    const flat = space.daylight.sun.intensity * space.sunDirection.y;
    const thrown = new THREE.Color(mood.throwsBack);
    for (const channel of ['r', 'g', 'b'] as const) {
      expect(high[channel] - plain[channel]).toBeLessThan(flat * thrown[channel]);
      expect((high[channel] - plain[channel]) / (high.g - plain.g)).toBeCloseTo(thrown[channel] / thrown.g, 6);
    }
    expect(below(0.5, false).g).toBeCloseTo(new THREE.Color(mood.ground).g * mood.ambient, 10);
  });

  it('a solar flare swells the sun and burns brighter, white-hot, and the haze dims what reaches the camera', () => {
    const space = new Space();
    space.setSun(SUN);
    const light = lightOf(space);
    const calm = light.intensity;
    space.flare(1);
    expect(light.intensity).toBeCloseTo(calm * 2.2, 9);
    space.flare(0);
    expect(light.intensity).toBeCloseTo(calm, 9);
    space.shade(0.25, 1, null, null);
    expect(light.intensity).toBeCloseTo(calm * 0.25, 9);
  });

  it('a shadow map of a new size is made anew; none at all without shadows, and the dust drawn by its share', () => {
    const space = new Space();
    const light = lightOf(space);
    space.setLook(2048, 0.5);
    expect(light.castShadow).toBe(true);
    expect(light.shadow.mapSize.x).toBe(2048);
    expect(space.hasShadowMap).toBe(false);
    const full = space.dust.geometry.getAttribute('position').count;
    expect(space.dust.geometry.drawRange.count).toBe(Math.round(full * 0.5));
    space.setLook(0, 1);
    expect(light.castShadow).toBe(false);
  });
});
