import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { ARENAS, FIGHT_WORLDS, PLACES, RACE_WORLDS, RING_LAYER, RING_SHEET } from './arenas';
import { Landmarks, ringShare, signLight } from './landmarks';
import { plumeDensity, VENTS } from './enceladus';
import { stubCanvas } from '../test/canvas';
import { longTest } from '../test/timeout';
import type { PlanetMaps } from '../assets';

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
      // an air's weather hangs beside it
      const scenes = landmarks.group.children.filter((child) => child !== landmarks.weather);
      expect(landmarks.group.children.length - scenes.length, arena.id).toBe(arena.layout.air ? 1 : 0);
      expect(scenes, arena.id).toHaveLength(1);
      const scene = scenes[0];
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

  it('hangs the thunderstorms in the arenas with an air, and takes them away with it', () => {
    const at = (id: string) => landmarks.show(ARENAS.find((arena) => arena.id === id)!);
    at('giant');
    const eye = new THREE.Vector3(0, -40000, 0);
    landmarks.lightning.begin(1, eye, new THREE.Vector3(1, 0, 0), true);
    landmarks.lightning.update(1, eye, new THREE.Vector3(1, 0, 0));
    expect(landmarks.lightning.mesh.visible).toBe(true);
    expect(landmarks.veils.mesh.visible).toBe(true);
    at('belt');
    expect(landmarks.lightning.mesh.visible).toBe(false);
    expect(landmarks.veils.mesh.visible).toBe(false);
    expect(landmarks.lightning.update(400, eye, new THREE.Vector3(1, 0, 0))).toBe(false);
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
