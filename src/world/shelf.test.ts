import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CARDS } from '../campaign/prints';
import { stubCanvas } from '../test/canvas';
import { shelf, showShelf } from './shelf';

/** The galley's shelf (world/shelf): what of the campaign it shows. */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

const none = { done: [], tags: [], album: [], lastWords: [] };
/** The groups on the shelf a showing hides or shows: the mementos, then the logbook and the album. */
const groups = () => shelf().children.filter((child) => child instanceof THREE.Group);
const shown = () => groups().map((group) => group.visible);

describe("the galley's shelf", () => {
  it('stands empty at the start, each thing there once the campaign keeps it', () => {
    showShelf(none);
    expect(shown().some(Boolean)).toBe(false);
    showShelf({ ...none, done: ['hollowJack'] });
    expect(shown().filter(Boolean)).toHaveLength(1);
    showShelf({ ...none, lastWords: ['Is that the brake?'] });
    expect(shown().slice(-2)).toEqual([true, false]);
    showShelf({ ...none, album: CARDS });
    expect(shown().slice(-2)).toEqual([false, true]);
  });

  it('hangs the books clear of each other, of the boards and of what stands under them', () => {
    showShelf({ done: ['trialCarrier'], tags: [], album: CARDS.slice(0, 3), lastWords: ['I can explain.'] });
    const [logbook, album] = groups().slice(-2).map((group) => new THREE.Box3().setFromObject(group));
    const shard = new THREE.Box3().setFromObject(groups().slice(0, -2).find((group) => group.visible)!);
    expect(logbook.intersectsBox(album)).toBe(false);
    for (const book of [logbook, album]) {
      expect(book.intersectsBox(shard)).toBe(false);
      expect(book.max.y).toBeLessThan(24.5);
      expect(book.min.y).toBeGreaterThan(11);
    }
  });
});
