import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { circuitLight, frosted, weldFrost } from './worldship';
import { ARENAS } from './arenas';
import { testField } from '../test/field';

/** What three.js hands a material's onBeforeCompile, as far as frosted reads it. */
const shaderOf = (material: THREE.Material) => {
  const shader = {
    uniforms: {} as Record<string, { value: unknown }>,
    vertexShader: '#include <common>\n#include <project_vertex>',
    fragmentShader: '#include <common>\n#include <map_fragment>\n#include <roughnessmap_fragment>\n#include <metalnessmap_fragment>\n#include <emissivemap_fragment>',
  };
  material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, null as unknown as THREE.WebGLRenderer);
  return shader;
};

describe("the world ship's frost", () => {
  it("lies where the hull was laid out: a welded body's pieces take materials of their own whose patches follow the body home", () => {
    const plating = frosted(new THREE.MeshStandardMaterial(), 'plating');
    const plain = new THREE.MeshBasicMaterial();
    const piece = (material: THREE.Material) => new THREE.Group().add(new THREE.Mesh(new THREE.BoxGeometry(), material));
    const [a, b, other] = [piece(plating), piece(plating), piece(plating)];
    const bare = piece(plain);
    const home = weldFrost(a, 0);
    expect(weldFrost(b, 0)).toBe(home);
    expect(weldFrost(other, 1)).not.toBe(home);
    weldFrost(bare, 0);
    const material = (group: THREE.Group) => (group.children[0] as THREE.Mesh).material as THREE.MeshStandardMaterial;
    // one copy per body, the plating still the plating; what is not frosted stays as it is
    expect(material(a)).not.toBe(plating);
    expect(material(b)).toBe(material(a));
    expect(material(other)).not.toBe(material(a));
    expect(material(a).defines?.PLATING).toBe('');
    expect(material(bare)).toBe(plain);
    // the patches are placed by the world position taken back home with the body
    const shader = shaderOf(material(a));
    expect(shader.uniforms.frostHome.value).toBe(home);
    expect(shader.vertexShader).toContain('frostHome * modelMatrix');
    expect(shaderOf(material(other)).uniforms.frostHome.value).not.toBe(home);
  });

  it("reads the plating and the livery's paint where each tile is laid, in every map alike, and anything else as it is mapped", () => {
    for (const surface of ['plating', 'paint'] as const) {
      const { fragmentShader } = shaderOf(frosted(new THREE.MeshStandardMaterial(), surface));
      for (const map of ['map', 'roughnessMap', 'metalnessMap']) {
        expect(fragmentShader).toContain(`textureGrad( ${map}, laid, laidX, laidY )`);
        expect(fragmentShader).not.toMatch(new RegExp(`texture2D\\( ${map}, `));
      }
    }
    expect(shaderOf(frosted(new THREE.MeshStandardMaterial())).fragmentShader).toContain('#include <map_fragment>');
  });

  it("rides on a half of the derelict a comet shoves", () => {
    const field = testField();
    field.generate(ARENAS.find((arena) => arena.id === 'derelict')!.layout);
    const pieces = [...field.asteroids.values()].filter((piece) => piece.weld === 0);
    expect(pieces.length).toBeGreaterThan(1);
    const laidOut = pieces.map((piece) => piece.object.position.clone());
    // the matrix the field keeps for the half (asked for before the shove: asking lays it out at home)
    const home = weldFrost(new THREE.Group(), 0);
    field.shove(pieces[0].id, 10, new THREE.Vector3(400, -100, 250), new THREE.Vector3(0, 1, 0), 0, 7);
    field.setClock(70);
    // the half has drifted far, and the frost's way home takes every piece of it back to where it was laid out
    expect(pieces[0].object.position.distanceTo(laidOut[0])).toBeGreaterThan(1000);
    pieces.forEach((piece, i) => expect(piece.object.position.clone().applyMatrix4(home).distanceTo(laidOut[i])).toBeLessThan(1e-3));
  });
});

describe("the world ship's failing windows", () => {
  it('dip in their bursts, and burn steady where motion is to be reduced', () => {
    const lights = Array.from({ length: 6000 }, (_, i) => circuitLight(i / 20, false));
    expect(Math.min(...lights)).toBeLessThan(Math.max(...lights));
    expect(new Set(Array.from({ length: 6000 }, (_, i) => circuitLight(i / 20, true))).size).toBe(1);
    expect(circuitLight(0, true)).toBe(Math.max(...lights));
  });
});
