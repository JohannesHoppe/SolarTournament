import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { CLEANER, cleanerHands, COUNTED, drape, drawnAside, DRAWN, DROPPED, DUSTED, inPrintroom, printroom, PRINTROOM_SECONDS, RACERS, screenOf } from './printroom';

const laid = (open: number) => {
  const points = new THREE.PlaneGeometry(1, 1, 72, 30).attributes.position as THREE.BufferAttribute;
  drape(points, open);
  return points;
};
/** Whether the sheet hangs before the screen of its printer, as somebody straight before it sees it (the printer's frame). */
const covers = (points: THREE.BufferAttribute) => {
  const screen = screenOf({ z: 0 });
  for (let i = 0; i < points.count; i++) if (points.getX(i) > 10 && Math.abs(points.getY(i) - screen.y) < 3 && Math.abs(points.getZ(i) - screen.z) < 5) return true;
  return false;
};

describe('the scene chapter 4 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('hides the last screen under the sheet, shows it while the sheet is drawn aside, and hides it again', () => {
    expect([drawnAside(0), drawnAside(DUSTED[0] + 1)]).toEqual([0, 1]);
    expect([covers(laid(0)), covers(laid(1)), covers(laid(drawnAside(PRINTROOM_SECONDS)))]).toEqual([true, false, true]);
    expect(Math.abs(drawnAside(PRINTROOM_SECONDS))).toBeLessThan(0.01);
    // it hangs in front of the screen, never through it
    const points = laid(0);
    for (let i = 0; i < points.count; i++) if (Math.abs(points.getZ(i) - 12) < 5 && points.getX(i) > 10) expect(points.getX(i)).toBeGreaterThan(17);
  });

  it('counts one more for Moth and never one for the last', () => {
    const play = printroom().userData.play as (t: number) => void;
    const maps = () => {
      const found: (THREE.Texture | null)[] = [];
      printroom().traverse((part) => part instanceof THREE.Mesh && part.geometry instanceof THREE.PlaneGeometry && part.material instanceof THREE.MeshBasicMaterial && found.push(part.material.map));
      return found;
    };
    play(0);
    const before = maps();
    play(COUNTED + 1);
    expect(maps().filter((map, k) => map !== before[k])).toHaveLength(1);
    expect(RACERS.at(-1)).toMatchObject({ name: 'PERIHELION', prints: 0 });
  });

  it('has the cleaner hold the sheet while it is drawn aside and dust the screen only then', () => {
    const { film, extras } = planOf('printroom');
    expect(cleanerHands(DRAWN + 1).R).not.toBe(cleanerHands(0).R);
    expect(cleanerHands(DROPPED + 0.1).R).toBe(cleanerHands(0).R);
    expect(cleanerHands((DUSTED[0] + DUSTED[1]) / 2).L.rubs).toBeDefined();
    // within her arm's reach
    expect(screenOf(RACERS[4]).distanceTo(CLEANER.clone().setY(27))).toBeLessThan(16);
    expect(extras).toHaveLength(4);
    expect(film!.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(PRINTROOM_SECONDS, 6);
    const head = inPrintroom(CLEANER).setY(inPrintroom(CLEANER).y + 31);
    for (const { from } of film!) expect(from.distanceTo(head)).toBeGreaterThan(14);
  });
});
