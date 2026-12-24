import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { GradedOutputPass } from './grade';
import { lensSunOf, setMist } from './lens';

describe('the lens looking into the sun', () => {
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 1, 1000);
  camera.updateMatrixWorld();
  const at = (x: number, y: number, z: number) => lensSunOf(camera, new THREE.Vector3(x, y, z).normalize(), 1, new THREE.Vector3());

  it('finds the sun where the camera draws it', () => {
    const direction = new THREE.Vector3(0.3, 0.2, -1).normalize();
    const drawn = direction.clone().multiplyScalar(500).project(camera);
    const found = at(0.3, 0.2, -1);
    expect(found.x).toBeCloseTo(0.5 + 0.5 * drawn.x, 5);
    expect(found.y).toBeCloseTo(0.5 + 0.5 * drawn.y, 5);
    expect(found.z).toBe(1);
  });

  it('answers no sun behind the camera or out of the picture', () => {
    expect(at(0, 0, 1).z).toBe(0);
    expect(at(1, 0, -0.2).z).toBe(0);
  });

  it('stands in a mist only where there is one, its sun and its picture as the camera has them', () => {
    const { uniforms } = new GradedOutputPass();
    expect(uniforms.mist.value).toBe(0);
    setMist(uniforms, camera, new THREE.Vector3(0, 0, -1), 0.5);
    expect(uniforms.mist.value).toBe(0.5);
    expect(uniforms.mistSun.value.z).toBeCloseTo(-1, 6);
    // the picture's upper edge lies half its field of view off its middle
    expect(uniforms.mistFrame.value.y).toBeCloseTo(0.7002, 3);
    expect(uniforms.mistFrame.value.x / uniforms.mistFrame.value.y).toBeCloseTo(16 / 9, 5);
  });

  it('lays no film over the picture by itself, and is off until it is shown a sun', () => {
    const { uniforms, material } = new GradedOutputPass();
    expect(uniforms.film.value).toBe(0);
    expect(uniforms.lensSun.value.z).toBe(0);
    expect(material.fragmentShader).toContain('lensGhost( here');
    // the pass is compiled as GLSL ES 1.00, which has no integer remainder
    expect(material.fragmentShader).not.toMatch(/ % /);
  });
});
