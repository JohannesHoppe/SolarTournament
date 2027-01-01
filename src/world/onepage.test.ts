import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { crestZ, surfaceHeight } from './iapetus';
import { CLERK, clerkHand, COMES_DOWN, coverTurn, DESK, inRegistry, onepage, OPENED, OVERLEAF, pageTurn, PUTS_BACK, REGISTRY, REGISTRY_EYES, REGISTRY_SECONDS, STAMPED_AT, stampAt, TAKES_COVER, TAKES_STAMP, TURNS_PAGE } from './onepage';

describe('the scene chapter 11 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('opens the file, turns its page and stamps the back, one after the other', () => {
    const order = [0, TAKES_COVER, OPENED, TURNS_PAGE, OVERLEAF, TAKES_STAMP, COMES_DOWN, PUTS_BACK, REGISTRY_SECONDS];
    expect([...order].sort((a, b) => a - b)).toEqual(order);
    expect([coverTurn(TAKES_COVER), pageTurn(TURNS_PAGE)]).toEqual([0, 0]);
    expect(coverTurn(OPENED)).toBeCloseTo(Math.PI, 9);
    expect(pageTurn(OVERLEAF)).toBeGreaterThan(3);
    expect(stampAt(COMES_DOWN).distanceTo(STAMPED_AT)).toBeLessThan(1e-9);
    expect(stampAt(REGISTRY_SECONDS).distanceTo(stampAt(0))).toBeLessThan(1e-9);
    for (let t = 0; t < REGISTRY_SECONDS; t += 0.05) expect(stampAt(t).y).toBeGreaterThan(DESK.top);
  });

  it('keeps her wrist within an arm’s reach of her shoulder, over the desk', () => {
    const shoulder = CLERK.clone().add(new THREE.Vector3(0, 27.5, -3.4));
    for (let t = 0; t < REGISTRY_SECONDS; t += 0.05) {
      const wrist = clerkHand(t);
      expect(wrist.distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(11.8);
      expect(wrist.y, `at ${t.toFixed(2)} s`).toBeGreaterThan(DESK.top + 1.5);
    }
  });

  it('tells it shot by shot, the cameras inside the registry', () => {
    expect(REGISTRY_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(REGISTRY_SECONDS, 6);
    for (const { from } of REGISTRY_EYES) expect(from.x > REGISTRY.window && from.x < REGISTRY.back && Math.abs(from.z) < REGISTRY.half - 2 && from.y < REGISTRY.high).toBe(true);
    // over the ridge, whose crest runs on under the window
    const here = inRegistry(new THREE.Vector3());
    expect(here.y - surfaceHeight(here.x, crestZ(here.x))).toBeGreaterThan(8000);
  });

  it('has nobody in it but her', () => {
    const { people, extras } = planOf('onepage');
    expect(people.map(({ who }) => who)).toEqual(['quill']);
    expect(extras).toBeUndefined();
    const root = onepage();
    for (let t = 0; t <= REGISTRY_SECONDS; t += 0.5) (root.userData.play as (t: number) => void)(t);
    expect(root.children.length).toBeGreaterThan(12);
  });
});
