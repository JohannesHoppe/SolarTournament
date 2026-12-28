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

  it('lays hair combed over a bald head softly over the scalp, never cut out', () => {
    const strand = new THREE.MeshStandardMaterial({ alphaTest: 0.5 });
    strand.name = 'rask_strand';
    wornLook(strand);
    expect([strand.transparent, strand.alphaTest, strand.depthWrite]).toEqual([true, 0, false]);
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
    expect(shader.fragmentShader).toContain('float open');
    expect(shader.fragmentShader).toContain('vec2 slope');
    expect(shader.vertexShader).toContain('vShade = _shade');
    expect(shader.fragmentShader).toContain(GLINT.toFixed(4));
    const glow = new THREE.MeshBasicMaterial();
    expect(wornLook(glow).customProgramCacheKey()).not.toBe('person');
  });
});
