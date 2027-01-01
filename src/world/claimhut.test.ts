import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';
import { arenaById } from './arenas';
import { claimHut, CLAIM_HUT, CLAIM_HUT_EYES, CUTS, groundAt, heatAt, inClaimHut, leanAt, LIFTED, liftAt, OSK_HEAD, OSK_SPOT, OUTSIDE, RIG, rigLampAt, sipping, TURNS, WINDOW } from './claimhut';
import { RISE, VESTA_GROUND } from './vesta';
import { testField } from '../test/field';

/** Where a point of the hut's frame shows in the pane (z -40), seen from `eye`. */
const through = (eye: THREE.Vector3, at: THREE.Vector3) => at.clone().sub(eye).multiplyScalar((-40 - eye.z) / (at.z - eye.z)).add(eye);

describe('the scene chapter 2 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('plays: a cut hot while it is made, the rig gone up at the end', () => {
    const set = claimHut();
    const play = set.userData.play as (t: number) => void;
    const height = () => Math.max(...set.children.map(({ position }) => position.y));
    play(0);
    const before = height();
    play(CUTS[1] - 0.2);
    expect(height()).toBe(before);
    // the cuts' light, not the lamp over the lock
    const flash = set.children.find((part): part is THREE.PointLight => part instanceof THREE.PointLight && part.distance > 1000)!;
    expect(flash.intensity).toBeGreaterThan(0);
    play(TURNS + 4);
    expect(flash.intensity).toBe(0);
    expect(height()).toBeGreaterThan(before + 600);
  });

  it('stands on the flank as it is drawn, clear of the field', () => {
    for (const [x, z] of [[0, 0], [50, -40], [RIG.x, RIG.z], [600, -2300]]) {
      const at = inClaimHut(new THREE.Vector3(x, groundAt(x, z), z));
      expect(at.y).toBeCloseTo(VESTA_GROUND + RISE * at.x, 6);
      // the ground is drawn flat so far out (see world/rheasilvia)
      expect(Math.max(Math.abs(at.x), Math.abs(at.z))).toBeLessThan(110000);
    }
    const field = testField();
    field.generate(arenaById('rheasilvia')!.layout);
    const rig = inClaimHut(RIG);
    for (const rock of field.asteroids.values()) if (rock.kind === 'rock') expect(Math.min(rock.object.position.distanceTo(CLAIM_HUT), rock.object.position.distanceTo(rig))).toBeGreaterThan(6000);
  });

  it('cuts the legs one after the other and only then lifts the rig, straight out of the window', () => {
    for (let k = 1; k < CUTS.length; k++) expect(CUTS[k]).toBeGreaterThan(CUTS[k - 1]);
    expect(LIFTED).toBeGreaterThan(CUTS.at(-1)!);
    expect([liftAt(LIFTED - 0.1), leanAt(CUTS[0] + 0.1), heatAt(0, CUTS[0])]).toEqual([0, 0, 0]);
    expect(heatAt(CUTS[0] - 0.1, CUTS[0])).toBe(1);
    expect(heatAt(LIFTED, CUTS[3])).toBeGreaterThan(0.3);
    expect([rigLampAt(LIFTED), rigLampAt(LIFTED + 1)]).toEqual([true, false]);
    for (let t = 0; t < TURNS + 5; t += 0.1) expect(Math.abs(leanAt(t))).toBeLessThan(0.1);
  });

  it('shows the whole rig in the window from inside, its cuts too, beside his head, and none of it once he turns round', () => {
    const eye = new THREE.Vector3(...CLAIM_HUT_EYES[1].to!);
    const head = through(eye, OSK_HEAD);
    for (const [dx, up] of [[-62, 32], [62, 32], [0, 370]]) {
      const { x, y } = through(eye, RIG.clone().add(new THREE.Vector3(dx, up, 0)));
      expect(x).toBeGreaterThan(head.x + 6);
      expect(x).toBeLessThan(WINDOW.to - 2);
      expect(y).toBeGreaterThan(WINDOW.sill + 1.5);
      expect(y).toBeLessThan(WINDOW.head - 1);
    }
    expect(through(eye, RIG.clone().setY(RIG.y + 32 + liftAt(TURNS))).y).toBeGreaterThan(20);
  });

  it('has him drink while it happens, and again before he calls', () => {
    expect([sipping(OUTSIDE), sipping(5), sipping(6.5), sipping(TURNS + 1), sipping(TURNS + 4)]).toEqual([false, true, false, false, true]);
    expect(OSK_HEAD.x).toBe(OSK_SPOT.x);
  });
});
