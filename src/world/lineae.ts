import * as THREE from 'three';
import { DUST_TILE, groundMaterial, MACRO_TILE, macroUv, reliefGround, withCollider } from './boneyard';
import { boxUv } from '../view/surfaces';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { fightRelief, GROUND_CELL, GROUND_HALF, groundRelief, lineaeTones, STATION_AT, surfaceHeight } from './europa';
import { CRACK_GROUND_HALF, crackRelief, crackTones, riftHeight, STATION_SPOTS } from './crack';
import type { TracePlan } from './traces';
import { listeningPost } from './valhalla';
import { POST_SITE } from './callisto';

/**
 * How Europa looks, at the Lineae and on the Crack (where things are in world/europa and
 * world/crack): the ground of the field as the piece it collides as (its relief, see Relief) in
 * Europa's ice, one of the brightest surfaces in the system: white with a touch of blue, the
 * double ridges' crests and the chaos's frozen matrix stained the reddish brown of Europa's
 * cracks, the walls of a rift or the Crack the cleanest, bluest ice, broken open last; glossier
 * than dust, so the low sun glints off it, and its shadow side warmed a little by Jupiter's light.
 * The shell beyond, streaked with the same brown, drawn behind everything; the science station.
 */

/** Europa's ice: white (it reflects some two thirds of the light), lit faintly by Jupiter's glow, which is warm. */
const ICE_TINT = 0xffffff;
const EUROPA_GLOW = 0x3a2e22;
/** Ice is smoother than dust: the low sun glints off it. */
const ICE_ROUGHNESS = 0.6;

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
 * the ice's own tones; glossier than dust.
 */
const ICE_FLOOR = 0.35;
/** How steep a face (its normal's height under this) takes its layers from the side instead of from above: steeper than 60°. */
const SIDE_FROM = 0.5;
/**
 * The layers read from the side on a steep face (a rift's walls, which the grid laid on from
 * above would smear into streaks down the wall): along the wall and up it, by whichever of x and
 * z the face looks along more, at the same scales (DUST_TILE, and MACRO_TILE for the photograph,
 * the grime and the patches on the second coordinates, see macroUv).
 */
const sideLayers = () => `
  vec3 iceNormal = normalize(vIceNormal);
  bool iceSide = iceNormal.y < ${SIDE_FROM.toFixed(2)};
  vec2 iceUv = iceSide ? (abs(iceNormal.x) > abs(iceNormal.z) ? vIcePos.zy : vIcePos.xy) / ${DUST_TILE.toFixed(1)} : vMapUv;
  vec2 iceAoUv = iceSide ? vAoMapUv + (iceUv - vMapUv) * ${(DUST_TILE / MACRO_TILE).toFixed(5)} : vAoMapUv;
  diffuseColor *= texture2D( map, iceUv );`;
const ICE_VARYINGS = 'varying vec3 vIcePos;\nvarying vec3 vIceNormal;\n';
function icy(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
  material.roughness = ICE_ROUGHNESS;
  const compile = material.onBeforeCompile;
  material.onBeforeCompile = (shader, renderer) => {
    compile(shader, renderer);
    shader.vertexShader = `${ICE_VARYINGS}${shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\n  vIcePos = position;\n  vIceNormal = normal;')}`;
    // every layer read at the face's own coordinates (the dust's map, then the photograph, grime and patches)
    const layered = shader.fragmentShader.replaceAll('vAoMapUv', 'iceAoUv').replaceAll('vMapUv', 'iceUv').replace('#include <map_fragment>', sideLayers());
    shader.fragmentShader = `${ICE_VARYINGS}${layered.replace(
      '#include <color_fragment>',
      `diffuseColor.rgb = vec3(${ICE_FLOOR.toFixed(2)} + ${(1 - ICE_FLOOR).toFixed(2)} * dot(diffuseColor.rgb, vec3(0.299, 0.587, 0.114)));\n#include <color_fragment>`,
    )}`;
  };
  const key = material.customProgramCacheKey();
  material.customProgramCacheKey = () => `${key}-ice`;
  return material;
}

/** A ground of Europa's ice on `relief`, its tones from `paint`, the traces of `traces` on it. */
function iceGround(half: THREE.Vector3, relief: (x: number, z: number) => number, paint: (x: number, z: number, color: THREE.Color) => void, traces: TracePlan): THREE.Group {
  const group = reliefGround(half, relief, ICE_TINT, EUROPA_GLOW, { cell: GROUND_CELL, shade: paint, traces });
  // the ground's tiles share one material: made icy once
  const materials = new Set<THREE.MeshStandardMaterial>();
  group.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial) materials.add(object.material);
  });
  materials.forEach(icy);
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
export const europaGround = (half: THREE.Vector3): THREE.Group => iceGround(half, groundRelief, lineaePaint(false), LINEAE_TRACES);

/** The ground of the Lineae as a world fought over (see world/europa, fightHeight): the same ice with the chaos's rafts east of the Crack. */
export const lineaeGround = (half: THREE.Vector3): THREE.Group => iceGround(half, fightRelief, lineaePaint(true), LINEAE_TRACES);

/** The race world's ground on the Crack (see world/crack): the same ice on its rift, along its longer box. */
export const crackGround = (half: THREE.Vector3): THREE.Group => iceGround(half, crackRelief, crackPaint, CRACK_TRACES);

/** The science station on the Crack's floor the one site at the Lineae, its crews' tracks along the floor and up onto the ice (see world/traces). */
const LINEAE_TRACES: TracePlan = { seed: 4300, sites: [{ x: STATION_AT.x, z: STATION_AT.z, size: POST_SITE, busy: 0.6, pads: 2 }] };
/** On the Crack the station on its floor and the Rockborn's outposts on its eastern rim, a road from each to the nearest other a rover or a crawler can reach, round the rift's walls by a valley head. */
const CRACK_TRACES: TracePlan = { seed: 4301, sites: STATION_SPOTS.map(({ x, z }, k) => ({ x, z, size: POST_SITE, busy: k ? 0.35 : 0.6, pads: 1 })) };

/** The slab's ice: the rift walls' clean blue-white, its faces lumpy by up to SLAB_LUMP (3 m). */
const SLAB_TINT = 0xd6e8ff;
const SLAB_LUMP = 60;
/**
 * How far the slab's broken shape lies inside its collider box at most (units): its long sides
 * broken back by up to SIDE_BREAK (12 m) where it tore from the shelf it fell from, chipped
 * deeper at its corners; its top tilted by up to TILT (3 m) from one side to the other as it
 * settled, sagging SAG (3 m) over its span and warped by up to WARP (4 m) along it; its ends,
 * buried in the rift's walls, ragged by up to END_BREAK (15 m); its underside broken off in
 * chunks up to UNDERSIDE (10 m). Inside the box only: what is solid never stands out of what is
 * drawn by more than these, and nothing drawn stands out of what is solid.
 */
const SIDE_BREAK = 240;
const TILT = 60;
const SAG = 60;
const WARP = 80;
const END_BREAK = 300;
const UNDERSIDE = 200;
/** The layers the ice froze in, seen on its broken sides (units, 7.5 m each), each set back or standing out by up to STRATUM_STEP (2.5 m). */
const STRATUM = 150;
const STRATUM_STEP = 50;
/** The cracks across its top where it broke as it fell: how many, how deep and wide at most (units: 4 m, 6 m). */
const CRACKS = 7;
const CRACK_DEPTH = 80;
const CRACK_WIDTH = 120;
/** The grid the slab is built on (units: 2.5 m across the rift, 5 m along it, 2.5 m up, three rows to a layer). */
const SLAB_CELL = [50, STRATUM / 3, 100] as const;
const lumps = new Noise(6010);
const breaks = new Noise(6011);

/**
 * A slab of ice fallen across the rift (see world/crack, BRIDGE_HALF), in its box's frame: a raft
 * of ice broken off a shelf, inside its collider box. Its outline ragged, its long sides broken
 * back along the layers the ice froze in, its corners chipped, its top tilted and sagging over
 * the span with cracks across it where it broke as it fell, every face lumpy; in the ground's
 * layers of ice. Every point is pushed in from the box by what lies at its place on each face it
 * lies on, the same wherever faces meet, so no seam opens.
 */
export function iceSlab(half: THREE.Vector3): THREE.Group {
  const [cx, cy, cz] = SLAB_CELL;
  const geometry = new THREE.BoxGeometry(half.x * 2, half.y * 2, half.z * 2, Math.round((half.x * 2) / cx), Math.max(2, Math.round((half.y * 2) / cy)), Math.round((half.z * 2) / cz));
  const position = geometry.getAttribute('position');
  // the cracks across the top, each wandering along z about a line across the rift
  const cracks = Array.from({ length: CRACKS }, (_, k) => ({ at: (-0.8 + (1.6 * (k + 0.5)) / CRACKS) * half.x + breaks.sample(k * 3.1, 0.5, 0) * 600, depth: CRACK_DEPTH * (0.4 + 0.6 * Math.abs(breaks.sample(k * 1.7, 2.5, 0))), wander: k * 5.3 }));
  const crackAt = (x: number, z: number) => {
    let deepest = 0;
    for (const { at, depth, wander } of cracks) {
      const line = at + 260 * breaks.fractal(wander, z / 1500, 0.7, 2);
      deepest = Math.max(deepest, depth * Math.max(0, 1 - Math.abs(x - line) / (CRACK_WIDTH / 2)));
    }
    return deepest;
  };
  // how far a long side is broken back at a point: torn along its length, set back layer by layer, deepest at the corners
  const sideBreak = (x: number, y: number, side: number) => {
    const torn = 0.5 + 0.5 * breaks.fractal(x / 1400, side * 7.7, 1.3, 4);
    const layer = Math.floor((y + half.y) / STRATUM);
    const stratum = STRATUM_STEP * breaks.sample(layer * 2.3, side * 3.1 + x / 2500, 4.2);
    const calved = STRATUM_STEP * breaks.fractal(x / 700, y / 300, side * 5.3, 2);
    const corner = Math.max(0, Math.abs(x) / half.x - 0.82) / 0.18;
    return Math.min(SIDE_BREAK, SIDE_BREAK * 0.5 * torn + 2 * STRATUM_STEP + stratum + calved + SIDE_BREAK * 0.4 * corner * corner);
  };
  // the box drawn in towards its middle, all of it alike (a point inside moves as the face over
  // it does, so no face folds over the next): along z by its long sides' breaks, along x by its
  // ends', down from its top by how it settled; then each face's lumps, smaller than a cell
  const on = (value: number, extent: number) => Math.abs(value) >= extent - 1;
  for (let i = 0; i < position.count; i++) {
    const x = position.getX(i);
    const y = position.getY(i);
    const z = position.getZ(i);
    const sz = Math.sign(z) || 1;
    const sx = Math.sign(x) || 1;
    const endBreak = END_BREAK * (0.5 + 0.5 * breaks.fractal(z / 1200, y / 600, sx * 9.1, 3));
    // the top settled tilted across the rift and sags over the span, cracked; the underside stays
    const settle = TILT * (0.5 - (0.5 * z) / half.z) + SAG * (1 - (x / half.x) * (x / half.x)) + WARP * (0.5 + 0.5 * breaks.fractal(x / 1800, 6.1, z / 6000, 2)) + crackAt(x, z);
    let px = x * (1 - endBreak / half.x);
    // its underside broken off in chunks, hanging lower and higher
    const chunks = UNDERSIDE * (0.5 + 0.5 * breaks.fractal(x / 1100, z / 900, 3.7, 3));
    let py = y - settle * ((y + half.y) / (2 * half.y)) + chunks * ((half.y - y) / (2 * half.y));
    let pz = z * (1 - sideBreak(x, y, sz) / half.z);
    const lump = SLAB_LUMP * (0.5 + 0.5 * lumps.fractal(x / 900, y / 900, z / 900, 3));
    if (on(z, half.z)) pz -= sz * lump * 0.5;
    if (on(y, half.y)) py -= Math.sign(y) * lump * (y > 0 ? 0.6 : 0.7);
    if (on(x, half.x)) px -= sx * lump * 0.3;
    position.setXYZ(i, px, py, pz);
  }
  geometry.computeVertexNormals();
  const mesh = new THREE.Mesh(macroUv(boxUv(geometry, DUST_TILE), 0.5, DUST_TILE), icy(groundMaterial(SLAB_TINT, EUROPA_GLOW, 0.04)));
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  return withCollider(new THREE.Group().add(mesh), half);
}

/** The science station's plating: an outfit's white, its stencils, worn by the cold. */
const STATION_PAINT = { key: 'europa-station', seed: 6101, tint: 0xd8d6cc, texts: ['EUROPA SCIENCE', 'OCEAN PROBE 4', 'LIFE?', 'KEEP OUT', 'DEEP STATION'] };

/** The science station on the Crack's floor (see world/europa): the listening post's build in the outfit's white. */
export const scienceStation = (half: THREE.Vector3): THREE.Group => listeningPost(half, STATION_PAINT);

/** Europa's colors beyond the field: white ice, streaked with reddish brown where the shell cracked, in long bands. */
const SHELL = new THREE.Color(0.8, 0.83, 0.88);
const STREAK = new THREE.Color(0.45, 0.29, 0.19);
const streaks = new Noise(6008);

/** Long ridged bands stained brown, the ice between white; the Lineae's Crack and ridges in their own stain. */
const paintShell = (stained: (x: number, z: number) => number) => (x: number, z: number, color: THREE.Color) =>
  color.copy(SHELL).lerp(STREAK, Math.min(1, Math.max(stained(x, z), Math.max(0, streaks.fractal(x / 200000, 0.3, z / 15000, 3) - 0.2) * 1.5)));

/** The shell beyond the field's ground, from 3.4 km out to its horizon some 25 km away, drawn behind everything. */
export function europa(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, paintShell((x, z) => lineaeTones(x, z, false, tones).stain), EUROPA_GLOW);
}

/** The shell around the race world's ground (see world/crack), from 2.5 km out to some 35 km away, the rift running on beyond the ground's end. */
export function crackBeyond(): THREE.Group {
  return moonBeyond(CRACK_GROUND_HALF.x, 35 * 20000, riftHeight, paintShell((x, z) => crackTones(x, z, tones).stain), EUROPA_GLOW);
}
