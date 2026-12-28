import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { nodeAssets } from '../test/jobs';
import { hasLevels, LEFT_OUT, levelFrom, shapeAt, thinned } from './detail';
import { alienInterceptor, humanInterceptor, scrapInterceptor, showMagpie, sovereign } from './models';
import { Ship } from './ship';

const engine = nodeAssets().ships.human;
const magpie = scrapInterceptor(engine);
showMagpie(magpie, true);
const HULLS = { human: humanInterceptor(engine), alien: alienInterceptor(engine), sovereign: sovereign(engine), lot: scrapInterceptor(engine), magpie };

const triangles = (geometry: THREE.BufferGeometry) => (geometry.index?.count ?? geometry.attributes.position.count) / 3;
/** The hull's shown meshes that have coarser shapes. */
function shapesOf(root: THREE.Object3D): THREE.BufferGeometry[] {
  const found: THREE.BufferGeometry[] = [];
  root.traverseVisible((o) => {
    if (o instanceof THREE.Mesh && hasLevels(o.geometry)) found.push(o.geometry);
  });
  return found;
}

describe('the hulls from afar', () => {
  for (const [name, root] of Object.entries(HULLS)) {
    it(`${name}: far fewer triangles from far off, within the same outline`, () => {
      const shapes = shapesOf(root);
      const [whole, , far] = [0, 1, 2].map((level) => shapes.reduce((sum, shape) => sum + triangles(shapeAt(shape, level)), 0));
      expect(far).toBeLessThan(1700);
      expect(far).toBeLessThan(whole / 3);
      const [outer, inner] = [0, 2].map((level) => {
        const box = new THREE.Box3();
        for (const shape of shapes) box.union(new THREE.Box3().setFromBufferAttribute(shapeAt(shape, level).attributes.position as THREE.BufferAttribute));
        return box;
      });
      // to either side, and along the ship; up only thin masts and antennas are left out
      expect(outer.max.x - inner.max.x).toBeLessThan(LEFT_OUT[2]);
      expect(inner.min.z - outer.min.z).toBeLessThan(LEFT_OUT[2]);
    });
  }

  it('a level is drawn only where what it leaves out is under two pixels, and never flickers at its edge', () => {
    const sharp = 900;
    for (let distance = 100; distance < 20000; distance += 50) {
      const level = levelFrom(distance, sharp, 0);
      expect((LEFT_OUT[level] * sharp) / distance).toBeLessThan(2);
    }
    const edge = (LEFT_OUT[1] * sharp) / 2;
    expect(levelFrom(edge * 1.01, sharp, 0)).toBe(1);
    expect(levelFrom(edge * 0.95, sharp, 1)).toBe(1);
    expect(levelFrom(edge * 0.95, sharp, 0)).toBe(0);
    expect(levelFrom(edge * 0.85, sharp, 1)).toBe(0);
  });

  it('a ship changes its shape with the distance and back', () => {
    const ship = new Ship('p:a', 'A', 'human', { ...nodeAssets(), ships: { ...nodeAssets().ships, human: HULLS.human } }, false);
    const drawn = () => {
      let sum = 0;
      ship.root.traverseVisible((o) => {
        if (o instanceof THREE.Mesh && o.name === 'humanHull') sum += triangles(o.geometry);
      });
      return sum;
    };
    const near = drawn();
    ship.seenFrom(new THREE.Vector3(0, 0, 20000), 900);
    expect(drawn()).toBeLessThan(near / 3);
    ship.seenFrom(new THREE.Vector3(0, 0, 600), 900);
    expect(drawn()).toBe(near);
    // the ship the camera follows is whole at any distance
    ship.seenFrom(new THREE.Vector3(0, 0, 20000), Infinity);
    expect(drawn()).toBe(near);
  });

  it('a thinned line keeps its ends', () => {
    for (let n = 2; n < 30; n++) for (const every of [1, 2, 6]) {
      const line = Array.from({ length: n }, (_, i) => i);
      const kept = thinned(line, every);
      expect(kept[0]).toBe(0);
      expect(kept.at(-1)).toBe(n - 1);
      expect(new Set(kept).size).toBe(kept.length);
    }
  });
});
