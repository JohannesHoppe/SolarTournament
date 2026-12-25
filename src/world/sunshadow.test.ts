import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { DEPTH_OVER_REACH, NEAR_SHARE, SunShadow } from './sunshadow';

/** The width of the far tile (units). */
const REACH = 140000;

/** A sun over the field with its shadow, laid out as world/space lays it. */
function sun(farEvery = 1) {
  const light = new THREE.DirectionalLight();
  const shadow = new SunShadow();
  shadow.mapSize.set(2048, 2048);
  shadow.farEvery = farEvery;
  const half = REACH / 2;
  Object.assign(shadow.camera, { left: -half, right: half, top: half, bottom: -half, near: REACH / 140, far: REACH * 2 });
  shadow.camera.updateProjectionMatrix();
  light.position.set(3, 2, -1).normalize().multiplyScalar(REACH);
  light.updateMatrixWorld();
  light.target.updateMatrixWorld();
  const map = new THREE.WebGLRenderTarget(4096, 2048);
  shadow.map = map;
  // three.js's own order: how many tiles, then where they lie
  const step = () => {
    const tiles = shadow.getViewportCount();
    shadow.updateMatrices(light);
    return tiles;
  };
  step();
  return { light, shadow, map, step };
}

describe("the sun's shadow map in two tiles", () => {
  it('lays both tiles side by side, the near one round the eye', () => {
    const { shadow, step } = sun();
    shadow.focus.set(20000, -3000, 9000);
    step();
    const far = shadow.focus.clone().applyMatrix4(shadow.matrix);
    expect(far.x).toBeGreaterThan(0.5);
    expect(far.x).toBeLessThan(1);
    const close = shadow.focus.clone().applyMatrix4(shadow.matrixNear);
    // the middle of the left half, within a pixel
    expect(Math.abs(close.x - 0.25)).toBeLessThan(1 / 4096);
    expect(Math.abs(close.y - 0.5)).toBeLessThan(1 / 2048);
  });

  it('finds the same point in the near tile from the far one, at the same depth', () => {
    const { shadow, step } = sun();
    shadow.focus.set(-8000, 12000, 31000);
    step();
    for (const by of [new THREE.Vector3(), new THREE.Vector3(3000, -2000, 1000), new THREE.Vector3(-4000, 500, 4000)]) {
      const point = shadow.focus.clone().add(by);
      const far = point.clone().applyMatrix4(shadow.matrix);
      const close = point.clone().applyMatrix4(shadow.matrixNear);
      const [x, y] = SunShadow.inNear(far.x * 2 - 1, far.y);
      expect(x).toBeCloseTo(close.x * 2, 5);
      expect(y).toBeCloseTo(close.y, 5);
      expect(far.z).toBeCloseTo(close.z, 9);
    }
  });

  it('keeps the edges of near shadows where they are as the eye moves by less than a pixel', () => {
    const { shadow, step } = sun();
    const texel = (REACH * NEAR_SHARE) / 2048;
    step();
    const before = shadow.matrixNear.clone();
    shadow.focus.addScalar(texel * 0.1);
    step();
    expect(shadow.matrixNear.equals(before)).toBe(true);
    shadow.focus.addScalar(texel * 3);
    step();
    expect(shadow.matrixNear.equals(before)).toBe(false);
  });

  it('draws the far tile every other frame, the near one in all, and leaves the far one uncleared', () => {
    const { light, shadow, map, step } = sun(2);
    const seen: [number, boolean][] = [];
    const matrices: THREE.Matrix4[] = [];
    for (let i = 0; i < 4; i++) {
      light.position.x += 5000;
      light.updateMatrixWorld();
      seen.push([step(), map.scissorTest]);
      matrices.push(shadow.matrix.clone());
    }
    expect(seen.map(([n]) => n)).toEqual([1, 2, 1, 2]);
    // where the far tile stays as it is, so does the way into it
    expect(matrices[2].equals(matrices[1])).toBe(true);
    expect(matrices[3].equals(matrices[2])).toBe(false);
    for (const [n, held] of seen) expect(held).toBe(n === 1);
    expect(map.scissor.z).toBe(2048);
  });

  it('draws the far tile at once where the map or its width is new', () => {
    const { shadow, step } = sun(2);
    shadow.map = new THREE.WebGLRenderTarget(4096, 2048);
    expect(step()).toBe(2);
    Object.assign(shadow.camera, { left: -800, right: 800, top: 800, bottom: -800 });
    shadow.camera.updateProjectionMatrix();
    expect(step()).toBe(2);
    expect(step()).toBe(1);
  });

  it("reckons with the depth range the sky's shadow camera has", () => {
    const { camera } = sun().shadow;
    expect((camera.far - camera.near) / REACH).toBeCloseTo(DEPTH_OVER_REACH, 9);
  });

  it('is read by every lit material, its place shared and never copied', () => {
    for (const name of ['lights_fragment_begin', 'shadowmask_pars_fragment'] as const) expect(THREE.ShaderChunk[name]).toContain('getDirectionalShadow( directionalShadowMap[ i ]');
    const at = (THREE.UniformsLib.lights as Record<string, THREE.IUniform>).sunShadowNear.value;
    for (const uniforms of [THREE.ShaderLib.standard.uniforms, THREE.ShaderLib.physical.uniforms, THREE.UniformsUtils.clone(THREE.UniformsLib.lights)]) expect((uniforms as Record<string, THREE.IUniform>).sunShadowNear.value).toBe(at);
  });
});
