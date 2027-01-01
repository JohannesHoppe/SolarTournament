import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GLINT, isWorn, KNEE, LIGHT, muted, personLook, ROOM, shouldered, wornLook } from './personlook';

const chroma = (c: readonly number[]) => Math.max(...c) - Math.min(...c);

describe('a person’s colors in the game’s light', () => {
  it('fades a dye far more than skin, and leaves nothing as white as a sheet', () => {
    // Pim's pink hair and a fair skin, in linear light
    const pink = [1, 0.06, 0.42] as const;
    const skin = [0.5, 0.29, 0.2] as const;
    expect(chroma(muted(pink)) / chroma(pink)).toBeLessThan(0.35);
    expect(chroma(muted(skin)) / chroma(skin)).toBeGreaterThan(0.7);
    // the hue's order stays: pink is still pink, skin still skin
    const [r, g, b] = muted(pink);
    expect(r).toBeGreaterThan(b);
    expect(b).toBeGreaterThan(g);
    expect(Math.max(...muted([1, 1, 1]))).toBeCloseTo(LIGHT, 6);
    expect(muted([0, 0, 0])).toEqual([0, 0, 0]);
  });

  it('holds the lamps’ light on a head close to a bulb, dim light untouched, brighter never darker', () => {
    expect(shouldered(KNEE / 2)).toBe(KNEE / 2);
    let last = 0;
    for (let x = 0; x < 20; x += 0.05) {
      expect(shouldered(x)).toBeGreaterThanOrEqual(last);
      last = shouldered(x);
    }
    expect(last).toBeLessThan(KNEE + ROOM);
  });

  it('is in every part’s shader but metal’s, and finds both its places in three.js’s', () => {
    const cloth = new THREE.MeshStandardMaterial();
    const iron = new THREE.MeshStandardMaterial({ metalness: 0.85 });
    const figure = new THREE.Group();
    figure.add(new THREE.Mesh(new THREE.BufferGeometry(), [cloth, iron]));
    personLook(figure);
    expect(isWorn(iron)).toBe(false);
    expect(iron.customProgramCacheKey()).not.toBe('person');
    expect(cloth.customProgramCacheKey()).toBe('person');
    const shader = { fragmentShader: THREE.ShaderLib.standard.fragmentShader, vertexShader: THREE.ShaderLib.standard.vertexShader, uniforms: {} };
    cloth.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).toContain('float chroma');
    expect(shader.fragmentShader).toContain('RE_Direct_Person');
    expect(shader.fragmentShader).toContain('vec2 slope');
    // GLSL reads from the top: declared before the first use, and the picture's own uniform before both
    const order = ['#include <map_pars_fragment>', 'varying float vShade', 'varying vec4 vOpen', 'void RE_Direct_Person', 'void main()'].map((text) => shader.fragmentShader.indexOf(text));
    expect(order.every((at) => at > 0)).toBe(true);
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect(shader.vertexShader).toContain('vShade = _shade');
    expect(shader.fragmentShader).toContain(GLINT.toFixed(4));
    const glow = new THREE.MeshBasicMaterial();
    expect(wornLook(glow).customProgramCacheKey()).not.toBe('person');
  });

  it('lays thin, half see-through ends over loose hair, and over nothing else', () => {
    const hair = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'ada_opacity', alphaTest: 0.5 }));
    hair.name = 'hair';
    const figure = personLook(new THREE.Group().add(hair, new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'ada_body' }))));
    expect(figure.children).toHaveLength(3);
    const soft = figure.getObjectByName('hair_ends') as THREE.Mesh<THREE.BufferGeometry, THREE.MeshStandardMaterial>;
    expect(soft.geometry).toBe(hair.geometry);
    expect(soft.userData.shadowless).toBe(true);
    expect([soft.material.transparent, soft.material.depthWrite, hair.material.transparent, hair.material.alphaTest]).toEqual([true, false, false, 0.5]);
    expect(soft.material.customProgramCacheKey()).toBe('person-hair');
  });

  it('lights loose hair by how it lies, and lets it cast no hard shadow', () => {
    const hair = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'ada_opacity', side: THREE.DoubleSide }));
    const cloth = new THREE.Mesh(new THREE.BufferGeometry(), new THREE.MeshStandardMaterial({ name: 'ada_body' }));
    personLook(new THREE.Group().add(hair, cloth));
    expect([hair.userData.shadowless, cloth.userData.shadowless]).toEqual([true, undefined]);
    const shader = { uniforms: {}, vertexShader: THREE.ShaderLib.standard.vertexShader, fragmentShader: THREE.ShaderLib.standard.fragmentShader };
    hair.material.onBeforeCompile(shader as never, null as never);
    expect(shader.fragmentShader).toContain('float faceDirection = 1.0;');
    expect(hair.material.customProgramCacheKey()).not.toBe(cloth.material.customProgramCacheKey());
  });
});
