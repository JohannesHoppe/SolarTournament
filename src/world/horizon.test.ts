import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { sin } from '../detmath';
import { updateProjection } from '../detthree';
import { horizonMesh } from './horizon';

describe('the land beyond a place', () => {
  const land = horizonMesh({ rings: 20, spokes: 90, first: 20000, reach: 400000, height: (x, z) => 900 * sin(x / 9000) - (x * x + z * z) / 4e6, paint: (_x, _z, color) => color.set(0x808080) });
  land.updateMatrixWorld(true);
  const bands = land.children as THREE.Mesh[];
  const camera = new THREE.PerspectiveCamera(70, 16 / 9, 10, 700000);

  /** The faces a band draws from the camera, as their corners' indices. */
  const drawn = (band: THREE.Mesh) => {
    band.onBeforeRender(null as never, null as never, camera, band.geometry, band.material as THREE.Material, null as never);
    const { start, count } = band.geometry.drawRange;
    const index = band.geometry.getIndex()!;
    expect(start + count).toBeLessThanOrEqual(index.count);
    return Array.from({ length: count / 3 }, (_, face) => [0, 1, 2].map((k) => index.getX(start + face * 3 + k)).join());
  };
  const look = (from: THREE.Vector3, to: THREE.Vector3) => {
    camera.position.copy(from);
    camera.lookAt(to);
    camera.updateMatrixWorld();
    updateProjection(camera);
  };

  it('is a draw call a band, the inner one first', () => {
    expect(bands).toHaveLength(2);
    expect(bands[0].renderOrder).toBeLessThan(bands[1].renderOrder);
  });

  it('draws every face in view, each once, whichever way the camera looks, and leaves out most of the rest', () => {
    const corner = new THREE.Vector3();
    let shares = 0;
    const turns = 24;
    for (let k = 0; k < turns; k++) {
      const angle = (k / turns) * Math.PI * 2;
      const from = new THREE.Vector3(15000 * sin(angle * 3), 1500 + 6000 * (k % 3), -12000 * sin(angle * 2));
      look(from, new THREE.Vector3(from.x + 1000 * sin(angle), from.y - 150 * (k % 4), from.z + 1000 * sin(angle + Math.PI / 2)));
      for (const band of bands) {
        const faces = drawn(band);
        const set = new Set(faces);
        expect(set.size).toBe(faces.length);
        const position = band.geometry.getAttribute('position');
        const index = band.geometry.getIndex()!;
        for (let i = 0; i < index.count / 2; i += 3) {
          const corners = [0, 1, 2].map((c) => index.getX(i + c));
          const inView = corners.some((c) => {
            corner.fromBufferAttribute(position, c).project(camera);
            return Math.abs(corner.x) <= 1 && Math.abs(corner.y) <= 1 && corner.z >= -1 && corner.z <= 1;
          });
          if (inView && !set.has(corners.join())) throw new Error(`a face in view is left out, turn ${k}`);
        }
        shares += faces.length / (index.count / 6) / (turns * bands.length);
      }
    }
    expect(shares).toBeLessThan(0.55);
  });

  it('draws nothing of it looking up from over it', () => {
    look(new THREE.Vector3(0, 60000, 0), new THREE.Vector3(1, 90000, 0));
    for (const band of bands) expect(drawn(band)).toHaveLength(0);
  });
});
