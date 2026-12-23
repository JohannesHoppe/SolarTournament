import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import type { HullBox } from './boxes';
import { macroUv, patchedPlating, PLATING_TILE } from './boneyard';
import { boxUv, industrialSurface, surfaced } from '../view/surfaces';
import { Clutter, deadRat } from './clutter';
import { setFromAxisAngle } from '../detthree';

/**
 * The PAAA 01's bridge tower (docs/campaign/STORY.md, chapter 14, The Memorial): torn off the
 * bow when the world ship broke, drifting in the gap before the bow's torn end. A tall shaft of
 * the world ship's plating, DECKS rooms high, its bottom open where it tore, each deck's floor
 * with a hatch to the one above (the hatches on alternate sides, so a ship climbing it weaves),
 * the bridge on top, where the log is kept. Dim red emergency lamps on every deck, the log's
 * console still glowing up there, and the crew's rats floating dead round the hatches, whole. Built in its own frame (the shaft's open bottom at its middle
 * at the origin, y up), solid as boxes (see world/boxes), set out by a mission as a hull of the
 * convoy (see Markers.iceTugAt).
 */

/** The shaft's half width inside (units, 70 m), a deck's height (units, 80 m), and the decks. */
export const TOWER_HALF = 1400;
export const DECK_HEIGHT = 1600;
export const DECKS = 4;
/** A hatch's half width (units, 30 m a side), its middle this far off the shaft's axis along x, on alternate sides. */
export const HATCH_HALF = 600;
const HATCH_OFF = 700;
/** The plating's thickness (units, 2 m). */
const WALL = 40;

/** The hatches in the tower's frame, in the order a ship climbs them: each deck's floor but the lowest, a hatch's middle on it. */
export const HATCHES: readonly THREE.Vector3[] = Array.from({ length: DECKS - 1 }, (_, k) => new THREE.Vector3(k % 2 ? -HATCH_OFF : HATCH_OFF, (k + 1) * DECK_HEIGHT, 0));
/** The log on the bridge, the top deck's middle, in the tower's frame. */
export const LOG = new THREE.Vector3(0, (DECKS - 0.5) * DECK_HEIGHT, 0);

const PAINT = { key: 'bridgetower', seed: 14030, tint: 0x8d9197, texts: ['PAAA 01', 'DECK', 'BRIDGE', 'NO ENTRY', 'UNITED EARTH'] } as const;

let built: { root: THREE.Group; boxes: readonly HullBox[] } | null = null;

/** The tower, built once: its meshes and the boxes it collides as. */
export function bridgeTower(): { root: THREE.Group; boxes: readonly HullBox[] } {
  if (built) return built;
  const r = new Randomizer(PAINT.seed);
  const root = new THREE.Group();
  const boxes: HullBox[] = [];
  const parts: THREE.BufferGeometry[] = [];
  const box = (x: number, y: number, z: number, hx: number, hy: number, hz: number) => {
    boxes.push({ center: new THREE.Vector3(x, y, z), half: new THREE.Vector3(hx, hy, hz), turn: new THREE.Quaternion() });
    parts.push(boxUv(new THREE.BoxGeometry(hx * 2, hy * 2, hz * 2).translate(x, y, z).toNonIndexed(), PLATING_TILE));
  };
  const height = DECKS * DECK_HEIGHT;
  const outer = TOWER_HALF + WALL;
  // the four walls, full height, and the roof over the bridge
  box(-TOWER_HALF - WALL / 2, height / 2, 0, WALL / 2, height / 2, outer);
  box(TOWER_HALF + WALL / 2, height / 2, 0, WALL / 2, height / 2, outer);
  box(0, height / 2, -TOWER_HALF - WALL / 2, TOWER_HALF, height / 2, WALL / 2);
  box(0, height / 2, TOWER_HALF + WALL / 2, TOWER_HALF, height / 2, WALL / 2);
  box(0, height + WALL / 2, 0, outer, WALL / 2, outer);
  // each deck's floor round its hatch: the strips on either side of it along x, and before and behind it
  for (const hatch of HATCHES) {
    const y = hatch.y;
    const left = hatch.x - HATCH_HALF;
    const right = hatch.x + HATCH_HALF;
    box((-TOWER_HALF + left) / 2, y, 0, (left + TOWER_HALF) / 2, WALL / 2, TOWER_HALF);
    box((right + TOWER_HALF) / 2, y, 0, (TOWER_HALF - right) / 2, WALL / 2, TOWER_HALF);
    box(hatch.x, y, (-TOWER_HALF - HATCH_HALF) / 2, HATCH_HALF, WALL / 2, (TOWER_HALF - HATCH_HALF) / 2);
    box(hatch.x, y, (TOWER_HALF + HATCH_HALF) / 2, HATCH_HALF, WALL / 2, (TOWER_HALF - HATCH_HALF) / 2);
  }
  root.add(new THREE.Mesh(macroUv(mergeGeometries(parts), r.range(0, 1)), patchedPlating(PAINT.key, PAINT)));

  // outside it reads as the ship's bridge: a belt of steel at every deck, ribs up its walls, and
  // rows of windows, dark since the power failed, a few on the emergency circuit still lit
  const ribs: THREE.BufferGeometry[] = [];
  const dark: THREE.BufferGeometry[] = [];
  const awake: THREE.BufferGeometry[] = [];
  for (let wall = 0; wall < 4; wall++) {
    const turn = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), (wall * Math.PI) / 2);
    const on = (list: THREE.BufferGeometry[], w: number, h: number, d: number, x: number, y: number) => list.push(new THREE.BoxGeometry(w, h, d).translate(x, y, outer + d / 2).applyQuaternion(turn).toNonIndexed());
    for (let deck = 0; deck <= DECKS; deck++) on(ribs, outer * 2 + 50, 70, 25, 0, Math.min(height, deck * DECK_HEIGHT + 35));
    for (let k = -4; k <= 4; k++) on(ribs, 36, height, 16, (k * outer) / 4, height / 2);
    for (let deck = 0; deck < DECKS; deck++) {
      const bridge = deck === DECKS - 1;
      const cabins = [Math.floor(r.range(-10, 4)), Math.floor(r.range(-10, 4))];
      for (const row of bridge ? [0.62] : [0.68]) {
        for (let k = -11.5; k <= 11.5; k++) {
          // a band round the bridge, below it only where cabins lie; none behind a rib
          if (!bridge && !cabins.some((from) => k > from && k < from + 6)) continue;
          if (Math.abs((k * 112) / (outer / 4) - Math.round((k * 112) / (outer / 4))) < 0.13) continue;
          const lit = r.nextFloat() < (bridge ? 0.12 : 0.05);
          on(lit ? awake : dark, bridge ? 96 : 60, bridge ? 150 : 64, 6, k * 112, (deck + row) * DECK_HEIGHT);
        }
      }
    }
  }
  // the bridge's wings, reaching out over the hull's flanks as they once did, glazed all round,
  // each held by two braces; pipes up the shaft; and at its foot the plating torn off in strips
  const wings: THREE.BufferGeometry[] = [];
  const wingY = (DECKS - 0.42) * DECK_HEIGHT;
  for (const side of [-1, 1]) {
    const middle = side * (outer + 650);
    boxes.push({ center: new THREE.Vector3(middle, wingY, 0), half: new THREE.Vector3(650, 330, 850), turn: new THREE.Quaternion() });
    wings.push(new THREE.BoxGeometry(1300, 660, 1700).translate(middle, wingY, 0).toNonIndexed());
    ribs.push(...[-1, 1].map((up) => new THREE.BoxGeometry(1330, 50, 1760).translate(middle, wingY + up * 330, 0).toNonIndexed()));
    for (const z of [-1, 1]) {
      for (let k = -5; k <= 5; k++) dark.push(new THREE.BoxGeometry(100, 170, 8).translate(middle + k * 114, wingY + 40, z * 852).toNonIndexed());
      ribs.push(new THREE.BoxGeometry(60, 1500, 60).applyQuaternion(setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 0, 1), -side * 0.72)).translate(side * (outer + 480), wingY - 850, z * 600).toNonIndexed());
    }
    for (let k = -7; k <= 7; k++) (r.nextFloat() < 0.15 ? awake : dark).push(new THREE.BoxGeometry(8, 170, 96).translate(middle + side * 652, wingY + 40, k * 110).toNonIndexed());
    for (const z of [-520, -380, 700]) ribs.push(new THREE.CylinderGeometry(45, 45, height * 0.82, 10).translate(side * (outer + 50), height * 0.41, z).toNonIndexed());
  }
  root.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries(wings), PLATING_TILE), r.range(0, 1)), patchedPlating(PAINT.key, PAINT)));
  for (let wall = 0; wall < 4; wall++) {
    const turn = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), (wall * Math.PI) / 2);
    for (let x = -outer; x < outer - 60; ) {
      const wide = r.range(90, 260);
      const long = r.range(120, 620);
      // bent out where the tower was ripped off, each strip its own way
      const bent = setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(1, 0, 0), r.range(-0.25, 0.75));
      const strip = new THREE.BoxGeometry(wide, long, 14).translate(0, -long / 2, 0).applyQuaternion(bent).translate(Math.min(x + wide / 2, outer - wide / 2), 20, outer - 20);
      ribs.push(strip.applyQuaternion(turn).toNonIndexed());
      x += wide * r.range(1, 1.5);
    }
  }
  const steel = industrialSurface(14031);
  root.add(new THREE.Mesh(boxUv(mergeGeometries(ribs), 400), new THREE.MeshStandardMaterial({ ...surfaced(steel, 1), color: 0x6d7076 })));
  root.add(new THREE.Mesh(mergeGeometries(dark), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.12, metalness: 0.4 })));
  root.add(new THREE.Mesh(mergeGeometries(awake), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.2).multiplyScalar(0.9), toneMapped: false })));

  // dim red emergency lamps on every deck's walls, and the log's console glowing on the bridge
  const lamps: THREE.BufferGeometry[] = [];
  for (let deck = 0; deck < DECKS; deck++) {
    const y = deck * DECK_HEIGHT + DECK_HEIGHT * 0.8;
    for (const side of [-1, 1]) lamps.push(new THREE.BoxGeometry(12, 30, 60).translate(side * (TOWER_HALF - 8), y, r.range(-800, 800)).toNonIndexed());
  }
  root.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.1, 0.06).multiplyScalar(2.5), toneMapped: false })));
  // each hatch framed by the amber strip lights that still run on the emergency circuit, so it is found in the dark
  const strips: THREE.BufferGeometry[] = [];
  for (const hatch of HATCHES) {
    for (const side of [-1, 1]) {
      strips.push(new THREE.BoxGeometry(8, WALL + 4, HATCH_HALF * 2).translate(hatch.x + side * HATCH_HALF, hatch.y, hatch.z).toNonIndexed());
      strips.push(new THREE.BoxGeometry(HATCH_HALF * 2, WALL + 4, 8).translate(hatch.x, hatch.y, hatch.z + side * HATCH_HALF).toNonIndexed());
    }
  }
  root.add(new THREE.Mesh(mergeGeometries(strips), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.6, 0.12).multiplyScalar(2), toneMapped: false })));
  const log = new THREE.Mesh(new THREE.BoxGeometry(160, 50, 60).translate(LOG.x, (DECKS - 1) * DECK_HEIGHT + 25 + WALL / 2, LOG.z - 400), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.57, 1).multiplyScalar(2), toneMapped: false }));
  root.add(log);
  for (let deck = 0; deck < DECKS; deck++) {
    const light = new THREE.PointLight(deck === DECKS - 1 ? 0x6f9fff : 0xff3a20, 1.2, DECK_HEIGHT * 1.5, 0);
    light.position.set(0, deck * DECK_HEIGHT + DECK_HEIGHT * 0.7, 0);
    root.add(light);
  }
  // the crew's rats, dead where the air left the decks: they float whole, uneaten, round the hatches
  // a ship climbs through (README, "Rats": floating rats, turn back)
  const turn = new THREE.Quaternion();
  const axis = new THREE.Vector3();
  const at = new THREE.Vector3();
  const one = new THREE.Vector3(1, 1, 1);
  const matrices = Array.from({ length: TOWER_RATS }, (_, i) => {
    const hatch = HATCHES[i % HATCHES.length];
    at.set(hatch.x + r.range(-RAT_SPREAD, RAT_SPREAD), hatch.y + r.range(-RAT_SPREAD, RAT_SPREAD) * 0.6, r.range(-RAT_SPREAD, RAT_SPREAD));
    axis.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
    return new THREE.Matrix4().compose(at, setFromAxisAngle(turn, axis, r.range(0, 2 * Math.PI)), one);
  });
  // the rooms' dead rat (see world/clutter), each of its materials one draw call for all of them
  const rat = new Clutter();
  deadRat(rat, new THREE.Vector3(), 0);
  const ratParts = new THREE.Group();
  rat.build(ratParts);
  for (const part of ratParts.children as THREE.Mesh[]) {
    const mesh = new THREE.InstancedMesh(part.geometry, part.material, TOWER_RATS);
    matrices.forEach((matrix, i) => mesh.setMatrixAt(i, matrix));
    mesh.computeBoundingSphere();
    root.add(mesh);
  }
  built = { root, boxes };
  return built;
}

/** The dead rats adrift in the tower, and how far round a hatch they drift (units, 20 m across it, 12 m above and below), where a ship climbing the tower passes them. */
const TOWER_RATS = 480;
const RAT_SPREAD = 400;
