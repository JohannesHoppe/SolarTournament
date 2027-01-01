import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { AGAIN, ASIDE, BRIDGE, DRONE, hitOf, HOLDUP, HOLDUP_EYES, HOLDUP_SECONDS, holdup, iceAt, LIGHT_OUT, NEXT_WEEK, PILOT_HEAD, pilotHands, PRAISE, raiderAt, SHOT, SPINE, TAKES, throughDrone, TURNS_TO, WAVES } from './holdup';

const nose = (t: number) => {
  const { at, aim } = raiderAt(t);
  return aim.clone().sub(at).normalize();
};
const towards = (t: number, to: THREE.Vector3) => nose(t).dot(to.clone().sub(raiderAt(t).at).normalize());

describe('the scene chapter 5 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('has the raider come from the right, and once more from the left, and stop before the bow both times', () => {
    // the drone looks along -x and a little to +z: its right is the side of -z
    expect(raiderAt(TAKES[0] + 0.2).at.z).toBeLessThan(-2500);
    expect(raiderAt(TAKES[1] + 0.2).at.z).toBeGreaterThan(2500);
    for (const take of TAKES) {
      const [then, later] = [raiderAt(take + 3.2).at, raiderAt(take + 4).at];
      expect(then.distanceTo(later)).toBeLessThan(12);
      // its hull half as long as 300 units, clear of the tug's bow
      expect(later.x - 300).toBeGreaterThan(-180);
      expect(later.x).toBeLessThan(DRONE.x - 700);
    }
  });

  it('shoots into the ice before the bow, its nose on the spot, never at the tug', () => {
    for (const take of [0, 1] as const) {
      expect(towards(TAKES[take] + SHOT, hitOf(take))).toBeGreaterThan(0.9999);
      const { at } = raiderAt(TAKES[take] + SHOT);
      // the beam crosses the middle line before the bow
      const share = at.z / (at.z - hitOf(take).z);
      expect(at.x + (hitOf(take).x - at.x) * share).toBeGreaterThan(-100);
    }
    expect(towards(TAKES[0] + 4, BRIDGE.clone().setX(BRIDGE.x + 34).setY(BRIDGE.y + 30))).toBeGreaterThan(0.9999);
  });

  it('turns to the drone once it was asked, before the second take', () => {
    expect(AGAIN).toBeGreaterThan(ASIDE);
    expect(TURNS_TO).toBeGreaterThan(AGAIN + 1);
    expect(towards(TAKES[1] - 0.1, DRONE)).toBeGreaterThan(0.999);
  });

  it('keeps the tug, the raider and every camera over the ice', () => {
    for (let x = -4200; x <= -180; x += 50) for (const z of [-470, 0, 470]) expect(SPINE - 475 - iceAt(x, z)).toBeGreaterThan(80);
    for (let t = 0; t < WAVES; t += 0.1) {
      const { at } = raiderAt(t);
      expect(at.y - iceAt(at.x, at.z), `at ${t} s`).toBeGreaterThan(150);
    }
    for (const { from } of HOLDUP_EYES) expect(from[1] - iceAt(from[0], from[2])).toBeGreaterThan(100);
    // nothing of the ground between the drone and what it films
    for (let k = 0; k <= 20; k++) {
      const [x, z] = [DRONE.x * (1 - k / 20), DRONE.z * (1 - k / 20)];
      expect(DRONE.y + ((SPINE - DRONE.y) * k) / 20 - iceAt(x, z)).toBeGreaterThan(100);
    }
  });

  it('shows the drone only where the picture is not its own, and lets its light go out at the end', () => {
    const root = holdup();
    const play = root.userData.play as (t: number) => void;
    const lens = () => {
      let found: THREE.Object3D | null = null;
      root.traverse((part) => part instanceof THREE.Mesh && part.material instanceof THREE.MeshPhysicalMaterial && part.material.iridescence > 0.5 && (found = part.parent));
      return found!;
    };
    for (const t of [1, 6, 10, 14, 18]) {
      play(t);
      expect(lens().visible, `at ${t} s`).toBe(!throughDrone(t));
    }
    expect(LIGHT_OUT).toBeGreaterThan(NEXT_WEEK + 3);
    expect(HOLDUP_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(HOLDUP_SECONDS, 6);
  });

  it('has the tug’s pilot follow the raider and wave at the drone in her own picture alone', () => {
    const { acts, film } = planOf('holdup');
    const [pilot] = acts!;
    expect(pilot.gaze(3).clone().sub(HOLDUP).distanceTo(raiderAt(3).at)).toBeLessThan(1e-3);
    expect(pilot.gaze(WAVES + 1).clone().sub(HOLDUP).distanceTo(DRONE)).toBeLessThan(1e-3);
    expect([pilotHands(WAVES - 1), pilotHands(PRAISE + 1)]).toEqual([null, null]);
    expect(pilotHands(WAVES + 1)?.R?.draws?.always).toBe(true);
    const head = PILOT_HEAD.clone().add(HOLDUP);
    for (const { from } of film!) expect(from.distanceTo(head)).toBeGreaterThan(40);
  });
});
