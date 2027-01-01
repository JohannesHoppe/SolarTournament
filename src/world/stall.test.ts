import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { planOf } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { ASKS, CONTENT, dealerHands, filedTo, filing, galleryLight, PRICE, RESUMED, SHADED, SHAKES, stall, STALL_EYES, STALL_SECONDS, STALL_SPOTS, inStall, STOPPED } from './stall';

describe('the scene chapter 3 begins with', () => {
  beforeAll(stubCanvas);
  afterAll(() => vi.unstubAllGlobals());

  it('takes the digits off until somebody stands in the light, and no more of it before the price is asked', () => {
    expect([filing(1), filing(STOPPED + 0.1), filing(PRICE), filing(RESUMED + 0.1)]).toEqual([true, false, false, true]);
    expect(filedTo(STOPPED)).toBeGreaterThan(filedTo(0) + 3);
    expect(filedTo(PRICE)).toBe(filedTo(STOPPED));
    expect(filedTo(STALL_SECONDS)).toBeGreaterThan(filedTo(PRICE));
    // the word itself, from x 1 on, stays
    expect(filedTo(STALL_SECONDS)).toBeLessThan(1);
    expect([galleryLight(SHADED), galleryLight(STOPPED) < 0.2]).toEqual([1, true]);
    expect(dealerHands(1).R.draws).toBeDefined();
    expect(dealerHands(ASKS).R.draws).toBeUndefined();
  });

  it('draws the bright strokes as far as the file has come', () => {
    const play = stall().userData.play as (t: number) => void;
    const drawn = () => {
      let count = 0;
      stall().traverse((part) => part instanceof THREE.Mesh && part.geometry.drawRange.count !== Infinity && (count = part.geometry.drawRange.count));
      return count;
    };
    play(0);
    const before = drawn();
    expect(before).toBeGreaterThan(0);
    play(STOPPED);
    expect(drawn()).toBeGreaterThan(before);
  });

  it('has the officer ask, the dealer look at him and shake his head before the officer is content', () => {
    const { film, acts, people } = planOf('stall');
    const [dealer] = acts!;
    const side = (t: number) => dealer.gaze(t).x - inStall(STALL_SPOTS.officer).x;
    expect(side(ASKS + 1)).toBe(0);
    const swings = Array.from({ length: 34 }, (_, k) => side(SHAKES + k * 0.05));
    expect(Math.max(...swings)).toBeGreaterThan(8);
    expect(Math.min(...swings)).toBeLessThan(-8);
    expect(side(CONTENT)).toBe(0);
    expect(film!.reduce((sum, { seconds }) => sum + seconds, 0)).toBeCloseTo(STALL_SECONDS, 6);
    // no camera so near a head that it cuts it open
    for (const { at } of people) {
      const head = at.clone().setY(at.y + STALL_EYES);
      for (const shot of film!) for (let share = 0; share <= 1; share += 0.05) expect(shot.from.clone().lerp(shot.to ?? shot.from, share).distanceTo(head)).toBeGreaterThan(14);
    }
  });
});
