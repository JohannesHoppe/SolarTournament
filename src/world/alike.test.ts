import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { updateProjection } from '../detthree';
import { Alike } from './alike';

describe('large pieces of one shape drawn together', () => {
  const steel = new THREE.MeshBasicMaterial();
  const paint = new THREE.MeshBasicMaterial();
  const shape = new THREE.Group();
  const top = new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), paint);
  top.position.y = 20;
  const collider = new THREE.Mesh(new THREE.BoxGeometry(10, 50, 10));
  collider.visible = false;
  shape.add(new THREE.Mesh(new THREE.BoxGeometry(10, 10, 10), steel), top, collider);
  // a row across the view, every other one far behind the camera
  const places = Array.from({ length: 8 }, (_, k) => new THREE.Matrix4().makeTranslation((k - 4) * 20, 0, k % 2 ? 500 : -500));
  const alike = new Alike(shape, places);
  const meshes = alike.children as THREE.InstancedMesh[];
  const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e5);
  updateProjection(camera);
  const look = (z: number) => {
    camera.lookAt(0, 0, z);
    camera.updateMatrixWorld();
    alike.update(camera);
  };
  const at = (mesh: THREE.InstancedMesh, k: number) => {
    const matrix = new THREE.Matrix4();
    mesh.getMatrixAt(k, matrix);
    return new THREE.Vector3().setFromMatrixPosition(matrix);
  };

  it('is one draw call a material, the collider left out, each part where it sits in the shape', () => {
    expect(meshes.map((mesh) => mesh.material)).toEqual([steel, paint]);
    expect(meshes[1].geometry.boundingBox!.min.y).toBe(15);
  });

  it('draws those in view alone, whichever way the camera turns', () => {
    for (const z of [-1, 1, -1]) {
      look(z);
      for (const mesh of meshes) {
        expect(mesh.count).toBe(4);
        for (let k = 0; k < mesh.count; k++) expect(Math.sign(at(mesh, k).z)).toBe(z);
      }
    }
  });

  it('keeps every piece once, and draws into a shadow map those its light reaches, in view or not', () => {
    look(-1);
    const [mesh] = meshes;
    const stood = Array.from({ length: 8 }, (_, k) => at(mesh, k).x).sort((a, b) => a - b);
    expect(stood).toEqual(places.map((place) => place.elements[12]));
    const shadow = mesh as unknown as { onBeforeShadow(renderer: unknown, object: unknown, camera: unknown, light: THREE.Camera): void; onAfterShadow(): void };
    const drawnFor = (light: THREE.Camera, x: number, y: number, z: number) => {
      light.position.set(x, y, z);
      light.updateMatrixWorld();
      shadow.onBeforeShadow(null, null, null, light);
      const count = mesh.count;
      shadow.onAfterShadow();
      expect(mesh.count).toBe(4);
      return count;
    };
    // the sun's map over all of them; a lamp's that looks away from every one; one on those in view alone, which stand first
    const sun = new THREE.OrthographicCamera(-1000, 1000, 1000, -1000, 1, 1e4);
    sun.updateProjectionMatrix();
    expect(drawnFor(sun, 0, 0, 2000)).toBe(8);
    const lamp = new THREE.PerspectiveCamera(60, 1, 1, 300);
    updateProjection(lamp);
    expect(drawnFor(lamp, 0, 0, 0)).toBe(0);
    expect(drawnFor(lamp, 0, 0, -300)).toBe(4);
  });

  it('lays nothing out anew while the same ones are in view', () => {
    look(-1);
    const before = meshes[0].instanceMatrix.version;
    look(-1);
    expect(meshes[0].instanceMatrix.version).toBe(before);
  });
});
