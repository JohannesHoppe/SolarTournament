import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { installShipMirror, viewAxes, viewDirection } from './shipmirror';

describe('the ships in everything polished', () => {
  it('spreads its views over the whole sphere, no side of a ship farther than 20 degrees from one', () => {
    const views = Array.from({ length: 64 }, (_, k) => viewDirection(k % 8, Math.floor(k / 8)));
    let worst = 1;
    for (let i = 0; i < 2000; i++) {
      // evenly over the sphere by the golden ratio
      const y = 1 - (2 * i + 1) / 2000;
      const turn = 2 * ((i * 0.618034) % 1) - 1;
      const flat = Math.sqrt(1 - y * y);
      const side = new THREE.Vector3(turn, 0, i % 2 ? 1 - Math.abs(turn) : Math.abs(turn) - 1).setLength(flat).setY(y);
      worst = Math.min(worst, Math.max(...views.map((view) => view.dot(side))));
    }
    expect(worst).toBeGreaterThan(0.94);
  });

  it('draws every view upright on axes square to each other, never mirrored', () => {
    const [right, up] = [new THREE.Vector3(), new THREE.Vector3()];
    for (let k = 0; k < 64; k++) {
      const direction = viewDirection(k % 8, Math.floor(k / 8));
      viewAxes(direction, right, up);
      expect(right.clone().cross(up).dot(direction)).toBeCloseTo(1, 5);
      expect(right.dot(up)).toBeCloseTo(0, 5);
    }
  });

  it("finds three.js's own reading of a mirror to put the ships into, once", () => {
    installShipMirror();
    const chunk = THREE.ShaderChunk.envmap_physical_pars_fragment;
    expect(chunk).toContain('mirroredShips( cameraPosition');
    installShipMirror();
    expect(THREE.ShaderChunk.envmap_physical_pars_fragment).toBe(chunk);
  });
});
