import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { cos, sin } from '../detmath';
import { stubCanvas } from '../test/canvas';
import { BETS, betSpot, dinner, DINNER_EYES, DINNER_SECONDS, HEAP, LAID, LANDS, LAVA, LIFTS, MINER, minerFacing, NEXT_TIN, ON_CRATE, OPENS, poleAt, SHORE, THROWN, thrownAt, TIN_ON_CRATE, TURNS_ROUND, wristOf } from './dinner';
import { PATERA, PIT_FLOOR, surfaceHeight } from './io';

describe('the scene chapter 7 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('stands on the patera’s level floor, the lava lake before it', () => {
    expect(Math.abs(surfaceHeight(SHORE.x, SHORE.z) - PIT_FLOOR)).toBeLessThan(40);
    expect(SHORE.x - PATERA.x).toBeGreaterThan(17000);
    // never under the lake it stands before
    expect(SHORE.y + LAVA).toBeGreaterThanOrEqual(PIT_FLOOR + 20);
  });

  it('holds the tin over the lava, never in it, and lifts it before it is drawn in', () => {
    for (let t = 0; t < DINNER_SECONDS; t += 0.1) expect(poleAt(t).tip.y - 6.2, `at ${t} s`).toBeGreaterThan(LAVA + 0.5);
    expect(poleAt(0).tip.y).toBeLessThan(2);
    expect(poleAt(ON_CRATE).tip.y - poleAt(LIFTS).tip.y).toBeGreaterThan(12);
    expect(poleAt(DINNER_SECONDS).tip.y).toBeLessThan(2);
  });

  it('throws the black tin from the crate onto the heap', () => {
    expect(thrownAt(THROWN).distanceTo(TIN_ON_CRATE)).toBeLessThan(8);
    expect(thrownAt(LANDS).setY(0).distanceTo(HEAP)).toBeLessThan(4);
    expect(thrownAt(LANDS + 3).equals(thrownAt(LANDS))).toBe(true);
    expect([OPENS, THROWN, LANDS, TURNS_ROUND, LAID, NEXT_TIN]).toEqual([OPENS, THROWN, LANDS, TURNS_ROUND, LAID, NEXT_TIN].sort((a, b) => a - b));
  });

  it('has nobody but him bet on Lot 7731', () => {
    expect(BETS.at(-1)).toMatchObject({ name: 'LOT 7731', coins: 0 });
    for (const { coins } of BETS.slice(0, -1)) expect(coins).toBeGreaterThan(0);
  });

  it('keeps his wrist within an arm’s reach wherever he stands', () => {
    for (let t = 0; t < DINNER_SECONDS; t += 0.1) {
      const turn = minerFacing(t);
      // his right shoulder: the figure faces +z at rest, its right on -x
      const shoulder = MINER.clone().add(new THREE.Vector3(-3.6 * cos(turn), 29, 3.6 * sin(turn)));
      expect(wristOf(t).at.distanceTo(shoulder), `at ${t} s`).toBeLessThan(11.5);
    }
  });

  it('puts the coin into his hand and leaves it beside the name', () => {
    const root = dinner();
    const { play, hold } = root.userData as { play: (t: number) => void; hold: (t: number, grip: THREE.Object3D) => void };
    const grip = new THREE.Object3D();
    grip.position.copy(SHORE).add(new THREE.Vector3(5, 20, -4));
    grip.updateMatrixWorld(true);
    const coin = root.children.filter((part): part is THREE.Mesh => part instanceof THREE.Mesh && part.geometry.attributes.position.count < 700 && (part.material as THREE.MeshStandardMaterial).metalness === 0.9).at(-1)!;
    play(LAID - 0.6);
    hold(LAID - 0.6, grip);
    expect(coin.position.distanceTo(new THREE.Vector3(5, 20, -4))).toBeLessThan(1e-3);
    play(LAID + 0.1);
    hold(LAID + 0.1, grip);
    expect(coin.position.distanceTo(betSpot(5))).toBeLessThan(0.2);
    for (const t of [0, 5, 7, 9, 12, 15, 19]) play(t);
    expect(DINNER_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(DINNER_SECONDS, 6);
  });

  it('has him look into the tin, after it, and at the board', () => {
    const [miner] = planOf('dinner').acts!;
    const looks = [1, OPENS, LANDS, LAID].map((t) => miner.gaze(t).clone());
    expect(new Set(looks.map((at) => at.toArray().join())).size).toBe(4);
    expect(looks[3].clone().sub(SHORE).distanceTo(betSpot(5))).toBeLessThan(1e-3);
  });
});
