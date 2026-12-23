import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import type { HullBox } from './boxes';
import { lattice, macroUv, noUv, patchedPlating, PLATING_TILE } from './boneyard';
import { boxUv, industrialSurface, surfaced, wreckInnards } from '../view/surfaces';
import { evenRows, type Face, onFace, quads, sides, skin, type Storey, storeyCorners } from './plates';
import { exp } from '../detmath';
import { paintOn } from './worldship';
import { Clutter, deadRat } from './clutter';
import { CentripetalCurve, setFromAxisAngle } from '../detthree';

/**
 * The PAAA 01's bridge tower (docs/campaign/STORY.md, chapter 14, The Memorial): torn off the
 * bow when the world ship broke, drifting in the gap before the bow's torn end. A tall shaft of
 * the world ship's plating, DECKS rooms high, its bottom open where it tore, each deck's floor
 * with a hatch to the one above (the hatches on alternate sides, so a ship climbing it weaves),
 * the bridge on top, where the log is kept; round it the hull of her
 * bow (see bow). Dim red emergency lamps on every deck, the log's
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

  // outside it is the bow of a ship of space, her decks stacked towards the nose
  root.add(...bow(r, boxes));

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

/**
 * The hull's lines (units, y along the ship's axis over the shaft's open bottom, the nose up): a
 * ship's decks lie across its thrust, so its command section is the hull's bow, the decks stacked
 * towards the nose. A parallel stretch from the tear on, a waist where the tanks lie, the thickest
 * part round the bridge, then the nose drawn in to a blunt edge; the shaft within all of them.
 */
const LINES: readonly Storey[] = [
  { y: 0, wide: 1780, fore: -2350, aft: 2350, nose: 800, heel: 800 },
  { y: 2350, wide: 1820, fore: -2450, aft: 2450, nose: 820, heel: 820 },
  { y: 2480, wide: 1560, fore: -1960, aft: 1960, nose: 440, heel: 440 },
  { y: 3080, wide: 1560, fore: -1960, aft: 1960, nose: 440, heel: 440 },
  { y: 3260, wide: 1900, fore: -2620, aft: 2620, nose: 900, heel: 900 },
  { y: 5150, wide: 1840, fore: -2520, aft: 2520, nose: 880, heel: 880 },
  { y: 6600, wide: 1500, fore: -1950, aft: 1950, nose: 460, heel: 460 },
  { y: 8300, wide: 760, fore: -1250, aft: 1250, nose: 420, heel: 420 },
  { y: 9000, wide: 240, fore: -620, aft: 620, nose: 160, heel: 160 },
];
/** The stretches of LINES by what they are: the one that tore, the waist. */
const TORN = 0;
const WAIST = 2;
/** The bridge's slits: between these heights (units) on the stretch SLIT, on the flanks and on the cut corners beside them. */
const SLIT = 5;
const SLIT_V = [0.12, 0.27] as const;
/** The armor's plates, long side along the ship (20 to 110 m, nearly a meter thick), a strake's width, how much of the paint one shows, and how deep under them the frames lie. */
const ARMOR = { short: 420, long: 2200, gap: 14, lift: 18, bevel: 12 };
const STRAKE = 430;
const ARMOR_TILE = 700;
const BARED = 44;
/** The bulkhead over the tear (units) that closes the hollow between the shaft and the hull. */
const BULKHEAD = 700;

/** A bar of steel `thick` across from `a` to `b`. */
function bar(a: THREE.Vector3, b: THREE.Vector3, thick: number): THREE.BufferGeometry {
  const way = b.clone().sub(a);
  const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), way.clone().normalize());
  return new THREE.BoxGeometry(thick, way.length(), thick).applyQuaternion(turn).translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2).toNonIndexed();
}

/** The solid box a face of the hull collides as, `thick` deep behind it. */
function slab([a, b, c, d]: Face, thick: number): HullBox {
  const along = b.clone().sub(a).add(c).sub(d);
  const up = d.clone().sub(a).add(c).sub(b);
  const long = along.length() / 2;
  along.normalize();
  const out = along.clone().cross(up).normalize();
  const high = up.length() / 2;
  up.copy(out).cross(along);
  const center = a.clone().add(b).add(c).add(d).multiplyScalar(0.25).addScaledVector(out, -thick / 2);
  return { center, half: new THREE.Vector3(long / 2, high / 2, thick / 2), turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(along, up, out)) };
}

/** The bow round the shaft (see LINES): its armor, the frames bared where it is gone, the tear with the keel's girder ripped out, the bridge's slits, what is fitted to it; and into `boxes` what of it is solid. */
function bow(r: Randomizer, boxes: HullBox[]): THREE.Object3D[] {
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  const plates: THREE.BufferGeometry[] = [];
  const steel: THREE.BufferGeometry[] = [];
  const bared: Face[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const awake: THREE.BufferGeometry[] = [];
  const middle = v(0, 0, 0);
  // where torpedoes or the wreck's own pieces went in
  const gashes = [v(1800, 4100, -900), v(-1700, 5900, 700), v(-1500, 1700, -1700)];
  /** Strakes along the ship over a face, plates missing towards the tear and at the gashes. */
  const armor = (face: Face, free: readonly (readonly [number, number])[] = []) => {
    const [a, b, c, d] = face;
    const rows = Math.max(1, Math.round((a.distanceTo(b) + d.distanceTo(c)) / 2 / STRAKE));
    for (const plate of skin(r, [b, c, d, a], evenRows(rows), free, ARMOR, ARMOR_TILE)) {
      plate.computeBoundingBox();
      plate.boundingBox!.getCenter(middle);
      const gone = 0.02 + 0.9 * exp(-Math.max(0, plate.boundingBox!.min.y) / 420) + gashes.reduce((sum, gash) => sum + 0.95 * exp(-gash.distanceToSquared(middle) / 360000), 0);
      if (r.nextFloat() > gone) plates.push(plate);
    }
  };
  for (let i = 0; i + 1 < LINES.length; i++) {
    const faces = sides(storeyCorners(LINES[i]), storeyCorners(LINES[i + 1]));
    const inner = sides(storeyCorners(LINES[i], BARED), storeyCorners(LINES[i + 1], BARED));
    for (const [k, face] of faces.entries()) {
      boxes.push(slab(face, 80));
      const frames = Math.max(1, Math.round(face[0].distanceTo(face[1]) / 260));
      if (i === WAIST) {
        bared.push(face);
        continue;
      }
      if (i === TORN) {
        // each bay between two frames torn off at a height of its own
        for (let f = 0; f < frames; f++) {
          const low = r.nextFloat() * r.nextFloat() * 0.5;
          bared.push([onFace(inner[k], f / frames, low), onFace(inner[k], (f + 1) / frames, low * r.range(0.4, 1.2)), onFace(inner[k], (f + 1) / frames, 1), onFace(inner[k], f / frames, 1)]);
        }
      } else bared.push(inner[k]);
      for (let f = 0; f <= frames; f++) steel.push(bar(onFace(inner[k], f / frames, i ? 0 : r.range(-0.12, 0.1)), onFace(inner[k], f / frames, 1), 28));
      const slit = i === SLIT && k !== 2 && k !== 6;
      armor(face, slit ? [SLIT_V] : []);
      if (!slit) continue;
      // the bridge's slit: glass a hand under the armor, mullions across it, a pane here and there on emergency power
      const panes = Math.max(2, Math.round(face[0].distanceTo(face[1]) / 240));
      const on = (u: number, w: number, off: number) => onFace(face, u, SLIT_V[0] + (SLIT_V[1] - SLIT_V[0]) * w).lerp(onFace(inner[k], u, SLIT_V[0] + (SLIT_V[1] - SLIT_V[0]) * w), off);
      glass.push(quads([[on(0, 0, 0.6), on(1, 0, 0.6), on(1, 1, 0.6), on(0, 1, 0.6)]]));
      for (let p = 0; p <= panes; p++) steel.push(bar(on(p / panes, 0, 0), on(p / panes, 1, 0), 26));
      for (let p = 0; p < panes; p++) if (r.nextFloat() < 0.22) awake.push(quads([[on((p + 0.12) / panes, 0.15, 0.45), on((p + 0.88) / panes, 0.15, 0.45), on((p + 0.88) / panes, 0.85, 0.45), on((p + 0.12) / panes, 0.85, 0.45)]]));
    }
  }
  const tip = storeyCorners(LINES[LINES.length - 1]);
  for (const [a, b, c, d] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) bared.push([tip[a], tip[b], tip[c], tip[d]]);

  // the waist: tanks lying in it all round, pipes up past them, held between the two collars
  const waist = storeyCorners(LINES[WAIST]);
  const tanks: THREE.BufferGeometry[] = [];
  for (const [k, a] of waist.entries()) {
    const b = waist[(k + 1) % 8];
    const out = b.clone().sub(a).normalize().cross(v(0, -1, 0)).negate();
    const count = Math.max(1, Math.floor(a.distanceTo(b) / 330));
    for (let t = 0; t < count; t++) {
      const at = a.clone().lerp(b, (t + 0.5) / count).addScaledVector(out, out.dot(a) < 0 ? -110 : 110);
      if (r.nextFloat() < 0.12) continue;
      tanks.push(new THREE.CapsuleGeometry(125, 300, 6, 16).translate(at.x, 2780, at.z).toNonIndexed());
      steel.push(new THREE.TorusGeometry(128, 10, 5, 16).applyMatrix4(new THREE.Matrix4().makeBasis(v(1, 0, 0), v(0, 0, 1), v(0, -1, 0))).translate(at.x, 2780, at.z).toNonIndexed());
    }
  }

  // the bulkhead between the shaft and the hull, and under it what the tear left: decks broken off, frames and beams bent, each its own way
  const outer = TOWER_HALF + WALL;
  for (const [x, z, hx, hz] of [[outer + 140, 0, 140, 1500], [-outer - 140, 0, 140, 1500], [0, (outer + 2280) / 2, 980, (2280 - outer) / 2], [0, -(outer + 2280) / 2, 980, (2280 - outer) / 2]]) {
    boxes.push({ center: v(x, BULKHEAD, z), half: v(hx, 40, hz), turn: new THREE.Quaternion() });
    steel.push(new THREE.BoxGeometry(hx * 2, 80, hz * 2).translate(x, BULKHEAD, z).toNonIndexed());
  }
  const foot = storeyCorners(LINES[TORN], 200);
  for (const [k, a] of foot.entries()) {
    const b = foot[(k + 1) % 8];
    for (let f = 0; f < Math.round(a.distanceTo(b) / 420); f++) {
      const at = a.clone().lerp(b, r.nextFloat()).multiplyScalar(r.range(0.93, 1));
      const deck = new THREE.BoxGeometry(r.range(240, 700), 30, r.range(200, 480)).applyQuaternion(new THREE.Quaternion(r.range(-0.12, 0.12), r.range(-0.4, 0.4), r.range(-0.12, 0.12), 1).normalize());
      steel.push(deck.translate(at.x, r.range(-80, 560), at.z).toNonIndexed());
      if (f % 2) continue;
      const knee = at.clone().add(v(at.x * r.range(-0.03, 0.12), -r.range(150, 500), at.z * r.range(-0.03, 0.12)));
      steel.push(bar(at.clone().setY(600), at, 60), bar(at, knee, 56), bar(knee, knee.clone().add(v(r.range(-260, 260), -r.range(60, 420), r.range(-260, 260))), 44));
    }
  }
  // the keel's girder ripped out of the ship with her, clear of the shaft's mouth, bent where it gave way
  const keel = (length: number) => lattice(v(150, length / 2, 150), 300);
  const bend = setFromAxisAngle(new THREE.Quaternion(), v(1, 0, 0), -0.3);
  steel.push(...keel(2600).map((part) => part.translate(0, -300, 2030)), ...keel(1900).map((part) => part.translate(0, -950, 0).applyQuaternion(bend).translate(0, -1600, 2030)));
  boxes.push({ center: v(0, -300, 2030), half: v(150, 1300, 150), turn: new THREE.Quaternion() }, { center: v(0, -950, 0).applyQuaternion(bend).add(v(0, -1600, 2030)), half: v(150, 950, 150), turn: bend });
  const cables: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[-1500, 1300], [1420, -1500], [300, 2100], [-500, -2100], [-160, 2160]]) {
    const points = [v(x, 700, z)];
    for (let k = 1; k < 6; k++) points.push(v(x + r.range(-1, 1) * 130 * k, 700 - k * r.range(260, 520), z + Math.sign(z) * r.range(-0.2, 1) * 130 * k));
    cables.push(new THREE.TubeGeometry(new CentripetalCurve(points), 40, r.range(12, 26), 6).toNonIndexed());
  }

  // the radiators: fins standing out of the thickest part along the ship, one to a cut corner, one of them snapped, one gone but its root
  for (const [k, [x, z, share]] of ([[1, 1, 1], [-1, 1, 0.34], [-1, -1, 1], [1, -1, 0.1]] as const).entries()) {
    const root = v(x * 1450, 0, z * 2080);
    const way = v(x * 0.75, 0, z * 0.66).normalize();
    const reach = 1700 * share;
    const at = (out: number, y: number) => root.clone().addScaledVector(way, out).setY(y);
    const panel: Face = [at(0, 3350), at(reach, 3350 - 900 * share), at(reach, 5000 - 1100 * share), at(0, 5000)];
    const bottom = panel[0].clone().lerp(panel[1], 0.5);
    boxes.push({ center: bottom.setY((panel[0].y + panel[1].y + panel[2].y + panel[3].y) / 4), half: v(reach / 2, 800, 20), turn: new THREE.Quaternion().setFromRotationMatrix(new THREE.Matrix4().makeBasis(way, v(0, 1, 0), way.clone().cross(v(0, 1, 0)))) });
    for (let n = 0; n <= 16; n++) steel.push(bar(onFace(panel, 0, n / 16), onFace(panel, k === 1 ? r.range(0.8, 1.15) : 1, n / 16), n % 8 ? 24 : 54));
    for (const u of [0.03, 0.5, 0.97]) steel.push(bar(onFace(panel, u, 0), onFace(panel, u, 1), 44));
    bared.push(panel);
  }
  // her eyes: a flat array sunk into each broad side of the nose, and the sensor mast at its tip, bent
  const nose = sides(storeyCorners(LINES[6]), storeyCorners(LINES[7]));
  for (const k of [0, 4]) {
    const face = nose[k];
    const out = face[1].clone().sub(face[0]).cross(face[3].clone().sub(face[0])).normalize();
    const turn = new THREE.Quaternion().setFromUnitVectors(v(0, 1, 0), out);
    const at = onFace(face, 0.5, 0.42);
    const disc = (radius: number, thick: number, off: number) => new THREE.CylinderGeometry(radius, radius * 1.05, thick, 6).applyQuaternion(turn).translate(at.x + out.x * off, at.y + out.y * off, at.z + out.z * off).toNonIndexed();
    steel.push(disc(520, 60, 10));
    glass.push(disc(450, 12, 44));
  }
  steel.push(bar(v(0, 8900, 0), v(0, 9900, 0), 60), bar(v(0, 9900, 0), v(420, 10500, 160), 34), bar(v(0, 8900, 330), v(0, 9500, 330), 30));

  const paint = patchedPlating(`${PAINT.key}-armor`, { ...PAINT, even: 0.85, tone: 0.3, worn: 0.22, light: 2 });
  paint.vertexColors = true;
  const innards = surfaced(wreckInnards(), 1.5);
  const inside = new THREE.MeshStandardMaterial({ ...innards, color: 0x5c5c60, emissive: 0x4c4c50, emissiveMap: innards.map, emissiveIntensity: 0.25, side: THREE.DoubleSide });
  const bare = industrialSurface(PAINT.seed + 1);
  // on both flanks of the thickest part, read across the hull
  const flanks = sides(storeyCorners(LINES[4]), storeyCorners(LINES[5]));
  const name = [0, 4].map((k) => paintOn(flanks[k], { name: 'PAAA 01', registry: 'BRIDGE' }, PAINT.seed + 2, 3300, 0.42));
  // the shade's light reaches the paint as it does the plating under it
  for (const { material } of name) if (material instanceof THREE.MeshStandardMaterial) material.setValues({ emissive: 0x8a8880, emissiveMap: material.map, emissiveIntensity: 0.4 });
  return [
    new THREE.Mesh(macroUv(mergeGeometries(plates), 0.35, ARMOR_TILE), paint),
    new THREE.Mesh(macroUv(boxUv(mergeGeometries(tanks.map(noUv)), PLATING_TILE), 0.8), patchedPlating(PAINT.key, PAINT)),
    new THREE.Mesh(boxUv(quads(bared), 400), inside),
    new THREE.Mesh(boxUv(mergeGeometries(steel.map(noUv)), 400), new THREE.MeshStandardMaterial({ ...surfaced(bare, 1), color: 0x6d7076 })),
    new THREE.Mesh(mergeGeometries(cables.map(noUv)), new THREE.MeshStandardMaterial({ color: 0x15161a, roughness: 0.8 })),
    new THREE.Mesh(mergeGeometries(glass.map(noUv)), new THREE.MeshStandardMaterial({ color: 0x07090c, roughness: 0.12, metalness: 0.4, side: THREE.DoubleSide })),
    new THREE.Mesh(mergeGeometries(awake), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.2).multiplyScalar(0.9), toneMapped: false })),
    ...name,
  ];
}
