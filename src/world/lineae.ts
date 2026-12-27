import * as THREE from 'three';
import { DUST_TILE, groundBody, groundMaterial, steepSides, macroUv, reliefGround, withCollider } from './boneyard';
import { boxUv } from '../view/surfaces';
import { moonBeyond } from './horizon';
import { type ErodedForm, erodedLevels } from './eroded';
import { hollowed, raftBlocks, standingRafts } from './rafts';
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
export function icy(material: THREE.MeshStandardMaterial): THREE.MeshStandardMaterial {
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
  let drawn = relief;
  if (chaos) {
    const { rafts, ground } = chaos;
    const standing = new Set(standingRafts(rafts, ground));
    // where a raft stands as a block, the scree at its foot, never more than the relief
    drawn = (x, z) => {
      const share = ground.share(x, z);
      return share > 0 ? Math.min(relief(x, z), ground.plain(x, z) + ground.chaos(x, z, standing) * share) : relief(x, z);
    };
  }
  const group = reliefGround(half, drawn, ICE_TINT, { soil: 'ice', cell: GROUND_CELL, shade: paint, traces, stands });
  // the ground's tiles share one material: made icy once (the stones on it carry no map, its litter is no ice)
  const materials = new Set<THREE.MeshStandardMaterial>();
  group.traverse((object) => {
    if (object instanceof THREE.Mesh && object.material instanceof THREE.MeshStandardMaterial && object.material.map && !object.material.userData.litter) materials.add(object.material);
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

/** Broken ice: the rift walls' clean blue-white. */
const SLAB_TINT = 0x8ea6bc;
/** Broken ice stands bright in the sun: its faces take this share of the tint, so their scoops show and never wash out to white. */
const SLAB_LIGHT = 0.85;
const breaks = new Noise(6011);
/** Plates of ice broken off a rift's walls (see world/crack, ICE_FORMS), drawn about the middle of the box their piece is placed by, `half` its half extents: bluer where they are broken deep, their layers frozen in more or less dirt, some of them grey. */
export function icePlates(form: ErodedForm, { middle, half }: { middle: THREE.Vector3; half: THREE.Vector3 }): THREE.Group {
  const drawn = erodedLevels(form, (geometry) => {
    geometry.scale(20, 20, 20);
    const position = geometry.getAttribute('position');
    const dirt = new Float32Array(position.count * 3);
    const tone = new THREE.Color();
    for (let i = 0; i < position.count; i++) {
      const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
      const layer = y + 0.3 * x + 300 * breaks.fractal(x / 1500, 3.1, z / 1500, 2);
      const clean = Math.min(1, 0.72 + 0.9 * Math.max(0, breaks.sample(0.3, layer / 260, 7.7) + 0.35));
      const deep = Math.max(0, breaks.fractal(x / 700, y / 700, z / 700, 2) + 0.1);
      hollowed(deep, tone.setRGB(clean, clean * 0.985, clean * 0.96 + 0.03).multiplyScalar(SLAB_LIGHT)).toArray(dirt, i * 3);
    }
    geometry.setAttribute('color', new THREE.Float32BufferAttribute(dirt, 3));
    geometry.translate(-middle.x, -middle.y, -middle.z);
    return groundBody(geometry, SLAB_TINT, 'ice', icy);
  });
  return withCollider(new THREE.Group().add(drawn), half);
}

/** Europa's colors beyond the field: its ice as light as the near ground is seen on average (frost, bare ice and its hollows together: SHELL_LIGHT), so the two meet without an edge, streaked with reddish brown where the shell cracked, in long bands. */
const SHELL_LIGHT = 0.2;
const SHELL = ICE.clone().multiplyScalar(SHELL_LIGHT);
const STREAK = STAIN.clone().multiplyScalar(SHELL_LIGHT);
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
