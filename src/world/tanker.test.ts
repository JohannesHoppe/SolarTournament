import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { JUPITER_AT, surfaceHeight } from './europa';
import { AGAIN_YELLOW, BADGE_ON, CALLS, DROPPED, inTanker, PICKED, PINNED, placeOf, RED, SEES, shadeOf, TAKEN, TANKER, TANKER_EYES, TANKER_PILOT, TANKER_SECONDS, tanker, wristAt, YELLOW } from './tanker';
import { BRIDGE_ON_TUG, BRIDGE_ROOM, BRIDGE_WINDOW } from './tugbridge';

describe('the scene chapter 6 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('has one badge go from green to red before he sees it, and the last green one turn yellow on his chest', () => {
    expect([0, YELLOW, RED, TANKER_SECONDS].map((t) => shadeOf('old', t))).toEqual(['green', 'yellow', 'red', 'red']);
    expect(SEES).toBeGreaterThan(RED);
    expect([0, PINNED, AGAIN_YELLOW].map((t) => shadeOf('new', t))).toEqual(['green', 'green', 'yellow']);
    expect([0, TAKEN, DROPPED].map((t) => placeOf('old', t))).toEqual(['chest', 'hand', 'bucket']);
    expect([0, PICKED, PINNED].map((t) => placeOf('new', t))).toEqual(['carton', 'hand', 'chest']);
    // never two at once in his hand or on his chest
    for (let t = 0; t < TANKER_SECONDS; t += 0.05) if (placeOf('old', t) !== 'bucket') expect(placeOf('new', t)).toBe('carton');
    expect(CALLS).toBeGreaterThan(AGAIN_YELLOW);
  });

  it('keeps his wrist within an arm’s reach of his shoulder, and still while it takes hold or lets go', () => {
    const shoulder = TANKER_PILOT.clone().add(new THREE.Vector3(0, 29, 3.6));
    for (let t = 0; t < TANKER_SECONDS; t += 0.1) {
      const { at, share } = wristAt(t);
      if (share > 0.5) expect(at.distanceTo(shoulder), `at ${t} s`).toBeLessThan(11);
    }
    for (const t of [TAKEN, DROPPED, PICKED, PINNED]) expect(wristAt(t - 0.1).at.distanceTo(wristAt(t + 0.1).at)).toBeLessThan(0.05);
    expect([wristAt(0).share, wristAt(TANKER_SECONDS).share]).toEqual([0, 0]);
  });

  it('has nothing of the hull it stands on come through its floor', () => {
    const root = tanker();
    root.updateMatrixWorld(true);
    const home = root.matrixWorld.clone().invert();
    const [into, a, b, c, at, share] = [new THREE.Matrix4(), ...Array.from({ length: 5 }, () => new THREE.Vector3())] as const;
    let highest = -Infinity;
    root.children[0].traverse((part) => {
      const { geometry } = part as THREE.Mesh;
      if (!geometry) return;
      into.multiplyMatrices(home, part.matrixWorld);
      const { position } = geometry.attributes;
      const corner = (k: number, out: THREE.Vector3) => out.fromBufferAttribute(position, geometry.index ? geometry.index.getX(k) : k).applyMatrix4(into);
      for (let k = 0; k < (geometry.index ?? position).count; k += 3) {
        const [p, q, r] = [corner(k, a), corner(k + 1, b), corner(k + 2, c)];
        // laid flat, so a point of the floor lies in the triangle over or under it
        const heights = [p.y, q.y, r.y];
        p.y = q.y = r.y = 0;
        // a wall stands over no floor
        if (new THREE.Triangle(p, q, r).getArea() < 1e-3) continue;
        for (const x of [-30, -15, 0, 15, 30]) for (const z of [-40, -20, 0, 20, 40]) {
          if (!THREE.Triangle.getBarycoord(at.set(x, 0, z), p, q, r, share) || Math.min(share.x, share.y, share.z) < 0) continue;
          const high = share.x * heights[0] + share.y * heights[1] + share.z * heights[2];
          if (high < BRIDGE_ROOM.high) highest = Math.max(highest, high);
        }
      }
    });
    expect(highest).toBeGreaterThan(-40);
    expect(highest).toBeLessThan(-2);
  });

  it('lies clear of the ice, Jupiter in the window as the last picture looks out', () => {
    for (let x = -2300; x <= 4200; x += 100) for (const z of [-470, 0, 470]) {
      const at = inTanker(new THREE.Vector3(x - BRIDGE_ON_TUG.x, -BRIDGE_ON_TUG.y - 475, z));
      expect(at.y - surfaceHeight(at.x, at.z)).toBeGreaterThan(60);
    }
    const eye = inTanker(TANKER_EYES.at(-1)!.from);
    // the way to Jupiter in the bridge's own frame, where it leaves through the window's plane
    const way = JUPITER_AT.clone().sub(eye).applyQuaternion(tanker().quaternion.clone().invert());
    const out = TANKER_EYES.at(-1)!.from.clone().addScaledVector(way, (BRIDGE_ROOM.x - TANKER_EYES.at(-1)!.from.x) / way.x);
    expect(Math.abs(out.z)).toBeLessThan(BRIDGE_WINDOW.half - 6);
    expect(out.y).toBeGreaterThan(BRIDGE_WINDOW.sill);
    expect(out.y).toBeLessThan(BRIDGE_WINDOW.head - 3);
    expect(TANKER_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(TANKER_SECONDS, 6);
    for (const { from } of TANKER_EYES) expect(Math.abs(from.x) < BRIDGE_ROOM.x && Math.abs(from.z) < BRIDGE_ROOM.z).toBe(true);
  });

  it('puts the badges into the hand and onto the chest of whoever stands there', () => {
    const root = tanker();
    // a figure of three bones and a chest to pin it on
    const person = new THREE.Group();
    const spine = Object.assign(new THREE.Bone(), { name: 'Bip01_Spine2' });
    const hand = Object.assign(new THREE.Bone(), { name: 'Bip01_R_Hand' });
    spine.position.copy(inTanker(BADGE_ON.clone().setX(3)));
    hand.position.set(0, -4, 4);
    spine.add(hand);
    person.add(spine);
    person.updateMatrixWorld(true);
    const { play, hold } = root.userData as { play: (t: number) => void; hold: (t: number, grip: THREE.Object3D) => void };
    const badges = root.children.filter((part) => part instanceof THREE.Group && part.children.length === 2 && (part.children[0] as THREE.Mesh).isMesh && part.children[1] instanceof THREE.Mesh && part.children[1].geometry instanceof THREE.PlaneGeometry);
    expect(badges).toHaveLength(2);
    const [old] = badges;
    const show = (t: number) => (play(t), hold(t, hand), root.updateMatrixWorld(true));
    show(1);
    expect(old.position.distanceTo(BADGE_ON)).toBeLessThan(0.5);
    show(TAKEN + 0.5);
    expect(old.getWorldPosition(new THREE.Vector3()).distanceTo(hand.getWorldPosition(new THREE.Vector3()))).toBeLessThan(1.5);
    show(DROPPED + 1);
    expect(old.position.y).toBeLessThan(26);
    expect(old.position.y).toBeGreaterThan(18);
  });

  it('has him look at the badge, the bucket, the carton and at last at Jupiter', () => {
    const { acts, film, people } = planOf('tanker');
    const [pilot] = acts!;
    const looks = [SEES + 0.5, DROPPED, PICKED, CALLS].map((t) => pilot.gaze(t).clone());
    expect(new Set(looks.map((at) => at.toArray().join())).size).toBe(4);
    const eyes = people[0].at.clone().setY(TANKER.y + 33);
    expect(looks[3].sub(eyes).normalize().dot(JUPITER_AT.clone().sub(eyes).normalize())).toBeGreaterThan(0.95);
    for (const { from } of film!) expect(from.distanceTo(eyes)).toBeGreaterThan(14);
  });
});
