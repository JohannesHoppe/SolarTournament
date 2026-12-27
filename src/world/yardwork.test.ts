import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GROUND, RACK_DEPTH, RACK_HEIGHT, ROW_SPACING } from './yard';
import { JOBS, yardwork } from './yardwork';

describe('the Boneyard at work', () => {
  it('has every arc at something to weld: before a rack’s front, or in the depot, over the floor', () => {
    for (const { at } of JOBS) {
      expect(at.y).toBeGreaterThan(GROUND);
      if (Math.abs(at.x) > 21600) continue;
      expect(Math.abs(at.z)).toBeGreaterThan(ROW_SPACING - RACK_DEPTH / 2 - 60);
      expect(Math.abs(at.z)).toBeLessThan(ROW_SPACING - RACK_DEPTH / 2);
      expect(at.y).toBeLessThan(GROUND + RACK_HEIGHT);
    }
  });

  it('is three draw calls, moved by the time alone, no value of theirs lost', () => {
    const { group, timed } = yardwork();
    expect(group.children.length).toBe(3);
    for (const material of timed) expect(material.uniforms.time.value).toBe(0);
    for (const part of group.children as THREE.Mesh[]) for (const { array } of Object.values(part.geometry.attributes) as THREE.BufferAttribute[]) for (const value of array) expect(Number.isFinite(value)).toBe(true);
  });
});
