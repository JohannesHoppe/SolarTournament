import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ARENAS, FIGHT_WORLDS, PLACES, RACE_WORLDS, RING_LAYER, RING_SHEET } from './arenas';
import { Landmarks, ringShare, signLight } from './landmarks';
import { plumeDensity, VENTS } from './enceladus';
import { stubCanvas } from '../test/canvas';
import { longTest } from '../test/timeout';
import type { PlanetMaps } from '../assets';
import { HAZE_UNIFORMS } from '../view/haze';

describe("the arenas' scenery", () => {
  let landmarks: Landmarks;
  beforeAll(() => {
    stubCanvas();
    // the derelict's dead are fetched as model files: none here, and nothing to wait for
    vi.stubGlobal('Request', class {});
    vi.stubGlobal('fetch', () => new Promise(() => {}));
    const texture = () => new THREE.Texture();
    landmarks = new Landmarks({ maps: new Proxy({}, { get: texture }), ring: texture() } as unknown as PlanetMaps);
  }, longTest(60_000));
  afterAll(() => vi.unstubAllGlobals());

  it("every arena, place and world shows its own scenery, and only that one hangs in the scene; a world fought over its place's", () => {
    const shown = new Set<THREE.Object3D>();
    for (const arena of [...ARENAS, ...PLACES, ...RACE_WORLDS, ...FIGHT_WORLDS]) {
      landmarks.show(arena);
      // the Belt's scenery is its own (see world/belt): nothing here
      if (arena.id === 'belt') {
        expect(landmarks.group.children, arena.id).toHaveLength(0);
        continue;
      }
      expect(landmarks.group.children, arena.id).toHaveLength(1);
      const scene = landmarks.group.children[0];
      if (!arena.scenery) {
        expect(shown.has(scene), `${arena.id} shares another's scenery`).toBe(false);
        shown.add(scene);
      }
    }
    const fought = FIGHT_WORLDS.filter((world) => world.scenery);
    expect(fought.length).toBeGreaterThan(0);
    for (const world of fought) {
      landmarks.show(PLACES.find((place) => place.id === world.scenery)!);
      const place = landmarks.group.children[0];
      landmarks.show(world);
      expect(landmarks.group.children[0], world.id).toBe(place);
    }
  });

  it("what a hull feels of a place's scenery only where it is shown: the plumes at Enceladus, the mist and the dead at the derelict", () => {
    const vent = VENTS[0].clone();
    vent.y += 200;
    const enceladus = PLACES.find((place) => place.id === 'enceladus')!;
    landmarks.show(enceladus);
    expect(landmarks.plumeAt(vent)).toBe(plumeDensity(vent));
    expect(landmarks.plumeAt(vent)).toBeGreaterThan(0);
    landmarks.show(ARENAS.find((arena) => arena.id === 'rings')!);
    expect(landmarks.plumeAt(vent)).toBe(0);
    expect(landmarks.mistAt(new THREE.Vector3())).toBe(0);
    expect(landmarks.meetDead(new THREE.Vector3(), new THREE.Vector3(), 340, 0)).toBe(0);
  });

  it("Jupiter's lightning strikes under the deck now and then, its strokes' flash dying within a second; nothing while the arena is not shown", () => {
    const giant = ARENAS.find((arena) => arena.id === 'giant')!;
    const air = giant.layout.air!;
    landmarks.show(giant);
    const jupiter = landmarks.jupiter;
    // the eye 2 km under the deck
    const eye = air.center.clone().add(new THREE.Vector3(0, air.radius - 40000, 0));
    let strikes = 0;
    let time = 0;
    for (; time < 60; time += 0.1) if (jupiter.update(time, eye, () => 1)) {
      strikes++;
      // a strike lies under the deck, beneath and around the eye
      const depth = air.radius - jupiter.strikePoint.distanceTo(air.center);
      expect(depth).toBeGreaterThanOrEqual(6000 - 1e-6);
      expect(depth).toBeLessThanOrEqual(50000 + 1e-6);
    }
    // one every 1.5 to 8.5 s, by chance: some in a minute, never one a frame
    expect(strikes).toBeGreaterThanOrEqual(5);
    expect(strikes).toBeLessThanOrEqual(41);
    // a strike begun by hand, just after one by chance (the next 1.5 s off at least), flashes at once and its strokes fade within a tenth of a second each
    while (!jupiter.update(time, eye, () => 1)) time += 0.1;
    jupiter.begin(time, eye, eye.clone().setY(eye.y - 10000));
    const flash = HAZE_UNIFORMS.hazeFlash.value;
    jupiter.update(time, eye, () => 1);
    expect(flash.w).toBeCloseTo(0.5, 6);
    jupiter.update(time + 0.45 + 0.4, eye, () => 1);
    expect(flash.w).toBeLessThan(0.5 * 0.01);
    // the arena left: no flash however its weather stood
    jupiter.begin(time + 1, eye, eye.clone().setY(eye.y - 10000));
    jupiter.calm();
    expect(flash.w).toBe(0);
  });
});

/** Both faces of the ring's slab together, as a camera at `height` sees them. */
const total = (height: number) => ringShare(height, -1) + ringShare(height, 1);

describe("the Rings of Saturn's sheet", () => {
  it('shows the whole ring as a disk from afar, on the face across the slab, and nothing on the near face', () => {
    for (const height of [60000, 100000, 1e6]) {
      expect(ringShare(height, -1)).toBe(1);
      expect(ringShare(height, 1)).toBe(0);
      expect(ringShare(-height, 1)).toBe(1);
      expect(ringShare(-height, -1)).toBe(0);
    }
    // the open space above and below the slab stays open on the camera's side
    expect(ringShare(RING_SHEET, 1)).toBe(0);
    expect(ringShare(-RING_SHEET, -1)).toBe(0);
  });

  it('grows see-through towards the layer by the height alone, faint in it but never gone, and never jumps', () => {
    // in the layer a faint veil, never nothing
    for (const height of [0, RING_LAYER / 2, -RING_LAYER]) {
      expect(total(height)).toBeGreaterThan(0.05);
      expect(total(height)).toBeLessThan(0.15);
    }
    let last = total(-80000);
    for (let height = -80000; height <= 80000; height += 10) {
      const now = total(height);
      // smooth, crossing the slab and the plane included
      expect(Math.abs(now - last)).toBeLessThan(1e-3);
      // more of the ring the farther from the plane, the same on either side
      if (height > 0) expect(now).toBeGreaterThanOrEqual(last - 1e-12);
      expect(now).toBeCloseTo(total(-height), 12);
      last = now;
    }
  });
});

describe("the junkyard's stuttering sign", () => {
  it('goes dark on a few frames, and burns steady where motion is to be reduced', () => {
    expect(signLight(0.01, false)).toBeLessThan(1);
    expect(signLight(0.5, false)).toBe(1);
    expect(signLight(0.01, true)).toBe(1);
  });
});
