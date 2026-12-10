import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Arena, ARENA_LIMIT, outsideArena } from './arena';

describe('the arena\'s edge', () => {
  it('in free space a ship is outside only beyond the sphere of ARENA_LIMIT', () => {
    expect(outsideArena(new THREE.Vector3(ARENA_LIMIT - 1, 0, 0), null)).toBe(false);
    expect(outsideArena(new THREE.Vector3(0, 0, ARENA_LIMIT + 1), undefined)).toBe(true);
    const diagonal = new THREE.Vector3(1, 1, 1).setLength(ARENA_LIMIT + 1);
    expect(outsideArena(diagonal, null)).toBe(true);
  });

  it('over a world, its own edge: a cylinder round the middle and a ceiling, however deep below', () => {
    const bounds = { radius: 1000, ceiling: 200 };
    expect(outsideArena(new THREE.Vector3(999, 199, 0), bounds)).toBe(false);
    // far beneath, as on the floor of a rift, is still inside: the ground is the floor
    expect(outsideArena(new THREE.Vector3(0, -50000, 0), bounds)).toBe(false);
    expect(outsideArena(new THREE.Vector3(0, 201, 0), bounds)).toBe(true);
    expect(outsideArena(new THREE.Vector3(800, 0, 800), bounds)).toBe(true);
    // a ship within the sphere but beyond the world's own edge is outside, and the other way round
    expect(outsideArena(new THREE.Vector3(2000, 0, 0), bounds)).toBe(true);
    expect(outsideArena(new THREE.Vector3(0, -ARENA_LIMIT * 2, 0), bounds)).toBe(false);
  });

  it('the grid turns orange only while the own ship is outside, and takes the edge of the world in play', () => {
    const arena = new Arena();
    const sphere = arena.mesh.geometry;
    const outside = () => (arena.mesh.material as THREE.ShaderMaterial).uniforms.outside.value;
    arena.update(new THREE.Vector3(ARENA_LIMIT + 10, 0, 0));
    expect(outside()).toBe(1);
    arena.update(null);
    expect(outside()).toBe(0);

    const bounds = { radius: 1000, ceiling: 200 };
    arena.shape(bounds);
    expect(arena.mesh.geometry).not.toBe(sphere);
    // the wall and lid reach the ceiling and the radius, never beyond
    arena.mesh.geometry.computeBoundingBox();
    const box = arena.mesh.geometry.boundingBox!;
    expect(box.max.y).toBeCloseTo(200, 6);
    expect(box.max.x).toBeCloseTo(1000, 3);
    // the same bounds again change nothing
    const wall = arena.mesh.geometry;
    arena.shape(bounds);
    expect(arena.mesh.geometry).toBe(wall);
    arena.update(new THREE.Vector3(0, 300, 0));
    expect(outside()).toBe(1);
    arena.update(new THREE.Vector3(0, 100, 0));
    expect(outside()).toBe(0);
    // back to free space: the sphere again
    arena.shape(null);
    expect(arena.mesh.geometry).toBe(sphere);
  });
});
