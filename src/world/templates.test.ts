import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rackSet } from './boneyard';
import { HULL_BOXES, hullSet } from './shapes';
import { DOMES } from './ceres';
import { DEPOT_PARTS, DEPOT_TYPE, OCCATOR_TYPE, RACK_BOXES } from './yard';
import type { TemplateSet } from './asteroids';
import { stubCanvas } from '../test/canvas';
import { longTest } from '../test/timeout';

/**
 * The box pieces as the game builds them (world/boneyard's rackSet, world/shapes' hullSet): the
 * collider each carries is the shape every browser collides with, so it has to be the box the
 * field's layout gives the piece; the unit tests' fields stand plain boxes of RACK_BOXES in for
 * the yards' pieces (src/test/field.ts), which holds only while the game's own carry the same.
 */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

/** A template's collider boxes (world space of the template) and the box round what it draws. */
function measure(template: THREE.Object3D) {
  template.updateMatrixWorld(true);
  const colliders: THREE.Box3[] = [];
  const drawn = new THREE.Box3();
  let meshes = 0;
  template.traverse((o) => {
    if (!(o instanceof THREE.Mesh)) return;
    if (o.userData.collider) {
      colliders.push(new THREE.Box3().setFromObject(o));
      // never drawn: the box is only the shape it collides as
      expect(o.visible).toBe(false);
    } else if (o.visible) {
      meshes++;
      drawn.expandByObject(o);
      const position = o.geometry.getAttribute('position');
      for (let i = 0; i < position.array.length; i++) if (!Number.isFinite(position.array[i])) throw new Error(`a vertex of ${o.name || 'a mesh'} is not finite`);
    }
  });
  return { colliders, drawn, meshes };
}

const half = (box: THREE.Box3) => box.getSize(new THREE.Vector3()).multiplyScalar(0.5);

let racks: TemplateSet;
let rackTemplates: THREE.Object3D[];

describe('the yards\' pieces (kind rack)', () => {
  // every piece built: a few seconds, many times that under coverage beside the other files on a busy machine
  beforeAll(() => {
    racks = rackSet();
    rackTemplates = racks.builds!.map((build, type) => (build ? build() : racks.near[type]));
  }, longTest(180_000));

  it('a template for every box of RACK_BOXES, each built when first placed', () => {
    expect(racks.near).toHaveLength(RACK_BOXES.length);
    expect(racks.builds).toHaveLength(RACK_BOXES.length);
    expect(racks.box).toBe(true);
    expect(racks.builds!.every((build) => build !== null)).toBe(true);
    // each stands in by its collider alone until it is built
    racks.builds!.forEach((build, type) => {
      if (build) expect(measure(racks.near[type]).meshes).toBe(0);
    });
  });

  it('the Boneyard\'s each draw something where a ship meets them', () => {
    const bare = DEPOT_PARTS.filter((_part, k) => !measure(rackTemplates[DEPOT_TYPE + k]).meshes);
    expect(bare).toEqual([]);
  });

  it('each collides as exactly the box of RACK_BOXES, centered on the piece, whatever it draws', () => {
    rackTemplates.forEach((template, type) => {
      const { colliders } = measure(template);
      expect(colliders, `type ${type}`).toHaveLength(1);
      const size = half(colliders[0]);
      const expected = RACK_BOXES[type];
      for (const axis of ['x', 'y', 'z'] as const) expect(size[axis], `type ${type} ${axis}`).toBeCloseTo(expected[axis], 2);
      const center = colliders[0].getCenter(new THREE.Vector3());
      expect(center.length(), `type ${type}`).toBeLessThan(0.01);
    });
  });

  it('almost every piece draws something, and nothing it draws lies far from its box (no piece strays across the place)', () => {
    let empty = 0;
    rackTemplates.forEach((template, type) => {
      const { drawn, meshes } = measure(template);
      // Occator's domes, gatehouse and reactor are drawn by the ground they stand on (see occator.test.ts)
      const dome = type - OCCATOR_TYPE - 1;
      if (dome >= 0 && dome < DOMES.length + 2) {
        expect(meshes, `type ${type}`).toBe(0);
        return;
      }
      if (meshes === 0) {
        empty++;
        return;
      }
      // the land of a ground piece runs on round it, a dome rises over the box inside it: never more than a few times the box's reach
      const reach = RACK_BOXES[type].length();
      const far = Math.max(drawn.min.length(), drawn.max.length());
      expect(far, `type ${type}`).toBeLessThan(reach * 8 + 200000);
    });
    // the pieces that only collide (a neck of the bottle tower, the cruiser's roof and walls under its drawn halves)
    expect(empty).toBeLessThan(10);
  });

  it('a piece built anew is built alike: the same meshes in the same places', () => {
    const lazy = racks.builds!.flatMap((build, type) => (build ? [type] : []));
    for (const type of lazy.filter((_, i) => i % 9 === 0)) {
      const again = racks.builds![type]!();
      const a = measure(rackTemplates[type]);
      const b = measure(again);
      expect(b.meshes, `type ${type}`).toBe(a.meshes);
      expect(b.drawn.min.toArray(), `type ${type}`).toEqual(a.drawn.min.toArray());
      expect(b.drawn.max.toArray(), `type ${type}`).toEqual(a.drawn.max.toArray());
    }
  });
});

describe('the world ship\'s hull sections (kind hull)', () => {
  it('each collides as its box of HULL_BOXES and is built within it, to its beacons and lamps (half a meter)', () => {
    const set = hullSet();
    expect(set.near).toHaveLength(HULL_BOXES.length);
    expect(set.box).toBe(true);
    set.near.forEach((template, type) => {
      const { colliders, drawn, meshes } = measure(template);
      expect(colliders, `type ${type}`).toHaveLength(1);
      expect(meshes).toBeGreaterThan(0);
      const size = half(colliders[0]);
      const expected = HULL_BOXES[type];
      for (const axis of ['x', 'y', 'z'] as const) expect(size[axis], `type ${type} ${axis}`).toBeCloseTo(expected[axis], 2);
      const box = colliders[0].clone().expandByScalar(10);
      expect(box.containsBox(drawn), `type ${type}`).toBe(true);
    });
    // from afar a lighter level of every section, the keel's girder too
    expect(set.far.length).toBe(HULL_BOXES.length);
  });
});
