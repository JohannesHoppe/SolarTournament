import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { besides, Stage } from './stage';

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

describe('the clone on its feet in a room', () => {
  const stand = () => new Stage(new THREE.Group(), [], new THREE.Vector3(0, 34, 0), 0);
  const camera = new THREE.PerspectiveCamera();
  const look = () => camera.getWorldDirection(new THREE.Vector3());

  it('walks over to a thing and back at a walk, its eyes at their height', () => {
    const stage = stand();
    expect(stage.arrived).toBe(true);
    stage.walk(new THREE.Vector3(64, stage.eyeHeight, 0));
    stage.animate(0.5, null);
    expect(stage.arrived).toBe(false);
    stage.pose(camera);
    expect(camera.position.x).toBeCloseTo(16, 0);
    for (let i = 0; i < 300; i++) stage.animate(1 / 60, null);
    expect(stage.arrived).toBe(true);
    stage.walk(null);
    for (let i = 0; i < 300; i++) stage.animate(1 / 60, null);
    stage.pose(camera);
    expect(camera.position.length()).toBeCloseTo(34, 0);
  });

  it('turns its eyes to what it watches, the short way round, and gives them back to the stick', () => {
    const stage = stand();
    stage.watch(new THREE.Vector3(100, 0, 0));
    for (let i = 0; i < 300; i++) stage.animate(1 / 60, null);
    stage.pose(camera);
    expect(look().x).toBeGreaterThan(0.9);
    expect(look().y).toBeLessThan(-0.2);
    stage.watch(null);
    stage.turnHead(-1, 0, 1);
    stage.animate(1 / 60, null);
    stage.pose(camera);
    expect(look().x).toBeLessThan(0.5);
  });

  it('lifts its eyes again once what fell to the floor is no longer followed', () => {
    const stage = stand();
    const settle = () => {
      for (let i = 0; i < 300; i++) {
        stage.turnHead(0, 0, 1 / 60);
        stage.animate(1 / 60, null);
      }
      stage.pose(camera);
      return look().y;
    };
    stage.watch(new THREE.Vector3(0, -1000, -10));
    const down = settle();
    stage.watch(null);
    const back = settle();
    expect(down).toBeLessThan(-0.9);
    expect(back).toBeGreaterThan(down + 0.1);
  });

  it('turns no farther than its neck, or all the way round where it stands free', () => {
    const stage = stand();
    stage.turnHead(-1, 0, 10);
    stage.pose(camera);
    expect(look().z).toBeLessThan(0.3);
    stage.yawLimit = 3.1;
    stage.turnHead(-1, 0, 10);
    stage.pose(camera);
    expect(look().z).toBeGreaterThan(0.9);
  });
});
