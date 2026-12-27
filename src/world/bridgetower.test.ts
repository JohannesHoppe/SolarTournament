import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { updateProjection } from '../detthree';
import { stubCanvas } from '../test/canvas';
import { bridgeTower, HATCHES } from './bridgetower';
import { setPictureHeight } from './groundlod';
import { StrewnChunk } from './strewn';

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

describe("the bridge tower's rats", () => {
  it('float round the hatches, all drawn where a ship climbs through, also in a tower set out by a mission, and none from afar', () => {
    setPictureHeight(412);
    // a mission sets out a clone of the tower (see Markers.iceTugAt)
    const tower = bridgeTower().root.clone();
    tower.updateMatrixWorld();
    const swarms: StrewnChunk[] = [];
    tower.traverse((part) => void (part instanceof StrewnChunk && swarms.push(part)));
    expect(swarms.length).toBeGreaterThanOrEqual(HATCHES.length);
    for (const swarm of swarms) {
      const middle = swarm.box.getCenter(new THREE.Vector3());
      expect(Math.min(...HATCHES.map((hatch) => hatch.distanceTo(middle)))).toBeLessThan(200);
    }
    const camera = new THREE.PerspectiveCamera(60, 2, 1, 1e6);
    updateProjection(camera);
    const drawnFrom = (eye: THREE.Vector3) => {
      camera.position.copy(eye);
      camera.updateMatrixWorld();
      return swarms.filter((swarm) => {
        swarm.update(camera);
        return swarm.children[0].visible && swarm.box.distanceToPoint(eye) < 1000;
      }).length;
    };
    for (const hatch of HATCHES) expect(drawnFrom(hatch)).toBe(swarms.length / HATCHES.length);
    camera.position.set(0, 0, 20000);
    camera.updateMatrixWorld();
    for (const swarm of swarms) {
      swarm.update(camera);
      expect(swarm.children[0].visible).toBe(false);
    }
    setPictureHeight(1440);
  });
});
