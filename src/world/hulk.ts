import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { block, groundUv, macroUv, noUv, patchedPlating, PLATING_TILE, reliefGround, withCollider } from './boneyard';
import { boxUv, hazardSurface, industrialSurface, signTexture, surfaced, wreckInnards } from '../view/surfaces';
import { paint } from './worldship';
import { cos, exp, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Noise } from './noise';
import { CALLISTO_TINT } from './valhalla';
import { BATTLE_GROUND_CELL, battleHeight, battleRelief, CROSS, freshIce, HALL, HALL_Y, HALVES, HULL_HALF, PAD_AT, PAD_HALF } from './battlefield';
import type { TracePlan } from './traces';
import { evenRows, type Face, quads, skin } from './plates';
import type { Stand } from './footing';

/**
 * How Valhalla looks as a world fought over (where things are in world/battlefield): its ground,
 * the dark dust of Callisto with bright ice where the scarps' cliffs and the cruiser's furrow
 * laid it bare; the cruiser Steadfast's two halves in the Navy's old grey-olive, sooted at their
 * torn ends, frost on their backs, the frames and cable runs of their halls lit by the last
 * emergency lamps, her name still on her flanks and in neon on the bridge tower, a tube or two
 * dead; the ice bridges over the gorges; the clones' pads round the edge.
 */

/** The Navy's plating as the cruiser wears it: grey-olive, stencilled, patched; and sooted where she broke. */
const NAVY = { seed: 5180, tint: 0x7f877a, texts: ['UEN', 'STEADFAST', 'BC-07', 'DECK 4', 'DAMAGE CONTROL', 'NO ENTRY', 'FRAME 212'] };
const SOOT = { seed: 5181, tint: 0x3b3936, texts: ['UEN', 'BC-07', 'HULL BREACH'] };
/** Ice: frost on the cruiser's back, the bridges over the gorges; bright, cold, a little blue. */
const ICE_GLOW = 0x34373a;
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

/** Old neon: dark for a moment now and then, lit for good where motion is to be reduced. */
const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function failing(material: THREE.MeshBasicMaterial, mesh: THREE.Mesh) {
  if (reducedMotion) return;
  let darkUntil = 0;
  mesh.onBeforeRender = () => {
    const now = performance.now();
    if (now > darkUntil + 400 && Math.random() < 0.01) darkUntil = now + 40 + Math.random() * 260;
    material.opacity = now < darkUntil ? 0.2 : 1;
  };
}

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
  new THREE.MeshStandardMaterial({ map: frostTexture(), roughness: 0.75, metalness: 0, emissive: ICE_GLOW, ...(laid && { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) });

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
  const armor = patchedPlating('steadfast-armor', { ...NAVY, even: 0.8 });
  armor.vertexColors = true;
  group.add(new THREE.Mesh(macroUv(mergeGeometries(plates), bow ? 0.2 : 0.7, ARMOR_TILE), armor));
  // what the bright ground throws back into the shade reaches the frames and decks as it does the plating
  const bare = surfaced(wreckInnards(), 1.5);
  const inside = new THREE.MeshStandardMaterial({ ...bare, color: 0x9a9a88, emissive: 0x8c8878, emissiveMap: bare.map, emissiveIntensity: 0.3 });
  group.add(new THREE.Mesh(boxUv(mergeGeometries([...innards, quads(bared)].map(noUv)), 400), inside));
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

/** The bridge tower on the stern half's back (`half` its half extents): plated, its windows dark but for two lit by emergency power, her name over them in neon gone half dead, a mast with a beacon. */
export function cruiserTower(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.add(plated([block(half.x * 2, half.y * 2, half.z * 2), block(half.x * 2.3, 40, half.z * 2.2, 0, half.y * 0.4, 0)], patchedPlating('steadfast', NAVY), 0.4));
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.15, metalness: 0.6 });
  group.add(new THREE.Mesh(block(10, 120, half.z * 1.7, -half.x - 5, half.y * 0.55, 0), glass));
  group.add(new THREE.Mesh(mergeGeometries([block(12, 100, 160, -half.x - 6, half.y * 0.55, -200), block(12, 100, 160, -half.x - 6, half.y * 0.55, 260)]), glowing(1.6, 1.1, 0.55)));
  // flat: either face, never both, so one pass
  const neon = new THREE.MeshBasicMaterial({ map: signTexture('STEADFAST', '#4d91ff', [2, 6]), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });
  // on the tower's plating, a hair off it, never a board standing off its face
  const sign = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(half.z * 1.8, half.z * 0.45), -Math.PI / 2).translate(-half.x - 1.5, half.y * 0.05, 0), neon);
  failing(neon, sign);
  group.add(sign);
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(5186), 2), color: 0x6f736f });
  group.add(new THREE.Mesh(boxUv(block(16, 500, 16, half.x * 0.4, half.y + 250, 0), 400), steel));
  group.add(new THREE.Mesh(block(30, 30, 30, half.x * 0.4, half.y + 510, 0), glowing(3, 0.3, 0.2)));
  return withCollider(group, half);
}

/** A turret on the bow half's back (`half` its half extents): a plated drum with two barrels, one snapped short. */
export function cruiserTurret(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const drum = new THREE.CylinderGeometry(half.x, half.x * 1.05, half.y * 2, 18).toNonIndexed();
  group.add(plated([drum, block(half.x * 1.4, half.y, half.z * 1.2, -half.x * 0.3, half.y * 0.5, 0)], patchedPlating('steadfast', NAVY), 0.7));
  const barrels = [-1, 1].map((side) => rotateZ(new THREE.CylinderGeometry(14, 18, side < 0 ? 700 : 320, 10), Math.PI / 2).translate(-half.x - (side < 0 ? 350 : 160), half.y * 0.3, side * 80).toNonIndexed());
  group.add(plated(barrels, patchedPlating('steadfast-soot', SOOT), 0.2));
  return withCollider(group, half);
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

/** A clone's pad (`half` its half extents, its top the deck): a deck of steel on a plated pedestal sunk into the ice, a hazard ring, lamps round its edge. */
export function clonePad(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.add(plated([block(half.x * 1.9, half.y * 2 - 40, half.z * 1.9, 0, -20, 0)], patchedPlating('navy-post', { seed: 5101, tint: 0x8c9480, texts: ['UEN', 'PRINT BAY', 'KEEP CLEAR'] }), 0.5));
  const steel = industrialSurface(5188);
  const deck = new THREE.MeshStandardMaterial({ ...surfaced(steel, 1), color: 0x5d6068, emissive: 0x6a7080, emissiveMap: steel.map, emissiveIntensity: 0.35 });
  group.add(new THREE.Mesh(boxUv(block(half.x * 2, 40, half.z * 2, 0, half.y - 20, 0), 400), deck));
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), emissive: 0x3a3000, emissiveIntensity: 0.6 });
  const stripes = [-1, 1].flatMap((side) => [block(half.x * 2, 4, 60, 0, half.y + 2, side * (half.z - 30)), block(60, 4, half.z * 2 - 120, side * (half.x - 30), half.y + 2, 0)]);
  group.add(new THREE.Mesh(boxUv(mergeGeometries(stripes), 120), hazard));
  const lamps = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => block(30, 20, 30, sx * (half.x - 15), half.y + 10, sz * (half.z - 15))));
  group.add(new THREE.Mesh(mergeGeometries(lamps), glowing(3, 1.86, 0.45)));
  return withCollider(group, half);
}
