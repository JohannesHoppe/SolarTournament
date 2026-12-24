import * as THREE from 'three';
import { DUST_TILE, groundMaterial, steepSides, macroUv, reliefGround, withCollider } from './boneyard';
import { boxUv } from '../view/surfaces';
import { moonBeyond } from './horizon';
import { cliff, hollowed, raftBlocks, scoops } from './rafts';
import { Noise } from './noise';
import { fightRafts, fightRelief, GROUND_CELL, GROUND_HALF, groundRelief, lineaeTones, STATION_AT, stationPlacement, surfaceHeight } from './europa';
import { CRACK_GROUND_HALF, crackRafts, crackRelief, crackTones, riftHeight, STATION_SPOTS, stationPlacements } from './crack';
import type { TracePlan } from './traces';
import type { Stand } from './footing';
import { outpostStand, SCIENCE_STATION } from './outposts';
import { POST_HALF, POST_SITE } from './callisto';

/**
 * How Europa looks, at the Lineae and on the Crack (where things are in world/europa and
 * world/crack): the ground of the field as the piece it collides as (its relief, see Relief) in
 * Europa's ice, one of the brightest surfaces in the system: white with a touch of blue, the
 * double ridges' crests and the chaos's frozen matrix stained the reddish brown of Europa's
 * cracks, the walls of a rift or the Crack the cleanest, bluest ice, broken open last; glossier
 * than dust, so the low sun glints off it, and its shadow side warmed a little by Jupiter's light.
 * The shell beyond, streaked with the same brown, drawn behind everything; the science station.
 */

/** Europa's ice before its layers and tones (see icy): white. */
const ICE_TINT = 0xffffff;
/** Ice is smoother than dust: the low sun glints off it. */
const ICE_ROUGHNESS = 0.92;

/** The ice's tones over the ground's grain (see icy): plain ice, the cleanest ice in a rift's walls, a little bluer, and the stain of the cracks. */
const ICE = new THREE.Color(0.96, 1, 1.06);
const FRESH = new THREE.Color(0.8, 0.95, 1.14);
const STAIN = new THREE.Color(0.72, 0.47, 0.33);
const tones = { stain: 0, fresh: 0 };
const grain = new Noise(6009);

/** A tone of the ice from `stain` and `fresh` (see lineaeTones), mottled a little at `x`, `z`. */
function iceTone(x: number, z: number, color: THREE.Color) {
  const mottle = 0.06 * grain.fractal(x / 2500, 0.4, z / 2500, 2);
  return color.copy(ICE).lerp(FRESH, tones.fresh * 0.8).lerp(STAIN, Math.min(1, tones.stain + mottle));
}

/**
 * The ground's layers (see groundMaterial) made ice: their grain kept but not their dust's warm
 * hue, and lifted towards white (ICE_FLOOR of the light at the least, the grain the rest), before
 * the ice's own tones; glossier than dust. Europa's ice reflects some two thirds of the light
 * (ICE_LIGHT): pale against the black, never glaring.
 */
const ICE_FLOOR = 0.35;
const ICE_LIGHT = 0.6;
function icy(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.roughness = ICE_ROUGHNESS;
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.fragmentShader = shader.fragmentShader.replace(
      '#include <color_fragment>',
      `diffuseColor.rgb = ${ICE_LIGHT.toFixed(2)} * vec3(${ICE_FLOOR.toFixed(2)} + ${(1 - ICE_FLOOR).toFixed(2)} * dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));\n#include <color_fragment>`,
    );
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}-ice`;
  return material;
}

/** A raft's tone: the shell's plain ice on its top, the clean blue of ice broken open down its sides, the deeper the bluer. */
const raftPaint = (x: number, z: number, broken: number, color: THREE.Color) => {
  tones.stain = 0;
  tones.fresh = Math.min(1, broken * 1.5);
  iceTone(x, z, color);
  if (broken > 0) hollowed(broken, color).multiplyScalar(SLAB_LIGHT);
};

/** A ground of Europa's ice on `relief`, its tones from `paint`, the traces of `traces` on it, the rafts of a `chaos` standing on it as blocks (see world/rafts). */
function iceGround(half: THREE.Vector3, relief: (x: number, z: number) => number, paint: (x: number, z: number, color: THREE.Color) => void, traces: TracePlan, stands: readonly Stand[], chaos?: ReturnType<typeof crackRafts>): THREE.Group {
  const group = reliefGround(half, relief, ICE_TINT, { soil: 'ice', cell: GROUND_CELL, shade: paint, traces, stands });
  // the ground's tiles share one material: made icy once (the stones on it carry no map)
  const materials = new Set<THREE.MeshStandardMaterial>();
  group.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && object.material.map) materials.add(object.material);
  });
  materials.forEach(icy);
  if (chaos) {
    const ice = icy(steepSides(groundMaterial(ICE_TINT, 0.04, DUST_TILE, 'ice'), 'ice'));
    ice.vertexColors = true;
    group.add(raftBlocks(chaos.rafts, chaos.ground, ice, raftPaint, (geometry) => macroUv(boxUv(geometry, DUST_TILE), 0.5, DUST_TILE)));
  }
  return group;
}

/** The ground's tones at the Lineae, in the frame of the ground's box (its middle at the field's middle in x and z). */
const lineaePaint = (fought: boolean) => (x: number, z: number, color: THREE.Color) => {
  lineaeTones(x, z, fought, tones);
  return iceTone(x, z, color);
};
/** The ground's tones on the Crack. */
const crackPaint = (x: number, z: number, color: THREE.Color) => {
  crackTones(x, z, tones);
  return iceTone(x, z, color);
};

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/europa gives, on its fine grid (see reliefGround). */
export const europaGround = (half: THREE.Vector3): THREE.Group => iceGround(half, groundRelief, lineaePaint(false), LINEAE_TRACES, stationStand());

/** The ground of the Lineae as a world fought over (see world/europa, fightHeight): the same ice with the chaos's rafts east of the Crack. */
export const lineaeGround = (half: THREE.Vector3): THREE.Group => iceGround(half, fightRelief, lineaePaint(true), LINEAE_TRACES, stationStand(), fightRafts());

/** The race world's ground on the Crack (see world/crack): the same ice on its rift, along its longer box. */
export const crackGround = (half: THREE.Vector3): THREE.Group => iceGround(half, crackRelief, crackPaint, CRACK_TRACES, stationPlacements(0, POST_HALF).map((at) => outpostStand(at, riftHeight, SCIENCE_STATION)), crackRafts());

/** The station's footing on the Crack's floor at the Lineae. */
const stationStand = () => [outpostStand(stationPlacement(0, POST_HALF), surfaceHeight, SCIENCE_STATION)];

/** The science station on the Crack's floor the one site at the Lineae, its crews' tracks along the floor and up onto the ice (see world/traces). */
const LINEAE_TRACES: TracePlan = { seed: 4300, sites: [{ x: STATION_AT.x, z: STATION_AT.z, size: POST_SITE, busy: 0.6, pads: 2 }] };
/** On the Crack the station on its floor and the Rockborn's outposts on its eastern rim, a road from each to the nearest other a rover or a crawler can reach, round the rift's walls by a valley head. */
const CRACK_TRACES: TracePlan = { seed: 4301, sites: STATION_SPOTS.map(({ x, z }, k) => ({ x, z, size: POST_SITE, busy: k ? 0.35 : 0.6, pads: 1 })) };

/** The fallen blocks' ice: the rift walls' clean blue-white, its faces lumpy. */
const SLAB_TINT = 0x8ea6bc;
/**
 * How far a fallen block's drawn ice lies from its collider box at most anywhere, outside or inside
 * (units, 5 m of its 65 m of ice): a rock collides about where it is seen, so its broken look is
 * relief round the box's faces, never a shape cut deep into it (lineae.test.ts holds it to that).
 */
export const SLAB_BAND = 100;
/**
 * A block's relief within SLAB_BAND (units): its long sides torn back by up to SIDE_TORN where
 * it broke from the shelf it fell from, broken out in scoops and notches up to SIDE_SCOOP deep that meet in
 * sharp ridges (see cliff in world/rafts),
 * chipped by up to CHIP at its corners and along its top edges; its top broken out in scoops of its own up to TOP_SCOOP deep, so its outline is ragged, tilted by up to TILT
 * from one side to the other as it settled, sagging SAG over its span, warped by up to WARP
 * along it, cracked across where it strained as it fell (one every CRACK_EVERY, up to CRACK_DEPTH deep
 * and CRACK_WIDTH wide); its underside broken off in chunks up to UNDERSIDE; its ends, where it broke
 * from the next one, broken out as its sides are, up to END_BREAK; every face lumpy by up to LUMP.
 */
const SIDE_TORN = 40;
const SIDE_SCOOP = 170;
const CHIP = 90;
const TILT = 25;
const SAG = 15;
const WARP = 20;
const TOP_SCOOP = 120;
const CRACK_EVERY = 1750;
const CRACK_DEPTH = 90;
const CRACK_WIDTH = 70;
const UNDERSIDE = 180;
const END_BREAK = 150;
const LUMP = 40;
/** The grid a block is built on (units: 2.5 m across the rift, 5 m along it, 2.5 m up). */
const SLAB_CELL = [50, 50, 100] as const;
/** Broken ice stands bright in the sun: its faces take this share of the tint, so their scoops show and never wash out to white. */
const SLAB_LIGHT = 0.85;
const lumps = new Noise(6010);
const breaks = new Noise(6011);

/**
 * A block of the ice jammed across the rift (see world/crack, BRIDGE_BLOCKS), in its box's frame, the
 * `kind`th of them, each broken in its own way: a piece of a raft broken off a shelf, its faces laid SLAB_BAND outside its collider box and broken back to at most as far inside it:
 * its long sides torn and broken out in scoops, its corners and top edges
 * chipped, its top broken out, tilted and sagging over the span with cracks across it and down its
 * sides where it strained as it fell, its underside in chunks, every face lumpy; in the ground's layers of ice. Every point
 * moves in from the box by what lies over it on each face, the same wherever faces meet, so no
 * seam opens. Its layers froze in more or less dirt, some of them grey.
 */
export function iceBlock(box: THREE.Vector3, kind: number): THREE.Group {
  // where in the noise this block's breaks are read
  const own = kind * 31.7;
  const count = Math.round((2 * box.x) / CRACK_EVERY);
  const half = box.clone().addScalar(SLAB_BAND);
  const [cx, cy, cz] = SLAB_CELL;
  const geometry = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, Math.round((half.x * 2) / cx), Math.max(2, Math.round((half.y * 2) / cy)), Math.round((half.z * 2) / cz));
  const position = geometry.getAttribute('position');
  // the cracks across the top, each wandering along z about a line across the rift
  const cracks = Array.from({ length: count }, (_, k) => ({ at: (-0.85 + (1.7 * (k + 0.5)) / count) * half.x + breaks.sample(k * 3.1 + 0.5 + own, 0.5, 0.5) * 1500, depth: CRACK_DEPTH * (0.4 + 0.6 * Math.abs(breaks.sample(k * 1.7 + own, 2.5, 0))), wander: k * 5.3 + own }));
  const crackAt = (x: number, z: number) => {
    let deepest = 0;
    for (const { at, depth, wander } of cracks) {
      const line = at + 260 * breaks.fractal(wander, z / 1500, 0.7, 2);
      deepest = Math.max(deepest, depth * Math.max(0, 1 - Math.abs(x - line) / (CRACK_WIDTH / 2)));
    }
    return deepest;
  };
  // how far a long side is broken back at a point: in scoops along the whole of it, torn wide on top of them, deepest at the corners
  const sideBreak = (x: number, y: number, side: number) => {
    const torn = SIDE_TORN * (0.5 + 0.5 * breaks.fractal(x / 1400, side * 7.7 + own, 1.3, 4));
    const corner = Math.max(0, Math.abs(x) / half.x - 0.9) / 0.1;
    const edge = Math.max(0, (y - half.y + 100) / 100) * Math.max(0, breaks.sample(x / 500, side * 2.9, 8.1));
    return torn + SIDE_SCOOP * cliff(x, y, side * 40 + own) + CHIP * Math.max(corner * corner, edge);
  };
  // where a crack runs down a long side (0 to 1), wandering a little on its way down
  const fissure = (x: number, y: number, side: number) => {
    let open = 0;
    for (const { at, depth, wander } of cracks) {
      // the deeper ones run all the way down, the others close up on their way
      const down = Math.min(1, Math.max(0, depth / CRACK_DEPTH + 0.35 - (half.y - y) / (2 * half.y)) * 4);
      const line = at + 260 * breaks.fractal(wander, (side * half.z) / 1500, 0.7, 2) + 700 * breaks.fractal(wander + 2.6, y / 900, side * 3.3, 4);
      open = Math.max(open, down * (1 - Math.abs(x - line) / 45));
    }
    return Math.max(0, open);
  };
  // how deep the ice is broken at every point, for its light (see hollowed): a scoop, a notch, a crack
  const deep = new Float32Array(position.count);
  const lump = (x: number, y: number, z: number) => LUMP * (0.5 + 0.5 * lumps.fractal(x / 900, y / 900, z / 900, 3));
  const on = (value: number, extent: number) => Math.abs(value) >= extent - 1;
  const band = (value: number) => Math.min(2 * SLAB_BAND, value);
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const sz = Math.sign(z) || 1;
    const sx = Math.sign(x) || 1;
    // how far in each face lies over this point, within the band: the ends and the long
    // sides stepped and torn, the top settled tilted, sagging and cracked, the underside in chunks
    const end = band(END_BREAK * cliff(z, y, sx * 60 + own) + 20 * (0.5 + 0.5 * breaks.fractal(z / 1200, y / 600, sx * 9.1, 3)) + (on(x, half.x) ? lump(x, y, z) * 0.3 : 0));
    const side = band(sideBreak(x, y, sz) + (on(z, half.z) ? lump(x, y, z) * 0.5 : 0));
    const top = band(TILT * (0.5 - (0.5 * z) / half.z) + SAG * (1 - (x / half.x) * (x / half.x)) + WARP * (0.5 + 0.5 * breaks.fractal(x / 1800, 6.1, z / 6000, 2)) + crackAt(x, z) + TOP_SCOOP * scoops(x * 0.8, z * 0.8, 130 + own) + (on(y, half.y) && y > 0 ? lump(x, y, z) * 0.6 : 0));
    const under = band(UNDERSIDE * (0.2 + 0.2 * breaks.fractal(x / 1100, z / 900, 3.7, 3) + 0.6 * scoops(x * 0.7, z * 0.7, 170 + own)) + (on(y, half.y) && y < 0 ? lump(x, y, z) * 0.7 : 0));
    deep[i] = on(z, half.z) ? Math.max(cliff(x, y, sz * 40 + own), 0.9 * fissure(x, y, sz)) : on(y, half.y) ? 0.4 * scoops(x * 0.8, z * 0.8, (y > 0 ? 130 : 170) + own) : cliff(z, y, sx * 60 + own);
    // a point inside moves by its share of the way to each face, so no face folds over the next
    position.setXYZ(i, x - sx * end * (Math.abs(x) / half.x), y - top * ((y + half.y) / (2 * half.y)) + under * ((half.y - y) / (2 * half.y)), z - sz * side * (Math.abs(z) / half.z));
  }
  // the dirt frozen into its layers: clean ice, now and then a grey band, bluer the deeper a side is broken out
  const dirt = new Float32Array(position.count * 3);
  const tone = new THREE.Color();
  for (let i = 0; i < position.count; i++) {
    const y = position.getY(i) + 40 * breaks.fractal(position.getX(i) / 1500, 3.1, position.getZ(i) / 1500, 2);
    const clean = Math.min(1, 0.72 + 0.9 * Math.max(0, breaks.sample(0.3, y / 95, 7.7) + 0.35));
    hollowed(deep[i], tone.setRGB(clean, clean * 0.985, clean * 0.96 + 0.03).multiplyScalar(SLAB_LIGHT)).toArray(dirt, i * 3);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(dirt, 3));
  geometry.computeVertexNormals();
  const material = icy(steepSides(groundMaterial(SLAB_TINT, 0.04, DUST_TILE, 'ice'), 'ice'));
  material.vertexColors = true;
  const mesh = new THREE.Mesh(macroUv(boxUv(geometry, DUST_TILE), 0.5, DUST_TILE), material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return withCollider(new THREE.Group().add(mesh), box);
}

/** Europa's colors beyond the field: white ice, streaked with reddish brown where the shell cracked, in long bands. */
const SHELL = new THREE.Color(0.8, 0.83, 0.88);
const STREAK = new THREE.Color(0.45, 0.29, 0.19);
const streaks = new Noise(6008);

/** Long ridged bands stained brown, the ice between white; the Lineae's Crack and ridges in their own stain. */
const paintShell = (stained: (x: number, z: number) => number) => (x: number, z: number, color: THREE.Color) =>
  color.copy(SHELL).lerp(STREAK, Math.min(1, Math.max(stained(x, z), Math.max(0, streaks.fractal(x / 200000, 0.3, z / 15000, 3) - 0.2) * 1.5)));

/** The shell beyond the field's ground, from 3.4 km out to its horizon some 25 km away, drawn behind everything. */
export function europa(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, paintShell((x, z) => lineaeTones(x, z, false, tones).stain), 'ice');
}

/** The shell around the race world's ground (see world/crack), from 2.5 km out to some 35 km away, the rift running on beyond the ground's end. */
export function crackBeyond(): THREE.Group {
  return moonBeyond(CRACK_GROUND_HALF.x, 35 * 20000, riftHeight, paintShell((x, z) => crackTones(x, z, tones).stain), 'ice');
}
