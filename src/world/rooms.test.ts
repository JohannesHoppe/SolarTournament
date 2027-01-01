import * as THREE from 'three';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { office, EYE } from './office';
import { lampSway } from './tubelamp';
import { galley, GALLEY_EYE } from './galley';
import { hall, HALL_EYE, QUARTET } from './hall';
import { hearth, HEARTH_EYE } from './hearth';
import { restaurant, SEATED_EYE } from './restaurant';
import { WREN_EYE, wrenCabin } from './wren';
import { digCave, gullet, GULLET_EYE } from './gullet';
import { party, PARTY_EYE } from './party';
import { PRINT_EYE, printpoint } from './printpoint';
import { WARM_EYE, warmHands } from './warmhands';
import { COUCH_EYE, couches, SLEEPERS } from './couches';
import { CLAMP_AT, cruiser, GLINT, rimLit } from './cruiser';
import { touchHull } from './boxes';
import { SHIP_RADIUS } from '../test/pilot';
import { planOf, type SceneName } from '../campaign/scenes';
import { stubCanvas } from '../test/canvas';
import { heldGlint } from '../view/skylight';
import { cos, sin } from '../detmath';

/**
 * The sets of the scenes in person, as built (world/office, galley, hall, gullet): everyone the
 * plan puts in a room (see campaign/scenes) stands on the set's floor, and the clone's eye is at
 * its height above the floor it stands on, nothing of the set inside the clone.
 */

beforeAll(stubCanvas);
afterAll(() => vi.unstubAllGlobals());

/** A person's height (units, 1.8 m) and the room round the clone's middle that nothing of a set may take (units, 25 cm). */
const HEIGHT = 36;
const GIRTH = 5;
/**
 * A person's figure as a box round where they stand: 0.3 m to every side of the feet's middle
 * (Rask's belly and a turned figure's shoulders inside it), from 7.5 cm over the floor they stand
 * on (a carpet, a patch welded on the floor and the boots' soles under it) up to the head.
 */
const REACH = 6;
const SOLE = 1.5;

const ray = new THREE.Raycaster();
const down = new THREE.Vector3(0, -1, 0);

/** The set's drawn meshes as the raycaster meets them, the colliders, the glows and what somebody wears left out. */
function solidOf(set: THREE.Object3D): THREE.Object3D[] {
  set.updateMatrixWorld(true);
  const meshes: THREE.Object3D[] = [];
  set.traverse((o) => {
    if (!(o instanceof THREE.Mesh) || o.userData.collider || o.userData.worn || !o.visible) return;
    const material = o.material as THREE.Material;
    // light (a lamp's glow, a sign's neon, smoke) is nothing to stand in
    if (material.transparent || material.blending === THREE.AdditiveBlending) return;
    meshes.push(o);
  });
  return meshes;
}

/** How far below `from` the drawn surfaces lie (units), nearest first. */
function surfacesBelow(meshes: THREE.Object3D[], from: THREE.Vector3): number[] {
  ray.set(from, down);
  ray.far = 400;
  return ray.intersectObjects(meshes, false).map((hit) => hit.distance);
}

/** The nearest drawn surface across from a point at its height, in 16 directions (units). */
function clearance(meshes: THREE.Object3D[], at: THREE.Vector3): number {
  let nearest = Infinity;
  for (let k = 0; k < 16; k++) {
    const a = (k / 16) * Math.PI * 2;
    ray.set(at, new THREE.Vector3(cos(a), 0, sin(a)));
    ray.far = 100;
    const hit = ray.intersectObjects(meshes, false)[0];
    if (hit) nearest = Math.min(nearest, hit.distance);
  }
  return nearest;
}

/** Every triangle of the drawn meshes, in the world. */
function trianglesOf(meshes: THREE.Object3D[]): THREE.Triangle[] {
  const triangles: THREE.Triangle[] = [];
  for (const mesh of meshes as THREE.Mesh[]) {
    const position = mesh.geometry.attributes.position;
    // a mesh with nothing to draw (the galley's spark clock, world/clutter) has no triangles
    if (!position) continue;
    const index = mesh.geometry.index;
    const count = index ? index.count : position.count;
    const corner = (k: number) => new THREE.Vector3().fromBufferAttribute(position, index ? index.getX(k) : k).applyMatrix4(mesh.matrixWorld);
    for (let k = 0; k + 2 < count; k += 3) triangles.push(new THREE.Triangle(corner(k), corner(k + 1), corner(k + 2)));
  }
  return triangles;
}

const SETS: Record<string, { build: () => THREE.Object3D; scenes: SceneName[]; eye: number; lying?: boolean }> = {
  // the Host's own eyes on its couch, its back raised: the pillow under them, not the deck
  couches: { build: couches, scenes: ['couch'], eye: COUCH_EYE, lying: true },
  office: { build: office, scenes: ['office'], eye: EYE },
  galley: { build: galley, scenes: ['galley', 'visit', 'sponsor', 'file'], eye: GALLEY_EYE },
  hall: { build: hall, scenes: ['ballroom'], eye: HALL_EYE },
  gullet: { build: gullet, scenes: ['gullet'], eye: GULLET_EYE },
  hands: { build: warmHands, scenes: ['hands'], eye: WARM_EYE },
  party: { build: party, scenes: ['party'], eye: PARTY_EYE },
  printpoint: { build: printpoint, scenes: ['printpoint'], eye: PRINT_EYE },
  table: { build: restaurant, scenes: ['table'], eye: SEATED_EYE },
  wren: { build: wrenCabin, scenes: ['wren'], eye: WREN_EYE },
  hearth: { build: hearth, scenes: ['hearth'], eye: HEARTH_EYE },
};

describe('the Ballroom’s gala', () => {
  const extras = planOf('ballroom').extras ?? [];
  const PLAYERS = ['violin', 'second', 'viola', 'cello'];

  it('stands every guest, waiter and dancer clear of the tables, the chairs and the dais, and nobody on another', () => {
    const triangles = trianglesOf(solidOf(hall()));
    const figure = new THREE.Box3();
    const standing = extras.filter(({ figure: name }) => !PLAYERS.includes(name));
    for (const { figure: name, at } of standing) {
      figure.min.set(at.x - REACH, at.y + SOLE, at.z - REACH);
      figure.max.set(at.x + REACH, at.y + HEIGHT, at.z + REACH);
      expect(triangles.some((triangle) => figure.intersectsTriangle(triangle)), `${name} at ${at.toArray().map(Math.round)}`).toBe(false);
    }
    for (let i = 0; i < standing.length; i++)
      for (let j = i + 1; j < standing.length; j++) expect(standing[i].at.distanceTo(standing[j].at), `${standing[i].figure} and ${standing[j].figure}`).toBeGreaterThan(REACH * 1.9);
  });

  it('seats the quartet on its own chairs, and keeps the clone’s view of the President and Quill clear', () => {
    const { people, eye } = planOf('ballroom');
    const players = extras.filter(({ figure }) => PLAYERS.includes(figure));
    expect(players.map(({ figure }) => figure)).toEqual(PLAYERS);
    const meshes = solidOf(hall());
    players.forEach(({ figure, at }, k) => {
      // a chair's cushion under the player's middle, as high as the player sits
      const below = surfacesBelow(meshes, at.clone().setY(at.y + HEIGHT));
      expect(below[0], figure).toBeCloseTo(HEIGHT - QUARTET[k].seat, 0);
    });
    const sight = new THREE.Line3();
    const near = new THREE.Vector3();
    for (const { who, at } of people) {
      sight.set(eye, at.clone().setY(at.y + HEIGHT * 0.9));
      for (const { figure, at: there } of extras) {
        sight.closestPointToPoint(there.clone().setY(eye.y), true, near);
        expect(near.setY(there.y).distanceTo(there), `${figure} before ${who}`).toBeGreaterThan(REACH);
      }
    }
  });

  it('fills the hall: some eighty guests in groups and round the dais, couples dancing, a quartet, waiters, no two of one figure side by side', () => {
    const guests = extras.filter(({ tint, motion, figure }) => tint !== undefined && !motion && !PLAYERS.includes(figure));
    expect(guests.length).toBeGreaterThanOrEqual(65);
    expect(guests.length).toBeLessThanOrEqual(90);
    expect(extras.filter(({ motion }) => motion).length).toBe(8);
    expect(extras.filter(({ figure }) => figure.startsWith('wait')).length).toBeGreaterThanOrEqual(4);
    for (const guest of guests) {
      const nearest = guests.filter((other) => other !== guest).reduce((a, b) => (a.at.distanceTo(guest.at) < b.at.distanceTo(guest.at) ? a : b));
      expect(nearest.figure === guest.figure && nearest.tint === guest.tint, guest.figure).toBe(false);
      expect(nearest.figure, `${guest.figure} beside its twin`).not.toBe(guest.figure);
    }
  });
});

describe('the sets of the scenes in person', () => {
  for (const [name, { build, scenes, eye: eyeHeight, lying }] of Object.entries(SETS)) {
    it(`${name}: everyone stands on its floor, the clone free and its eye at its height above it`, () => {
      const meshes = solidOf(build());
      expect(meshes.length).toBeGreaterThan(3);
      for (const scene of scenes) {
        const { people, eye } = planOf(scene);
        if (lying) {
          // the Host lies on its couch: its eyes over the pillow, a hand's breadth clear of it
          const below = surfacesBelow(meshes, eye)[0];
          expect(below, `${scene}: eye`).toBeGreaterThan(2);
          expect(below, `${scene}: eye`).toBeLessThan(12);
        } else {
          // the eye: its floor right under it, at the eye's height (the Ballroom's carpet a few centimeters proud of it)
          expect(Math.abs(surfacesBelow(meshes, eye)[0] - eyeHeight), `${scene}: eye`).toBeLessThan(1);
          const body = eye.clone().setY(eye.y - eyeHeight / 2);
          expect(clearance(meshes, body), `${scene}: clone`).toBeGreaterThan(GIRTH);
        }
        for (const { who, at } of people) {
          // a floor under the feet, at the feet's height: nobody hovers or sinks in
          const below = surfacesBelow(meshes, at.clone().setY(at.y + HEIGHT));
          expect(below.some((distance) => Math.abs(distance - HEIGHT) < 1), `${scene}: ${who}`).toBe(true);
        }
      }
    });

    it(`${name}: the silent ones stand, sit or lie on something of the set (a floor, a carpet, a stool's seat)`, () => {
      const meshes = solidOf(build());
      for (const scene of scenes) {
        const { extras = [], people } = planOf(scene);
        for (const { figure, at } of [...extras, ...people.filter(({ seated }) => seated).map(({ who, at }) => ({ figure: who, at }))]) {
          const below = surfacesBelow(meshes, at.clone().setY(at.y + HEIGHT));
          expect(below.some((distance) => Math.abs(distance - HEIGHT) < 1), `${scene}: ${figure}`).toBe(true);
        }
      }
    });

    it(`${name}: nobody's figure stands in the set's furniture (desk, chairs, table, benches, counter, steps)`, () => {
      const triangles = trianglesOf(solidOf(build()));
      const figure = new THREE.Box3();
      for (const scene of scenes) {
        for (const { who, at } of planOf(scene).people.filter(({ seated }) => !seated)) {
          figure.min.set(at.x - REACH, at.y + SOLE, at.z - REACH);
          figure.max.set(at.x + REACH, at.y + HEIGHT, at.z + REACH);
          const struck = triangles.find((triangle) => figure.intersectsTriangle(triangle));
          expect(struck && [struck.a, struck.b, struck.c].map((p) => p.clone().sub(at).round().toArray()), `${scene}: ${who}`).toBeUndefined();
        }
      }
    });

    it(`${name}: lit by its own lamps, inside the room, one of them throwing shadows first; the surfaces its contact shadows lie on named`, () => {
      const set = build();
      const room = new THREE.Box3().setFromObject(set);
      const spots: THREE.SpotLight[] = [];
      set.traverse((part) => (part as THREE.SpotLight).isSpotLight && spots.push(part as THREE.SpotLight));
      expect(spots.length).toBeGreaterThan(0);
      for (const spot of spots) {
        expect(room.containsPoint(spot.getWorldPosition(new THREE.Vector3())), `${name}: lamp`).toBe(true);
        // its cone points down into the room
        expect(spot.target.position.y).toBeLessThan(spot.position.y);
      }
      expect((set.userData.surfaces as unknown[]).length).toBeGreaterThan(0);
    });
  }
});

describe('the Host deck', () => {
  it('lays a Host on its back on every pad but couch 14, each under its shut lid of glass, the Host’s own lid standing open', () => {
    const set = couches();
    expect(SLEEPERS).toHaveLength(9);
    let glass: THREE.Mesh | undefined;
    set.traverse((part) => {
      if ((part as THREE.Mesh).isMesh && (part as THREE.Mesh).material instanceof THREE.MeshPhysicalMaterial && ((part as THREE.Mesh).material as THREE.Material).transparent) glass ??= part as THREE.Mesh;
    });
    const meshes = solidOf(set);
    for (const { at } of SLEEPERS) {
      const p = set.localToWorld(at.clone());
      // the pad a body's sink under its hips, the lid's glass over its chest
      expect(surfacesBelow(meshes, p.clone().setY(p.y + HEIGHT)).some((d) => Math.abs(d - (HEIGHT - 0.6)) < 0.2)).toBe(true);
      ray.set(p.clone().setY(p.y + 3), new THREE.Vector3(0, 1, 0));
      ray.far = 20;
      expect(ray.intersectObject(glass!, false).length, `${at.toArray()}`).toBeGreaterThan(0);
    }
  });
});

describe('the Ministry’s cruiser at the Ninth', () => {
  it('lights its paint from below with the disk’s warm light, the sun’s glint on it held, the hook keeping the haze', () => {
    const material = rimLit(new THREE.MeshStandardMaterial());
    const shader = { uniforms: {} as Record<string, THREE.IUniform>, fragmentShader: '#include <common>\n#include <emissivemap_fragment>\n#include <lights_fragment_end>', vertexShader: '' };
    material.onBeforeCompile(shader as unknown as THREE.WebGLProgramParametersWithUniforms, {} as THREE.WebGLRenderer);
    expect(shader.fragmentShader).toContain('rimColor');
    expect(shader.fragmentShader).toContain(heldGlint(GLINT));
    expect(shader.uniforms.rimTowards.value.y).toBeLessThan(0);
    expect(shader.uniforms.fogColor).toBeDefined();
    // a material lit otherwise is a program of its own
    expect(rimLit(new THREE.MeshStandardMaterial()).customProgramCacheKey()).toBe(material.customProgramCacheKey());
    expect(rimLit(new THREE.MeshStandardMaterial(), 0.3, 0.2).customProgramCacheKey()).not.toBe(material.customProgramCacheKey());
  });

  it('holds a fighter between the arms of each flank’s cradle without touching them, and its hull is solid all round them', () => {
    const { root, boxes } = cruiser();
    expect(root.children.length).toBeGreaterThan(4);
    const pose = { position: new THREE.Vector3(), quaternion: new THREE.Quaternion() };
    const normal = new THREE.Vector3();
    for (const side of [-1, 1]) {
      const seat = CLAMP_AT.clone().setZ(side * CLAMP_AT.z);
      expect(touchHull(boxes, pose, seat.clone(), SHIP_RADIUS, normal), `cradle ${side}`).toBe(false);
      // flown in from outside, straight at the seat, nothing in the way
      for (let out = 0; out <= 4000; out += 200) expect(touchHull(boxes, pose, seat.clone().setZ(seat.z + side * out), SHIP_RADIUS, normal), `${side}: ${out}`).toBe(false);
    }
    // the hull itself, its middle, is solid
    expect(touchHull(boxes, pose, new THREE.Vector3(), SHIP_RADIUS, normal)).toBe(true);
  });
});

describe('Rask’s lamp in the draft', () => {
  it('is never at rest and never swings far, its light hanging in it', () => {
    let widest = 0;
    let last = lampSway(0).lean;
    let moved = Infinity;
    for (let t = 1; t < 300; t++) {
      const { lean, along, turn } = lampSway(t);
      widest = Math.max(widest, Math.abs(lean), Math.abs(along), Math.abs(turn));
      moved = Math.min(moved, Math.abs(lean - last) + Math.abs(turn));
      last = lean;
    }
    expect(widest).toBeGreaterThan(0.03);
    expect(widest).toBeLessThan(0.08);
    expect(moved).toBeGreaterThan(0);
    const room = office();
    const spot = room.getObjectsByProperty('isSpotLight', true).find((light) => light.parent !== room) as THREE.SpotLight;
    const at = () => (room.updateMatrixWorld(true), new THREE.Vector3().setFromMatrixPosition(spot.matrixWorld));
    const before = at();
    room.userData.animate(3);
    const off = at().distanceTo(before);
    expect(off).toBeGreaterThan(0.05);
    expect(off).toBeLessThan(2);
  });
});

describe('Kesh’s cave', () => {
  it('opens the wall opposite the counter once it is dug: seen into from the bar, a clear floor in it', () => {
    const root = gullet();
    root.updateMatrixWorld(true);
    // from the middle of the bar towards the wall, at the eyes' height
    const from = root.localToWorld(new THREE.Vector3(100, 34, 8));
    const wallAhead = () => {
      const shown: THREE.Object3D[] = [];
      root.traverseVisible((object) => void (object instanceof THREE.Mesh && shown.push(object)));
      return new THREE.Raycaster(from, new THREE.Vector3(1, 0, 0)).intersectObjects(shown, false)[0].distance;
    };
    digCave(false);
    expect(wallAhead()).toBeLessThan(50);
    digCave(true);
    expect(wallAhead()).toBeGreaterThan(120);
    digCave(false);
  });
});
