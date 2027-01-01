import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { cos, sin } from '../detmath';
import { stubCanvas } from '../test/canvas';
import { ASIDE, atWall, COVERED, DOUBTS, DRIVERS, GONE, LETTERED, LETTERS, lidAt, NEW, OVER, PAINTER, painterFacing, painterHand, POT, printX, rollerAt, strokeAt, TAKES, vacant, VACANT_EYES, VACANT_SECONDS } from './vacant';

describe('the scene chapter 9 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('hangs the Host right beside the one who goes', () => {
    expect(NEW - GONE).toBe(1);
    expect(printX(NEW)).toBeGreaterThan(printX(GONE));
    expect(new Set(DRIVERS).size).toBe(6);
  });

  it('has the whole face white before the word stands on it', () => {
    expect(COVERED).toBeLessThan(LETTERS);
    for (let k = 0; k < 4; k++) {
      expect(strokeAt(k, 0)).toBe(0);
      expect(strokeAt(k, COVERED)).toBe(1);
    }
    // the roller runs without a jump, on the wall or just off it
    for (let t = 0; t < COVERED; t += 0.02) {
      expect(rollerAt(t).distanceTo(rollerAt(t + 0.02)), `at ${t} s`).toBeLessThan(2.4);
      expect(rollerAt(t).z).toBeGreaterThan(1);
    }
  });

  it('keeps her wrist within an arm’s reach of her shoulder', () => {
    for (let t = 0; t < VACANT_SECONDS; t += 0.05) {
      const turn = painterFacing(t);
      const shoulder = PAINTER.clone().add(new THREE.Vector3(-3.4 * cos(turn), 28, 3.4 * sin(turn)));
      expect(painterHand(t).distanceTo(shoulder), `at ${t.toFixed(2)} s`).toBeLessThan(12);
    }
  });

  it('holds the lid over the pot, never on it, and lays it aside', () => {
    const beside = lidAt(0);
    expect(lidAt(TAKES).equals(beside)).toBe(true);
    expect(lidAt(OVER).setY(0).distanceTo(POT.clone().setY(0))).toBeLessThan(0.1);
    for (let t = TAKES; t < VACANT_SECONDS; t += 0.05) {
      const at = lidAt(t);
      if (at.clone().setY(0).distanceTo(POT.clone().setY(0)) < 5) expect(at.y, `at ${t.toFixed(2)} s`).toBeGreaterThan(POT.y + 5);
    }
    expect(lidAt(ASIDE + 0.1).distanceTo(beside)).toBeLessThan(0.01);
  });

  it('plays from its first picture to its last, tools in her hand', () => {
    const { play, hold } = vacant().userData as { play: (t: number) => void; hold: (t: number, grip: THREE.Object3D) => void };
    const grip = new THREE.Object3D();
    for (let t = 0; t < VACANT_SECONDS; t += 0.7) {
      grip.position.copy(atWall(painterHand(t)));
      grip.updateMatrixWorld(true);
      play(t);
      hold(t, grip);
    }
    expect(VACANT_EYES.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(VACANT_SECONDS, 6);
  });

  it('has her look at the new portrait before she leaves the pot open', () => {
    const [painter] = planOf('vacant').acts!;
    const portrait = atWall(new THREE.Vector3(printX(NEW), 32, 0));
    for (const t of [LETTERED + 1, OVER + 0.5, DOUBTS, VACANT_SECONDS]) expect(painter.gaze(t).distanceTo(portrait)).toBeLessThan(0.01);
    expect(painter.gaze(1).distanceTo(portrait)).toBeGreaterThan(20);
  });
});
