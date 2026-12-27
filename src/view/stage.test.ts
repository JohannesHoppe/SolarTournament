import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { besides } from './stage';

describe('what stands outside a room shut in rock', () => {
  it('is everything but the room, what is hidden already, and the lights with whatever holds them', () => {
    const scene = new THREE.Scene();
    const [room, rock, unseen, ship, hull, engine] = Array.from({ length: 6 }, () => new THREE.Group());
    const lamp = new THREE.PointLight();
    unseen.visible = false;
    ship.add(hull, engine);
    engine.add(lamp, new THREE.Mesh());
    scene.add(room, rock, unseen, ship, new THREE.DirectionalLight());
    expect(besides(scene, [room, null])).toEqual([rock, hull, engine.children[1]]);
  });
});
