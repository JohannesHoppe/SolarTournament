import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GuideLine } from './guide';
import type { RacingLine } from '../game/racingline';
import type { AsteroidField } from '../world/asteroids';

/** A straight racing line along +x from the origin, open, as long as any test needs. */
const straight = {
  closed: false,
  length: 1e7,
  progress: (from: THREE.Vector3) => from.x,
  clear: (s: number, _field: AsteroidField, target: THREE.Vector3) => target.set(s, 0, 0),
} as unknown as RacingLine;
const field = {} as AsteroidField;
const health = { driveFactor: 1, thrusterFactor: 1 };

/** How far the ribbon's samples lie in a brake zone (0..1), laid at `speed` with the fin alarm's speed `finHold` at each point. */
function hot(speed: number, finHold?: (point: THREE.Vector3) => number) {
  const guide = new GuideLine();
  guide.show(new THREE.Vector3(), new THREE.Vector3(1, 0, 0), speed, health, true, straight, field, 0, false, 0, finHold);
  return Array.from(guide.ribbon.geometry.attributes.hot.array as Float32Array);
}

describe('the racing line', () => {
  it('stays azure on a straight', () => {
    expect(Math.max(...hot(4000))).toBe(0);
  });

  it("glows orange where it runs into air too thick for a finless hull's speed, and not where the speed is held", () => {
    // the air thickens from x = 2 km on: the fin alarm's speed there 1000 units/s, before it unlimited
    const finHold = (point: THREE.Vector3) => (point.x > 2000 ? 1000 : Infinity);
    const fast = hot(2000, finHold);
    expect(Math.max(...fast)).toBe(1);
    // the samples before the thick air stay azure
    expect(fast[0]).toBe(0);
    expect(Math.max(...hot(900, finHold))).toBe(0);
  });
});
