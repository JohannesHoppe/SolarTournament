import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { FlareView } from './flare';
import { FLARE_RADIUS } from '../game/survival';

describe('the solar flare on screen', () => {
  it('hidden until it has strength, as big as the flare, its near surface drawn from outside and inside alike', () => {
    const view = new FlareView();
    const material = view.mesh.material as THREE.ShaderMaterial;
    expect(view.mesh.visible).toBe(false);
    const center = new THREE.Vector3(1000, 0, 0);
    view.show(center, 0, 1, new THREE.Vector3());
    expect(view.mesh.visible).toBe(false);
    // seen from outside its front faces, the far side culled
    view.show(center, 0.5, 2, new THREE.Vector3(FLARE_RADIUS * 2, 0, 0));
    expect(view.mesh.visible).toBe(true);
    expect(view.mesh.position.toArray()).toEqual([1000, 0, 0]);
    expect(material.side).toBe(THREE.FrontSide);
    expect(material.uniforms.strength.value).toBe(0.5);
    expect(material.uniforms.time.value).toBe(2);
    view.mesh.geometry.computeBoundingSphere();
    expect(view.mesh.geometry.boundingSphere!.radius).toBeCloseTo(FLARE_RADIUS, 0);
    // a ship inside sees fire all round: the back faces
    view.show(center, 1, 3, new THREE.Vector3(1000, 0, FLARE_RADIUS / 2));
    expect(material.side).toBe(THREE.BackSide);
    view.hide();
    expect(view.mesh.visible).toBe(false);
  });
});
