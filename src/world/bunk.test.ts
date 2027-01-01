import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { CABIN_THINGS, type CabinThing, SOUVENIRS } from '../campaign/cabin';
import { MEMORY_IDS } from '../campaign/memories';
import { CARDS } from '../campaign/prints';
import { stubCanvas } from '../test/canvas';
import { bunk, BUNK, BUNK_HALF, bunkBox, bunkView, photoSpot, showBunk } from './bunk';
import { showShelf } from './shelf';

/** The Host's own cabin as a room (world/bunk): everything in it inside its walls, clear of each other, and seen from where the eyes go. */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

const THINGS = Object.keys(CABIN_THINGS) as CabinThing[];
const room = new THREE.Box3(new THREE.Vector3(-BUNK_HALF.x, 0, -BUNK_HALF.z), new THREE.Vector3(BUNK_HALF.x, BUNK_HALF.y * 2, BUNK_HALF.z)).translate(BUNK);
const places = [...THINGS.map((thing) => [thing, null] as const), ...MEMORY_IDS.map((id) => ['photos', id] as const), ...Object.keys(SOUVENIRS).map((job) => ['shelf', job] as const)];

describe('the cabin’s room', () => {
  beforeAll(() => {
    bunk();
    showShelf({ done: Object.keys(SOUVENIRS), tags: [1], album: CARDS, lastWords: ['I can explain.'] });
  });

  it('has a souvenir on the shelf for every one that is read about', () => {
    for (const job of Object.keys(SOUVENIRS)) expect(bunkBox('shelf', job).isEmpty(), job).toBe(false);
  });

  it('holds everything within its walls, and the eyes too, looking at the middle of what they went to', () => {
    const roomy = room.clone().expandByScalar(0.5);
    for (const [thing, item] of places) {
      const name = `${thing} ${item}`;
      const around = bunkBox(thing, item);
      expect(roomy.containsBox(around), name).toBe(true);
      const { eye, at } = bunkView(thing, item);
      expect(room.clone().expandByScalar(-1).containsPoint(eye), name).toBe(true);
      expect(eye.distanceTo(at), name).toBeGreaterThan(4);
      if (thing !== 'bed') expect(around.clone().expandByScalar(1).containsPoint(at), name).toBe(true);
    }
  });

  it('hangs the photographs crooked, clear of each other, over the bed and under the ceiling', () => {
    const boxes = MEMORY_IDS.map((id) => bunkBox('photos', id));
    boxes.forEach((one, k) => boxes.slice(k + 1).forEach((other) => expect(one.intersectsBox(other)).toBe(false)));
    for (const id of MEMORY_IDS) expect(Math.abs(photoSpot(id).tilt), id).toBeGreaterThan(0.05);
    const bed = bunkBox('bed');
    for (const one of boxes) expect(one.min.y).toBeGreaterThan(bed.max.y);
  });

  it('keeps the shelf, its books and the tags clear of the desk', () => {
    const laptop = bunkBox('laptop');
    for (const thing of ['logbook', 'album', 'tags'] as const) expect(bunkBox(thing).intersectsBox(laptop), thing).toBe(false);
    expect(bunkBox('album').min.x - BUNK.x).toBeGreaterThan(-29);
    expect(bunkBox('tags').intersectsBox(bunkBox('logbook'))).toBe(false);
  });

  it('hangs a photograph where one is won, its pencilled place where it is missing', () => {
    const seen = () => bunk().children.filter((child) => child.visible).length;
    showBunk([], 0);
    const empty = seen();
    showBunk(['kesh'], 3);
    // a print and its picture for one outline
    expect(seen()).toBe(empty + 1);
    showBunk([], 0);
    expect(seen()).toBe(empty);
  });
});
