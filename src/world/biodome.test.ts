import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { Randomizer } from '../random';
import { biodome, frozenGarden } from './biodome';

/** A dome of 100 units' radius at a place of its own, from `seed`. */
function dome(seed: number) {
  const [glass, parts, garden]: THREE.BufferGeometry[][] = [[], [], []];
  biodome(new Randomizer(seed), 500, 200, 0, 100, 0.6, glass, parts, garden);
  const box = (geometry: THREE.BufferGeometry) => new THREE.Box3().setFromBufferAttribute(geometry.getAttribute('position') as THREE.BufferAttribute);
  return { glass: glass[0], garden: garden[0], cupola: box(glass[0]), collar: box(parts[0]), grown: box(garden[0]) };
}

describe('a shattered biodome', () => {
  it('stands on its deck between the frames, under its height, its garden within its collar', () => {
    for (let seed = 1; seed < 9; seed++) {
      const { cupola, collar, grown } = dome(seed);
      expect(collar.min.y).toBeLessThan(200);
      expect(collar.max.x - 500).toBeLessThan(107);
      for (const box of [cupola, grown]) {
        expect(box.max.y).toBeLessThan(200 + 62);
        expect(box.min.y).toBeGreaterThan(200 - 3);
        expect(Math.max(box.max.x - 500, 500 - box.min.x, box.max.z, -box.min.z)).toBeLessThan(collar.max.x - 500);
      }
    }
  });
  it('is the same from the same seed, and broken otherwise from another', () => {
    const places = (seed: number) => Array.from(dome(seed).glass.getAttribute('position').array);
    expect(places(3)).toEqual(places(3));
    expect(places(3)).not.toEqual(places(4));
  });
  it('lays its earth and rime in its own colors, its crumbs patched in where three.js reads them', () => {
    const { garden } = dome(5);
    expect(garden.getAttribute('color').count).toBe(garden.getAttribute('position').count);
    expect(garden.getAttribute('normal').count).toBe(garden.getAttribute('position').count);
    const material = frozenGarden();
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.physical.vertexShader, fragmentShader: THREE.ShaderLib.physical.fragmentShader };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
    expect(shader.vertexShader).toContain('vGarden = position');
    expect(shader.fragmentShader).toContain('float crumb =');
    expect(material.customProgramCacheKey()).toBe('frozen-garden');
  });
});
