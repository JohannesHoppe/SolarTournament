import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { block, groundUv, lattice, macroUv, noUv, patchedPlating, PLATING_TILE, reliefGround, withCollider } from './boneyard';
import { boxUv, hazardSurface, industrialSurface, surfaced, wreckInnards } from '../view/surfaces';
import { paint, paintOn } from './worldship';
import { cos, exp, sin } from '../detmath';
import { rotateX, rotateY, rotateZ, setFromAxisAngle } from '../detthree';
import { Noise } from './noise';
import { CALLISTO_TINT } from './valhalla';
import { BATTLE_GROUND_CELL, battleHeight, battleRelief, CROSS, freshIce, HALL, HALL_Y, HALVES, HULL_HALF, PAD_AT, PAD_HALF } from './battlefield';
import type { TracePlan } from './traces';
import { evenRows, type Face, onFace, quads, sides, skin, type Storey, storeyCorners } from './plates';
import type { Stand } from './footing';

/**
 * How Valhalla looks as a world fought over (where things are in world/battlefield): its ground,
 * the dark dust of Callisto with bright ice where the scarps' cliffs and the cruiser's furrow
 * laid it bare; the cruiser Steadfast's two halves in the Navy's old grey-olive, sooted at their
 * torn ends, frost on their backs, the frames and cable runs of their halls lit by the last
 * emergency lamps, her name still on her flanks and her number on the command citadel; the ice bridges over the gorges; the clones' pads round the edge.
 */

/** The Navy's plating as the cruiser wears it: grey-olive, stencilled, patched; and sooted where she broke. */
const NAVY = { seed: 5180, tint: 0x7f877a, texts: ['UEN', 'STEADFAST', 'BC-07', 'DECK 4', 'DAMAGE CONTROL', 'NO ENTRY', 'FRAME 212'] };
const SOOT = { seed: 5181, tint: 0x3b3936, texts: ['UEN', 'BC-07', 'HULL BREACH'] };
/** Ice: frost on the cruiser's back, the bridges over the gorges; bright, cold, a little blue. */
const ICE_GLOW = 0x1c1f22;
/** Callisto's ice under a little of her dust: laid bare it is bright beside the ground, never blinding in the low sun. */
const ICE_TINT = 0x7d8388;
/** Dust and laid-bare ice on the ground, multiplied over Callisto's tint. */
const DUST = new THREE.Color(1, 1, 1);
/** Jupiter's cream glow on the ground, stronger than on the campaign's place: the fights are low over it, often in the scarps' shade. */
const BATTLE_GLOW = 0x2e2a22;
const BARE = new THREE.Color(1.45, 1.5, 1.62);

/** The ground of the arena in its box's frame (`half` its half extents): Callisto's dust, bright where the ice lies bare (see freshIce). */
export function battleGround(half: THREE.Vector3): THREE.Group {
  return reliefGround(half, battleRelief, CALLISTO_TINT, BATTLE_GLOW, { cell: BATTLE_GROUND_CELL, shade: (x, z, color) => color.copy(DUST).lerp(BARE, freshIce(x, z)), traces: BATTLE_TRACES, stands: battleStands() });
}

/** What stands on the ground (see world/footing): the Steadfast's halves in the dust and ice they threw up as they ploughed in (8 m), and the clones' pads, their foot packed in (1.5 m, under the deck). */
function battleStands(): Stand[] {
  const over = ({ x, y, z }: THREE.Vector3) => ({ x, z, rise: y - battleHeight(x, z), lamps: [] });
  const foot = PAD_HALF.x * 0.95;
  return [
    ...HALVES.map(({ position, orientation }): Stand => ({ ...over(position), turn: orientation, prints: [[-HULL_HALF.x, -HULL_HALF.z, HULL_HALF.x, HULL_HALF.z]], bank: { high: 160 } })),
    ...PAD_AT.map((top): Stand => ({ ...over(top), turn: new THREE.Quaternion(), prints: [[-foot, -foot, foot, foot]], bank: { high: 30 } })),
  ];
}

/** The Steadfast's halves the busiest sites, picked over by salvagers ever since she came down; the clones' pads lone sites of their own, their crews' prints round them (see world/traces). */
const BATTLE_TRACES: TracePlan = {
  seed: 4299,
  sites: [...HALVES.map(({ position }) => ({ x: position.x, z: position.z, size: HULL_HALF.x, busy: 0.7, pads: 1 })), ...PAD_AT.map(({ x, z }) => ({ x, z, size: PAD_HALF.x * 1.4, busy: 0.1 }))],
  wilds: 1,
  landings: 0,
};

/** Frosted ice on a tile (20 m): white, a little grey and blue in the hollows between its grains; drawn once. */
let frosted: THREE.Texture | null = null;
function frostTexture(): THREE.Texture {
  if (frosted) return frosted;
  const size = 256;
  const noise = new Noise(5189);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // round two circles, so the tile meets itself without a seam
      const [u, v] = [(x / size) * Math.PI * 2, (y / size) * Math.PI * 2];
      const wide = noise.fractal(cos(u) * 1.5 + 7, sin(u) * 1.5 + cos(v) * 1.5, sin(v) * 1.5, 3);
      const fine = noise.fractal(cos(u) * 14 + 7, sin(u) * 14 + cos(v) * 14, sin(v) * 14, 2);
      const tone = THREE.MathUtils.clamp(205 + 45 * wide + 40 * fine, 120, 255);
      data.set([tone * 0.96, tone * 0.985, tone, 255], (y * size + x) * 4);
    }
  }
  frosted = new THREE.DataTexture(data, size, size);
  frosted.colorSpace = THREE.SRGBColorSpace;
  frosted.wrapS = frosted.wrapT = THREE.RepeatWrapping;
  frosted.generateMipmaps = true;
  frosted.minFilter = THREE.LinearMipmapLinearFilter;
  frosted.magFilter = THREE.LinearFilter;
  frosted.anisotropy = 4;
  frosted.needsUpdate = true;
  return frosted;
}

/** The ice's material; `laid`: frost lying on a deck, thinning out into it by its geometry's alpha (see drift). */
const iceMaterial = (laid = false) =>
  new THREE.MeshStandardMaterial({ map: frostTexture(), color: ICE_TINT, roughness: 0.75, metalness: 0, emissive: ICE_GLOW, ...(laid && { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) });

/**
 * A drift of frost lying flat on a deck at height `y`, middle (x, z), `long` and `wide` half
 * across, its rim uneven and thinning out into the plating, kept within ±`edge` across the hull.
 */
function drift(r: Randomizer, x: number, y: number, z: number, long: number, wide: number, edge: number): THREE.BufferGeometry {
  const around = 48;
  const waves = [2, 3, 5, 9].map((times) => ({ times, high: r.range(0.2, 0.45) / times, from: r.range(0, Math.PI * 2) }));
  const at = (ring: number, k: number) => {
    const turn = ((k % around) / around) * Math.PI * 2;
    const out = ring * waves.reduce((sum, wave) => sum + wave.high * sin(turn * wave.times + wave.from), 0.8);
    return [x + cos(turn) * out * long, y + 3, THREE.MathUtils.clamp(z + sin(turn) * out * wide, -edge, edge)];
  };
  const points: number[] = [];
  const cover: number[] = [];
  const rings = [[0, 0.95], [0.45, 0.85], [0.75, 0.45], [1, 0]];
  for (let ring = 1; ring < rings.length; ring++) {
    const [[near, thick], [far, thin]] = [rings[ring - 1], rings[ring]];
    for (let k = 0; k < around; k++) {
      const [a, b, c, d] = [at(near, k), at(near, k + 1), at(far, k + 1), at(far, k)];
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (const alpha of [thick, thick, thin, thick, thin, thin]) cover.push(1, 1, 1, alpha);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(cover, 4));
  geometry.computeVertexNormals();
  return geometry;
}

/** Light that shines on its own: the emergency lamps, beacons. */
const glowing = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });

/** Plated geometry: the plating's texture coordinates on the parts, one mesh. */
function plated(parts: THREE.BufferGeometry[], material: THREE.Material, shift: number): THREE.Mesh {
  return new THREE.Mesh(macroUv(boxUv(mergeGeometries(parts.map(noUv)), PLATING_TILE), shift), material);
}

/** The Steadfast's armor (units): how it is cut into plates (12 to 35 m long, half a meter thick), how much of the paint one plate shows, and how far its edge along her back slopes in (13 m) over how much of the flank's top (10 m). */
const ARMOR = { short: 240, long: 700, gap: 12, lift: 14, bevel: 9 };
const ARMOR_TILE = 480;
const SLOPE = { in: 260, down: 200 };
/** How deep under the armor the frames it hung on lie (units, 1.5 m). */
const BARED = 30;

/**
 * The armor a half still wears, in the hull's frame, and the frames bared where it is gone: both
 * flanks, the slope along her back's edges and her back, plate by plate, none over the tunnel's
 * mouths; whole amidships but for a plate here and there and two gashes where torpedoes went in,
 * more and more of it gone towards both torn ends. `bared` the faces the frames are drawn on.
 */
function wornArmor(r: Randomizer): { plates: THREE.BufferGeometry[]; bared: Face[] } {
  const [L, H, W] = [HULL_HALF.x, HULL_HALF.y, HULL_HALF.z];
  const [hallBottom, hallTop] = [HALL_Y - HALL.height / 2, HALL_Y + HALL.height / 2];
  const tunnel = [[0.5 - CROSS / 4 / L, 0.5 + CROSS / 4 / L]] as const;
  /** A stretch from end to end between two edges (y, z), each with its outside in that depth under the armor. */
  const face = (y0: number, z0: number, y1: number, z1: number, side: number, x = L): Face =>
    [new THREE.Vector3(-side * x, y0, side * z0), new THREE.Vector3(side * x, y0, side * z0), new THREE.Vector3(side * x, y1, side * z1), new THREE.Vector3(-side * x, y1, side * z1)];
  const gashes = [0, 1].map(() => new THREE.Vector3(r.range(-0.7, 0.7) * L, r.range(0.2, 0.9) * H, r.nextFloat() < 0.5 ? -W : W));
  const plates: THREE.BufferGeometry[] = [];
  const bared: Face[] = [];
  const middle = new THREE.Vector3();
  const lay = (at: Face, rows: number, free: readonly (readonly [number, number])[]) => {
    for (const plate of skin(r, at, evenRows(rows), free, ARMOR, ARMOR_TILE)) {
      plate.computeBoundingBox();
      plate.boundingBox!.getCenter(middle);
      const gone = 0.04 + 0.85 * exp(-(L - Math.abs(middle.x)) / 500) + gashes.reduce((sum, gash) => sum + 0.9 * exp(-gash.distanceToSquared(middle) / 160000), 0);
      if (r.nextFloat() > gone) plates.push(plate);
    }
  };
  for (const side of [-1, 1]) {
    lay(face(-H, W, hallBottom, W, side), 1, []);
    lay(face(hallBottom, W, hallTop, W, side), 3, tunnel);
    lay(face(hallTop, W, H - SLOPE.down, W, side), 1, []);
    lay(face(H - SLOPE.down, W, H, W - SLOPE.in, side), 1, []);
    const deep = W - BARED;
    bared.push(face(-H, deep, hallBottom, deep, side), face(hallTop, deep, H - SLOPE.down, deep, side), face(H - SLOPE.down, deep, H - BARED, W - SLOPE.in - BARED / 2, side));
    for (const end of [-1, 1]) {
      const [a, b] = [Math.min(end * L, (end * CROSS) / 2), Math.max(end * L, (end * CROSS) / 2)];
      const wall = face(hallBottom, deep, hallTop, deep, side);
      for (const corner of wall) corner.x = corner.x < 0 ? a : b;
      bared.push(wall);
    }
  }
  const back = (y: number, z: number): Face => [new THREE.Vector3(-L, y, z), new THREE.Vector3(L, y, z), new THREE.Vector3(L, y, -z), new THREE.Vector3(-L, y, -z)];
  lay(back(H, W - SLOPE.in), 6, []);
  bared.push(back(H - BARED, W - SLOPE.in - BARED / 2));
  return { plates, bared };
}

/** The drive's bells round the hall's mouth at the stern (their middles in the hull's frame, y and z): three over it, one beside it on each flank, crushed out of round as she came down. */
const BELLS = [[850, -880], [860, 0], [850, 880], [-60, -1150], [-60, 1150]] as const;

/**
 * A half of the cruiser Steadfast in its floor's frame (`half` the floor's half extents; the
 * floor lies at the bottom of the hull, see world/battlefield): the hull as its pieces collide in
 * what is left of its armor (see wornArmor), the frames bared under it, her drive's dead bells at
 * the stern, the hall's frames, cable runs and emergency lamps, torn plates and bent ribs at both
 * its ends, frost on its back, her name on both flanks; `bow` the bow half, else the stern.
 */
export function cruiserHalf(half: THREE.Vector3, bow: boolean): THREE.Group {
  const r = new Randomizer(bow ? 5182 : 5183);
  const group = new THREE.Group();
  const [L, H, W] = [HULL_HALF.x, HULL_HALF.y, HULL_HALF.z];
  // the hull's middle in the floor's frame
  const lift = H - half.y;
  const hallBottom = -H + half.y * 2;
  const hallTop = hallBottom + HALL.height;
  const wallX = CROSS / 2 + (L - CROSS / 2) / 2;
  const wallLength = L - CROSS / 2;
  const wallThick = W - HALL.width / 2;
  // the hull's body, under the frames its armor hung on
  const body = BARED + 10;
  const under = H - SLOPE.down;
  const hull = [block(L * 2, half.y * 2, (W - body) * 2, 0, -H + half.y, 0), block(L * 2, under - hallTop, (W - body) * 2, 0, (under + hallTop) / 2, 0), block(L * 2, SLOPE.down - body, (W - SLOPE.in - body) * 2, 0, under + (SLOPE.down - body) / 2, 0)];
  for (const x of [-wallX, wallX]) for (const z of [-1, 1]) hull.push(block(wallLength, HALL.height, wallThick - body, x, (hallBottom + hallTop) / 2, z * (W - body - (wallThick - body) / 2)));
  // armor belts along the flanks, a meter proud of the plating, broken where the tunnel runs
  for (const x of [-wallX, wallX]) for (const z of [-1, 1]) hull.push(block(wallLength * 0.96, 120, 20, x, hallBottom - 60, z * (W + 10)));
  const sooted: THREE.BufferGeometry[] = [];
  const innards: THREE.BufferGeometry[] = [];
  // the hall's frames every 25 m: posts on its walls and a beam under its roof; the deck plates
  // of its floor; cable runs along both walls
  for (let x = -L + 250; x < L - 100; x += 500) {
    if (Math.abs(x) < CROSS / 2 + 40) continue;
    for (const z of [-1, 1]) innards.push(block(40, HALL.height, 40, x, (hallBottom + hallTop) / 2, z * (HALL.width / 2 - 20)));
    innards.push(block(40, 40, HALL.width, x, hallTop - 20, 0));
  }
  for (const z of [-1, 1]) for (const y of [hallBottom + 140, hallTop - 120]) innards.push(block(L * 2 - 200, 24, 24, 0, y, z * (HALL.width / 2 - 12)));
  // torn plates bent out at both ends: the bow's crumpled where it struck, the other end where
  // she broke apart; soot over the last stretch before each
  for (const end of [-1, 1]) {
    for (let k = 0; k < 26; k++) {
      const around = r.nextFloat();
      const onFlank = around < 0.5;
      const y = onFlank ? r.range(-H + 40, H - 40) : r.nextFloat() < 0.5 ? H - 40 : -H + 40;
      const z = onFlank ? (r.nextFloat() < 0.5 ? -1 : 1) * (W - 20) : r.range(-W + 40, W - 40);
      // never across the hall's mouth
      if (Math.abs(z) < HALL.width / 2 + 40 && y > hallBottom - 40 && y < hallTop + 40) continue;
      const plate = new THREE.BoxGeometry(r.range(140, 360), 24, r.range(160, 420)).toNonIndexed();
      const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(r.range(-0.4, 0.4), r.range(-0.4, 0.4), r.range(-0.4, 0.4), 1).normalize());
      sooted.push(plate.applyMatrix4(turn).translate(end * (L + r.range(0, 120)), y, z));
    }
    if (bow || end < 0) innards.push(...brokenDecks(r, end));
    // the ribs the armor hung on, bent out of both flanks and her back past the end
    for (let k = 0; k < 9; k++) {
      const rib = block(r.range(200, 620), 26, 26, 0, 0, 0);
      const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(0, r.range(-0.12, 0.12), r.range(-0.12, 0.12), 1).normalize());
      const flank = k % 3;
      sooted.push(rib.applyMatrix4(turn).translate(end * L, flank === 2 ? H - 60 : r.range(-H * 0.5, H - 260), flank === 2 ? r.range(-W + 400, W - 400) : (flank ? 1 : -1) * (W - 60)));
    }
  }
  const navy = patchedPlating('steadfast', NAVY);
  const soot = patchedPlating('steadfast-soot', SOOT);
  group.add(plated(hull, navy, bow ? 0.1 : 0.6), plated(sooted, soot, bow ? 0.3 : 0.8));
  const { plates, bared } = wornArmor(r);
  group.add(...armorMeshes({ plates, bared }, bow ? 0.2 : 0.7, innards));
  if (!bow) group.add(...deadBells(navy));
  // frost drifted on her back and in the lee of the turrets
  const frost: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) frost.push(drift(r, r.range(-L + 1000, L - 1000), H, r.range(-W * 0.6, W * 0.6), r.range(300, 1000), r.range(200, W * 0.7), W - SLOPE.in - 10));
  const laid = new THREE.Mesh(groundUv(mergeGeometries(frost)), iceMaterial(true));
  laid.userData.shadowless = true;
  group.add(laid);
  // the emergency lamps along the hall, amber, every 40 m on both walls, and red beacons on her back
  const lamps: THREE.BufferGeometry[] = [];
  for (let x = -L + 400; x < L - 300; x += 800) for (const z of [-1, 1]) lamps.push(block(60, 30, 10, x + (z > 0 ? 400 : 0), hallBottom + 200, z * (HALL.width / 2 - 5)));
  group.add(new THREE.Mesh(mergeGeometries(lamps), glowing(2.6, 1.3, 0.35)));
  const beacons = [-L + 600, 0, L - 600].map((x) => block(40, 40, 40, x, H + 20, W - SLOPE.in - 60));
  group.add(new THREE.Mesh(mergeGeometries(beacons), glowing(3, 0.3, 0.2)));
  // her name on both flanks, as the Navy painted it, on the plating over the hall beside the tunnel's mouth, never across it
  group.add(paint({ emblem: true, name: 'STEADFAST', registry: 'BC-07' }, bow ? 5184 : 5185, bow ? -wallX : wallX, (H + hallTop) / 2, W + 22, wallLength * 0.92));
  for (const child of group.children) child.position.y += lift;
  return withCollider(group, half);
}

/** A torn end of a half (`end` -1 or 1 along x) round the hall's mouth: the decks and bulkheads she broke through, each ending where it tore, and the frames between them. */
function brokenDecks(r: Randomizer, end: number): THREE.BufferGeometry[] {
  const [L, H, W] = [HULL_HALF.x, HULL_HALF.y, HULL_HALF.z];
  const [hallBottom, hallTop, wide] = [HALL_Y - HALL.height / 2, HALL_Y + HALL.height / 2, HALL.width / 2];
  const parts: THREE.BufferGeometry[] = [];
  const slab = (y0: number, y1: number, z0: number, z1: number, out: number) => parts.push(block(out, y1 - y0, z1 - z0, end * (L + out / 2), (y0 + y1) / 2, (z0 + z1) / 2));
  // what lies behind them, dark between the decks
  for (const [y0, y1, z0, z1] of [[hallTop, H - SLOPE.down, 60 - W, W - 60], [H - SLOPE.down, H - 50, SLOPE.in - W, W - SLOPE.in], [hallBottom, hallTop, 60 - W, -wide - 20], [hallBottom, hallTop, wide + 20, W - 60], [60 - H, hallBottom - 20, 60 - W, W - 60]] as const) slab(y0, y1, z0, z1, 4);
  // a deck every 9 m, in stretches between the bulkheads, none across the hall
  for (let y = -H + 200; y < H - 120; y += 180) {
    const beside = y > hallBottom - 30 && y < hallTop + 30;
    const reach = y > H - SLOPE.down ? W - SLOPE.in : W - 60;
    for (let z = -reach; z < reach - 60;) {
      const to = Math.min(reach, z + r.range(220, 520));
      if (!beside || to < -wide - 20 || z > wide + 20) slab(y, y + 18, z, to, r.range(30, 230));
      if (r.nextFloat() < 0.6 && (!beside || Math.abs(to) > wide + 60)) slab(y, Math.min(y + 180, H - 60), to - 14, to, r.range(20, 150));
      z = to;
    }
  }
  return parts;
}

/** The drive's bells at the stern's end (see BELLS), short of it as far as they were crushed in: a rim and a cone of her plating, soot black inside. */
function deadBells(steel: THREE.Material): THREE.Mesh[] {
  const [rims, throats]: THREE.BufferGeometry[][] = [[], []];
  for (const [k, [y, z]] of BELLS.entries()) {
    const wide = 1 - 0.06 * (k % 3);
    const place = (geometry: THREE.BufferGeometry, x: number) => rotateZ(geometry, -Math.PI / 2).scale(1, 1, wide).translate(HULL_HALF.x + x, y, z);
    rims.push(place(new THREE.CylinderGeometry(270, 215, 110, 40, 1, true), 55), place(new THREE.TorusGeometry(268, 12, 8, 40).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)), 108));
    throats.push(place(new THREE.CylinderGeometry(262, 90, 100, 40, 1, true), 56), place(new THREE.CircleGeometry(215, 40).applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 1)), 8));
  }
  const bells = [rims, throats].map((parts) => mergeGeometries(parts.map((part) => noUv(part.toNonIndexed()))));
  return [plated([bells[0]], steel, 0.5), new THREE.Mesh(bells[1], new THREE.MeshStandardMaterial({ color: 0x17130f, emissive: 0x070605, roughness: 0.95, metalness: 0.2, side: THREE.DoubleSide }))];
}

/** The faces of a block of armor through `storeys`, and under them those of its structure, drawn in by BARED. */
function armored(r: Randomizer, storeys: readonly Storey[], strakes: number, free: (stretch: number, face: number) => readonly (readonly [number, number])[] = () => []): { plates: THREE.BufferGeometry[]; bared: Face[]; faces: Face[][] } {
  const plates: THREE.BufferGeometry[] = [];
  const bared: Face[] = [];
  const faces: Face[][] = [];
  const cut = { ...ARMOR, short: 160, long: 460 };
  for (let i = 0; i + 1 < storeys.length; i++) {
    const outside = sides(storeyCorners(storeys[i]), storeyCorners(storeys[i + 1]));
    faces.push(outside);
    bared.push(...sides(storeyCorners(storeys[i], BARED), storeyCorners(storeys[i + 1], BARED)));
    for (const [k, face] of outside.entries()) for (const plate of skin(r, face, evenRows(Math.max(1, Math.round(face[1].distanceTo(face[2]) / strakes))), free(i, k), cut, ARMOR_TILE)) if (r.nextFloat() > 0.07) plates.push(plate);
  }
  // its roof: plates across it, and the structure under them
  const c = storeyCorners(storeys[storeys.length - 1]);
  const low = c.map((p) => p.clone().setY(p.y - BARED));
  for (const [a, b, d, e] of [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]]) {
    plates.push(...skin(r, [c[a], c[b], c[d], c[e]], evenRows(2), [], cut, ARMOR_TILE));
    bared.push([low[a], low[b], low[d], low[e]]);
  }
  return { plates, bared, faces };
}

/** The Steadfast's armor and the frames under it as materials: her plates' own tones on the Navy's paint, and her innards in the shade's light. */
function armorLooks() {
  const armor = patchedPlating('steadfast-armor', { ...NAVY, even: 0.85, tone: 0.32, worn: 0.5, light: 2.6 });
  armor.vertexColors = true;
  // what the bright ground throws back into the shade reaches the frames and decks as it does the plating
  const bare = surfaced(wreckInnards(), 1.5);
  return { armor, inside: new THREE.MeshStandardMaterial({ ...bare, color: 0x62625e, emissive: 0x6c6a64, emissiveMap: bare.map, emissiveIntensity: 0.3 }) };
}

/** A block of armor's two meshes. */
function armorMeshes({ plates, bared }: { plates: THREE.BufferGeometry[]; bared: Face[] }, shift: number, extra: THREE.BufferGeometry[] = []): THREE.Mesh[] {
  const { armor, inside } = armorLooks();
  return [new THREE.Mesh(macroUv(mergeGeometries(plates), shift, ARMOR_TILE), armor), new THREE.Mesh(boxUv(mergeGeometries([...extra, quads(bared)].map(noUv)), 400), inside)];
}

/** What is fitted to her armor, guns and sensors, in gunmetal. */
function gunmetal(parts: THREE.BufferGeometry[]): THREE.Mesh {
  const steel = industrialSurface(5194, []);
  return new THREE.Mesh(boxUv(mergeGeometries(parts.map(noUv)), 400), new THREE.MeshStandardMaterial({ ...surfaced(steel, 1), color: 0x45484b, emissive: 0x6a6860, emissiveMap: steel.map, emissiveIntensity: 0.22 }));
}

/**
 * The command citadel on the stern half's back (`half` its half extents, the bow towards -x): a
 * low wedge of armor grown out of the hull, raked on every side, a slit of glass round its brow
 * dark but for two panes on emergency power; her number painted on both flanks; on
 * its roof the fire control's flat array, a mast broken over, a beacon.
 */
export function cruiserTower(half: THREE.Vector3): THREE.Group {
  const r = new Randomizer(5190);
  const group = new THREE.Group();
  const { x, y, z } = half;
  const floor = -y;
  const brow = floor + y * 1.3;
  // laid out with its prow towards -z, as storeys are, then turned to the bow
  const storeys: Storey[] = [
    { y: floor - 40, wide: z * 1.25, fore: -x * 1.9, aft: x * 1.5, nose: z * 0.85, heel: z * 0.4 },
    { y: brow, wide: z * 0.92, fore: -x * 1.05, aft: x * 1.05, nose: z * 0.5, heel: z * 0.28 },
    { y: brow + 130, wide: z * 0.9, fore: -x * 1.02, aft: x * 1.02, nose: z * 0.49, heel: z * 0.27 },
    { y, wide: z * 0.68, fore: -x * 0.62, aft: x * 0.8, nose: z * 0.36, heel: z * 0.2 },
  ];
  const slit = 1;
  const built = armored(r, storeys, 190, (i) => (i === slit ? [[0, 1]] : []));
  const steel: THREE.BufferGeometry[] = [];
  const glass: THREE.BufferGeometry[] = [];
  const awake: THREE.BufferGeometry[] = [];
  const inner = sides(storeyCorners(storeys[slit], 24), storeyCorners(storeys[slit + 1], 24));
  for (const [k, face] of built.faces[slit].entries()) {
    glass.push(quads([inner[k]]));
    const panes = Math.max(1, Math.round(face[0].distanceTo(face[1]) / 130));
    for (let p = 0; p <= panes; p++) {
      const [a, b] = [onFace(face, p / panes, 0), onFace(face, p / panes, 1)];
      steel.push(block(10, 134, 10, (a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2));
    }
    if (k !== 1 && k !== 4) continue;
    const lit: Face = [onFace(inner[k], 0.3, 0.1), onFace(inner[k], 0.3 + 0.8 / panes, 0.1), onFace(inner[k], 0.3 + 0.8 / panes, 0.9), onFace(inner[k], 0.3, 0.9)];
    const out = lit[1].clone().sub(lit[0]).cross(lit[3].clone().sub(lit[0])).setLength(4);
    awake.push(quads([lit.map((p) => p.add(out)) as unknown as Face]));
  }
  // the fire control's array, a hexagon leaning towards the bow on its turntable; a mast broken over; lockers and vents
  steel.push(new THREE.CylinderGeometry(150, 170, 90, 12).translate(0, y + 45, 90).toNonIndexed());
  steel.push(rotateX(new THREE.CylinderGeometry(230, 240, 50, 6), -Math.PI / 2 + 0.35).translate(0, y + 250, 60).toNonIndexed());
  steel.push(block(26, 420, 26, -170, y + 210, 320), rotateX(block(20, 380, 20, 0, 190, 0), 1.1).translate(-170, y + 415, 320));
  for (let k = 0; k < 4; k++) steel.push(block(r.range(50, 130), r.range(30, 70), r.range(60, 150), r.range(-240, 240), y + 25, r.range(-180, 330)));
  group.add(...armorMeshes(built, 0.4), gunmetal(steel));
  group.add(new THREE.Mesh(mergeGeometries(glass.map(noUv)), new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.15, metalness: 0.6 })));
  group.add(new THREE.Mesh(mergeGeometries(awake.map(noUv)), glowing(1.6, 1.1, 0.55)));
  // her number on both raked flanks
  group.add(...[0, 4].map((k) => paintOn(built.faces[0][k], { emblem: true, name: 'BC-07' }, 5186 + k, 700, 0.55)));
  group.add(new THREE.Mesh(block(30, 30, 30, 120, y + 505, 60), glowing(3, 0.3, 0.2)));
  // the storeys' prow, -z, turned to the bow's -x
  const turned = new THREE.Group().add(group);
  turned.children[0].quaternion.copy(setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), Math.PI / 2));
  return withCollider(turned, half);
}

/** A gun turret on the bow half's back (`half` its half extents, its guns towards -x): an armored gunhouse raked on every side on its ring, three guns in their sleeves, one snapped short and one sagging, a rangefinder across its back. */
export function cruiserTurret(half: THREE.Vector3): THREE.Group {
  const r = new Randomizer(5191);
  const inner = new THREE.Group();
  const { x, y } = half;
  const built = armored(r, [
    { y: -y * 0.55, wide: x * 1.02, fore: -x * 1.15, aft: x * 1.25, nose: x * 0.42, heel: x * 0.4 },
    { y: y * 0.1, wide: x * 1.02, fore: -x * 1.2, aft: x * 1.3, nose: x * 0.42, heel: x * 0.4 },
    { y, wide: x * 0.72, fore: -x * 0.35, aft: x * 1.05, nose: x * 0.25, heel: x * 0.25 },
  ], 150);
  const steel: THREE.BufferGeometry[] = [new THREE.CylinderGeometry(x * 1.02, x * 1.12, y * 0.6, 28).translate(0, -y * 0.85, 0).toNonIndexed(), block(x * 2.5, 60, 70, 0, y * 0.72, x * 0.72)];
  for (const [k, [long, sag]] of ([[1150, 0.09], [1150, 0.16], [420, 0.09]] as const).entries()) {
    const at = (k - 1) * x * 0.5;
    const barrel = (radius: number, end: number, from: number, to: number) => rotateX(new THREE.CylinderGeometry(end, radius, to - from, 14).translate(0, (from + to) / 2, 0), -Math.PI / 2 - sag + 0.14).translate(at, y * 0.12, -x * 0.95).toNonIndexed();
    steel.push(barrel(62, 56, -60, 200), barrel(42, 38, 190, 560 < long ? 560 : long), new THREE.SphereGeometry(78, 14, 8).translate(at, y * 0.12, -x * 0.95).toNonIndexed());
    if (long > 560) steel.push(barrel(30, 26, 550, long), barrel(36, 36, long - 70, long));
  }
  inner.add(...armorMeshes(built, 0.7), gunmetal(steel));
  inner.quaternion.copy(setFromAxisAngle(new THREE.Quaternion(), new THREE.Vector3(0, 1, 0), Math.PI / 2));
  return withCollider(new THREE.Group().add(inner), half);
}

/** An ice bridge over a gorge (`half` its half extents): what is left of the ice after the gorge's floor fell away, its top level to fly over, its flanks broken and narrowest in the middle, its underside an arch thickening into both walls, hung with icicles; within 2 m of its collider's box where a ship meets it from above. */
export function iceBridge(half: THREE.Vector3): THREE.Group {
  const r = new Randomizer(5187);
  const lumps = new Noise(5189);
  // its top on the box, its flanks and underside worn in from it, reaching past the box's ends into the ice
  const body = new THREE.BoxGeometry(half.x * 2.3, half.y * 2, half.z * 2, 36, 6, 12);
  const at = body.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const out = Math.min(1, Math.abs(x) / half.x);
    const down = (half.y - y) / (2 * half.y);
    const rough = lumps.fractal(x / 420, y / 260, z / 420, 3);
    const flank = Math.abs(z) / half.z;
    at.setXYZ(i, x, y - down * down * 260 * out * out * out + rough * (y > half.y - 1 ? 30 : 200), z * (1 - (0.05 + 0.13 * down) * (1 - out * out)) + Math.sign(z) * flank * flank * rough * 240);
  }
  body.computeVertexNormals();
  const parts = [body.toNonIndexed()];
  for (let k = 0; k < 12; k++) parts.push(rotateX(new THREE.ConeGeometry(r.range(20, 50), r.range(60, 140), 6), Math.PI).translate(r.range(-half.x * 0.5, half.x * 0.5), -half.y - 40, r.range(-half.z * 0.6, half.z * 0.6)).toNonIndexed());
  const mesh = new THREE.Mesh(groundUv(mergeGeometries(parts.map(noUv))), iceMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  return withCollider(new THREE.Group().add(mesh), half);
}

/**
 * A clone's pad (`half` its half extents, its top the deck): a landing deck with its corners cut
 * off, worn steel plates in a rim of hazard paint, its circle and number painted on, lamps along
 * the edge; under it a skirt of plating with the printer's vats and its pipes, on girders frozen
 * into a stub of the ice left standing when the ground round it was cut away.
 */
export function clonePad(half: THREE.Vector3): THREE.Group {
  const r = new Randomizer(5192);
  const lumps = new Noise(5193);
  const group = new THREE.Group();
  const [w, top] = [half.x, half.y];
  const deckAt = (y: number, wide: number): Storey => ({ y, wide, fore: -wide, aft: wide, nose: wide * 0.42, heel: wide * 0.42 });
  const cap = (at: Storey): Face[] => {
    const c = storeyCorners(at);
    return [[0, 1, 2, 3], [0, 3, 4, 7], [4, 5, 6, 7]].map(([a, b, d, e]) => [c[a], c[b], c[d], c[e]] as const);
  };
  // its deck: the Navy's plates, laid so their tops are the pad's
  const deck = cap(deckAt(top - ARMOR.lift, w)).flatMap((face) => skin(r, face, evenRows(3), [], ARMOR, ARMOR_TILE));
  group.add(...armorMeshes({ plates: deck, bared: cap(deckAt(top - 40, w)) }, 0.6));
  // its rim, and the skirt under it drawn in
  const rim = [...sides(storeyCorners(deckAt(top - 46, w)), storeyCorners(deckAt(top, w)))];
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), emissive: 0x3a3000, emissiveIntensity: 0.6 });
  group.add(new THREE.Mesh(boxUv(quads(rim), 120), hazard));
  const skirt = armored(r, [deckAt(top - 260, w * 0.72), deckAt(top - 46, w * 0.96)], 214);
  group.add(...armorMeshes(skirt, 0.3));
  // the circle a clone's ship is printed over, and the lamps
  const ring = rotateX(new THREE.RingGeometry(w * 0.62, w * 0.67, 48), -Math.PI / 2).translate(0, top + 2, 0).toNonIndexed();
  const ticks = Array.from({ length: 4 }, (_, k) => rotateY(block(w * 0.2, 3, 26, w * 0.78, top + 2, 0), (k * Math.PI) / 2));
  group.add(new THREE.Mesh(mergeGeometries([ring, ...ticks].map(noUv)), new THREE.MeshStandardMaterial({ color: 0xc9c4b4, roughness: 0.85, emissive: 0x4a4840 })));
  const corners = storeyCorners(deckAt(top, w - 18));
  const lamps = corners.flatMap((a, k) => [0, 0.5].map((t) => a.clone().lerp(corners[(k + 1) % 8], t))).map((p) => block(14, 10, 14, p.x, top + 5, p.z));
  group.add(new THREE.Mesh(mergeGeometries(lamps), glowing(1.7, 1.05, 0.28)));
  // the printer's vats hung under the skirt, their pipes, and the girders into the ice
  const works: THREE.BufferGeometry[] = [];
  for (const [k, side] of [[0, 1], [1, 1], [2, 1], [0, -1], [1, -1]] as const) works.push(new THREE.CapsuleGeometry(74, 150, 6, 14).translate(side * w * 0.8, top - 210, (k - 1) * 230).toNonIndexed(), block(60, 24, 24, side * w * 0.72, top - 140, (k - 1) * 230));
  for (const x of [-1, 1]) for (const z of [-1, 1]) works.push(...lattice(new THREE.Vector3(34, 420, 34), 130).map((part) => part.translate(x * w * 0.62, top - 640, z * w * 0.62)));
  group.add(plated(works, patchedPlating('clone-pad', { seed: 5101, tint: 0x8c9480, texts: ['UEN', 'PRINT BAY', 'KEEP CLEAR'] }), 0.5));
  // the stub of ice, rough and wider towards its foot
  const foot = top - 250;
  const stub = new THREE.CylinderGeometry(w * 0.66, w * 1.02, foot + half.y, 40, 24, true).translate(0, (foot - half.y) / 2, 0);
  const at = stub.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const out = 1 + 0.55 * lumps.fractal(x / 380, y / 300, z / 380, 4) * Math.min(1, (foot - y) / 160 + 0.25);
    at.setXYZ(i, x * out, y, z * out);
  }
  stub.computeVertexNormals();
  const ice = new THREE.Mesh(groundUv(stub.toNonIndexed()), iceMaterial());
  ice.castShadow = ice.receiveShadow = true;
  group.add(ice);
  return withCollider(group, half);
}
