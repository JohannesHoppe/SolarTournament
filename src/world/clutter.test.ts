import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Clutter } from './clutter';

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
