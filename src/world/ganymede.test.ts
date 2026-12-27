import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { cos, sin } from '../detmath';
import { facingRock, HOOK_STANDOFF } from '../game/school';
import { directions } from '../test/cube';
import { BLOCKS, GROUND_HALF, groundPlacement, groundRelief, surfaceHeight, untouched } from './ganymede';
import { GANYMEDE_TYPE } from './yard';
import { groundField, reliefOutside, testField } from '../test/field';
import { arenaById } from './arenas';
import { DETAIL } from './rocks';

describe('the Tug Yards over Ganymede', () => {
  it('collides as its ground below the lane, in the grooves of the bright terrain and on the dark, its relief inside its box over the whole square', () => {
    expect(reliefOutside(groundRelief, GROUND_HALF, 1000)).toEqual([]);
    const { misses } = groundField('ganymede-test', groundPlacement(GANYMEDE_TYPE), surfaceHeight, [[0, 0], [30000, -20000], [-40000, 30000], [50000, 50000], [-60000, -10000]]);
    expect(misses).toEqual([]);
  });

  it('has every block of ice driven deep into the ground where it struck, a third of it and more, none of them hanging over it', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('ganymede')!.layout);
    const at = new THREE.Vector3();
    let blocks = 0;
    for (const piece of field.asteroids.values()) {
      if (piece.solid) continue;
      blocks++;
      let [low, high] = [Infinity, -Infinity];
      const { x, y, z } = piece.object.position;
      for (const d of directions(400)) {
        at.copy(d).multiplyScalar(piece.surface!.radius(d)).add(piece.center).multiply(piece.object.scale).applyQuaternion(piece.object.quaternion);
        const over = y + at.y - untouched(x + at.x, z + at.z);
        low = Math.min(low, over);
        high = Math.max(high, over);
      }
      expect(-low / (high - low), piece.id).toBeGreaterThan(0.28);
      expect(-low / (high - low), piece.id).toBeLessThan(0.62);
    }
    expect(blocks).toBe(BLOCKS.length);
  });

  it('faces a pilot to a block of ice, never to the ground beneath it', () => {
    const field = testField(DETAIL);
    field.generate(arenaById('ganymede')!.layout);
    const [start, outward] = [new THREE.Vector3(), new THREE.Vector3()];
    const faced = [...field.asteroids.values()].filter((piece) => facingRock(field, piece, HOOK_STANDOFF, 1360, start, outward));
    expect(faced.length).toBeGreaterThan(0);
    expect(faced.filter((piece) => piece.ground)).toEqual([]);
  });

  it('is thrown up round every large block', () => {
    for (const { x, z, scale } of BLOCKS.filter((b) => b.scale > 1.2)) {
      let highest = 0;
      for (let k = 0; k < 24; k++) {
        const [px, pz] = [x + 1250 * scale * cos((k * Math.PI) / 12), z + 1250 * scale * sin((k * Math.PI) / 12)];
        highest = Math.max(highest, surfaceHeight(px, pz) - untouched(px, pz));
      }
      expect(highest).toBeGreaterThan(100 * scale);
    }
  });
});
