import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { office, EYE } from './office';
import { galley, GALLEY_EYE } from './galley';
import { hall, HALL_EYE } from './hall';
import { gullet, GULLET_EYE } from './gullet';
import { planOf, type SceneName } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { cos, sin } from '../detmath';

/**
 * The sets of the scenes in person, as built (world/office, galley, hall, gullet): everyone the
 * plan puts in a room (see campaign/scenes) stands on the set's floor, and the clone's eye is at
 * its height above the floor it stands on, nothing of the set inside the clone.
 */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

/** A person's height (units, 1.8 m) and the room round the clone's middle that nothing of a set may take (units, 25 cm). */
const HEIGHT = 36;
const GIRTH = 5;

const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);

/** The set's drawn meshes as the raycaster meets them, the colliders and glows left out. */
function solidOf(set: THREE.Object3D): THREE.Object3D[] {
  set.updateMatrixWorld(true);
  const meshes: THREE.Object3D[] = [];
  set.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.collider || !o.visible) return;
    const material = o.material as THREE.Material;
    // light (a lamp's glow, a sign's neon, smoke) is nothing to stand in
    if (material.transparent || material.blending === THREE.AdditiveBlending) return;
    meshes.push(o);
  });
  return meshes;
}

/** How far below `from` the drawn surfaces lie (units), nearest first. */
function surfacesBelow(meshes: THREE.Object3D[], from: THREE.Vector3): number[] {
  ray.set(from, down);
  ray.far = 400;
  return ray.intersectObjects(meshes, false).map((hit) => hit.distance);
}

/** The nearest drawn surface across from a point at its height, in 16 directions (units). */
function clearance(meshes: THREE.Object3D[], at: THREE.Vector3): number {
  let nearest = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ray.set(at, new THREE.Vector3(cos(a), 0, sin(a)));
    ray.far = 100;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) nearest = Math.min(nearest, hit.distance);
  }
  return nearest;
}

const SETS: Record<string, { build: () => THREE.Object3D; scenes: SceneName[]; eye: number }> = {
  office: { build: office, scenes: ['office'], eye: EYE },
  galley: { build: galley, scenes: ['galley', 'visit', 'sponsor', 'file'], eye: GALLEY_EYE },
  hall: { build: hall, scenes: ['ballroom'], eye: HALL_EYE },
  gullet: { build: gullet, scenes: ['gullet'], eye: GULLET_EYE },
};

describe('the sets of the scenes in person', () => {
  for (const [name, { build, scenes, eye: eyeHeight }] of Object.entries(SETS)) {
    it(`${name}: everyone stands on its floor, the clone free and its eye at its height above it`, () => {
      const meshes = solidOf(build());
      expect(meshes.length).toBeGreaterThan(3);
      for (const scene of scenes) {
        const { people, eye } = planOf(scene);
        // the eye: its floor right under it, at the eye's height (the Ballroom's carpet a few centimeters proud of it)
        expect(Math.abs(surfacesBelow(meshes, eye)[0] - eyeHeight), `${scene}: eye`).toBeLessThan(1);
        const body = eye.clone().setY(eye.y - eyeHeight / 2);
        expect(clearance(meshes, body), `${scene}: clone`).toBeGreaterThan(GIRTH);
        for (const { who, at } of people) {
          // a floor under the feet, at the feet's height: nobody hovers or sinks in
          const below = surfacesBelow(meshes, at.clone().setY(at.y + HEIGHT));
          expect(below.some((distance) => Math.abs(distance - HEIGHT) < 1), `${scene}: ${who}`).toBe(true);
        }
      }
    });
  }
});
