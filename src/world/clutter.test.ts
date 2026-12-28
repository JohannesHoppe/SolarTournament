import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { bottles, Clutter, drinkIn } from './clutter';

describe('the clutter of a room', () => {
  it('lays a surface on every thing at its own scale, however small the next thing made of it is', () => {
    const steel = new THREE.MeshStandardMaterial();
    const clutter = new Clutter();
    clutter.add(steel, [new THREE.BoxGeometry(40, 40, 40)], 40);
    clutter.add(steel, [new THREE.BoxGeometry(2, 2, 2)], 2);
    const root = new THREE.Group();
    clutter.build(root);
    expect(root.children).toHaveLength(1);
    const { uv } = (root.children[0] as THREE.Mesh).geometry.attributes;
    // each box is as wide as its tile, so its picture runs from -1/2 to 1/2 on both
    for (const from of [0, 36]) {
      const us = Array.from({ length: 36 }, (_, k) => uv.getX(from + k));
      expect(Math.max(...us)).toBeCloseTo(0.5);
      expect(Math.min(...us)).toBeCloseTo(-0.5);
    }
  });
});

describe('the bottles', () => {
  it('hold what is left in them inside their glass, flat on top at its level', () => {
    for (const level of [0.24, 0.42, 0.6, 0.93]) {
      const drink = drinkIn(level);
      drink.computeBoundingBox();
      const { max } = drink.boundingBox!;
      expect(max.y).toBeCloseTo(level * 6.6 + 0.08, 5);
      expect(max.x).toBeLessThan(1.36);
    }
  });

  it('wear a label each, and stand empty once back in their crates', () => {
    const meshes = (empties: boolean) => {
      const clutter = new Clutter();
      bottles(clutter, [[0, 0, 0, false, 0]], empties);
      const root = new THREE.Group();
      clutter.build(root);
      return root.children.length;
    };
    // glass, label and what is left in it; glass and label
    expect([meshes(false), meshes(true)]).toEqual([3, 2]);
  });
});
