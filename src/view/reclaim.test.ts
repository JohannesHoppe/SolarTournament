import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import type { Body, Drone } from '../campaign/remains';
import { stubCanvas } from '../test/canvas';
import { bodyGeometry, ReclaimView } from './reclaim';

// the drone's neon, plates and puffs are drawn on canvases: blank ones here, it is how the scene is built that counts
beforeAll(() => stubCanvas());
afterAll(() => vi.unstubAllGlobals());

const bodyOf = (kit: Body['kit'], suited = false): Body => ({ position: new THREE.Vector3(10, 0, 0), velocity: new THREE.Vector3(), kit, whole: suited, suited, spin: new THREE.Vector3(0, 1, 0), turn: new THREE.Quaternion() });

describe('the last body and the drone on screen', () => {
  it('dresses the body in what it still wears: boots, gloves and a bottle add to it', () => {
    const bare = bodyGeometry([], false).getAttribute('position').count;
    for (const kit of [['boots'], ['gloves'], ['bottle']] as const) expect(bodyGeometry(kit, false).getAttribute('position').count).toBeGreaterThan(bare);
    expect(bodyGeometry([], true).getAttribute('position').count).toBe(bare);
  });

  it('shows the body where it drifts, built anew only when what it wears changes, and hides it once gone', () => {
    const view = new ReclaimView();
    const drone: Drone = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), phase: 'waiting' };
    const body = bodyOf(['boots', 'gloves']);
    view.update({ body, drone, bottle: null }, 0.1);
    const shown = view.group.children.find((child) => child.type === 'Mesh' && child.visible && child.position.x === 10)!;
    expect(shown).toBeDefined();
    view.update({ body, drone, bottle: null }, 0.1);
    expect(view.group.children.filter((child) => child.position.x === 10).length).toBe(1);
    body.kit = [];
    view.update({ body, drone, bottle: null }, 0.1);
    expect(view.group.children.includes(shown)).toBe(false);
    view.update({ body: null, drone, bottle: null }, 0.1);
    expect(view.group.children.filter((child) => child.position.x === 10 && child.visible).length).toBe(0);
  });

  it('shows the bottle where it drifts by itself, body or none', () => {
    const view = new ReclaimView();
    const drone: Drone = { position: new THREE.Vector3(), velocity: new THREE.Vector3(), phase: 'gone' };
    const bottle = { position: new THREE.Vector3(7, 0, 0), velocity: new THREE.Vector3(), spin: new THREE.Vector3(0, 1, 0), turn: new THREE.Quaternion() };
    const shown = () => view.group.children.filter((child) => child.visible && child.position.x === 7).length;
    view.update({ body: null, drone, bottle }, 0.1);
    expect(shown()).toBe(1);
    view.update({ body: null, drone, bottle: null }, 0.1);
    expect(shown()).toBe(0);
  });

  it('flies the drone in, its thrusters puffing, and runs its cable to the body once it has latched on', () => {
    const view = new ReclaimView();
    const body = bodyOf(['boots']);
    const drone: Drone = { position: new THREE.Vector3(-500, 0, 0), velocity: new THREE.Vector3(3000, 0, 0), phase: 'coming' };
    view.update({ body, drone, bottle: null }, 0.1);
    const [model, cable] = view.group.children;
    expect([model.visible, cable.visible]).toEqual([true, false]);
    drone.phase = 'towing';
    drone.position.set(-290, 0, 0);
    view.update({ body, drone, bottle: null }, 0.5);
    expect(cable.visible).toBe(true);
    expect(cable.scale.y).toBeCloseTo(300, 0);
    drone.phase = 'gone';
    view.update({ body, drone, bottle: null }, 0.1);
    expect([model.visible, cable.visible]).toEqual([false, false]);
  });
});
