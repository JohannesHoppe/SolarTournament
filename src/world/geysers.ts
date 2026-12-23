import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { soften, block, lattice, macroUv, noUv, patchedPlating, PLATING_TILE, reliefGround, withCollider } from './boneyard';
import { boxUv, industrialSurface, signTexture, surfaced } from '../view/surfaces';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import { behindAll, moonBeyond } from './horizon';
import { Noise } from './noise';
import { hazeUniforms } from '../view/haze';
import { litWindows, type Pane } from '../view/windows';
import type { Jets } from './plumes';
import { sleeveSign } from './fittings';
import type { Stand } from './footing';
import { GEYSER_HEIGHT, GEYSER_RADIUS, GEYSERS_AT, GROUND_HALF, groundRelief, MEMORIAL_HALF, memorialPlacement, MEMORIAL_SINK, MEMORIAL_SITE, NEPTUNE_AT, NEPTUNE_SIZE, STATION_AT, surfaceHeight } from './triton';
import type { TracePlan } from './traces';

/**
 * How Memorial on Triton looks (where things are in world/triton): the ground of the field as the
 * piece it collides as (its relief, see Relief), the crater floor's photograph tinted to Triton's
 * pinkish nitrogen ice; the Navy's Memorial Station, the listening post's build in the Navy's
 * oldest grey; the geysers, columns of dark dust bending with the thin wind at their tops; the
 * plain beyond with its dark streaks, drawn behind everything; and Neptune in the sky.
 */

/** Triton's nitrogen ice lit by Neptune's glow. */
const TRITON_GLOW = 0x48404a;

/** The ground of the field in its box's frame (`half` its half extents), on the relief world/triton gives, in the plain's tones (see reliefGround). */
export const tritonGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, iceTone, TRITON_GLOW, { soil: 'ice', traces: TRITON_TRACES, stands: [memorialStand()] });

/** The Navy's Memorial Station the one site, its pilgrims' landers set down beside it and their prints (see world/traces); Triton's seasonal nitrogen frost and its geysers' dark fallout soften a trace far from the station by half over centuries. */
const TRITON_TRACES: TracePlan = { seed: 4291, sites: [{ x: STATION_AT.x, z: STATION_AT.z, size: MEMORIAL_SITE, busy: 0.4, pads: 2 }], weathering: 0.5 };

/** The Memorial Station's plating: the Navy's oldest grey, its stencils. */
const MEMORIAL_PAINT = { key: 'navy-memorial', seed: 14101, tint: 0x7f8590, texts: ['UEN MEMORIAL STATION', 'NAVY', 'MEMORIAL STATION', 'NEVER FORGET', 'TRITON'] };

/** The station's steel (masts, the dish) and the seed its windows are lit from. */
const MEMORIAL_STEEL_SEED = 14102;
const MEMORIAL_SEED = 14103;
/** What Triton's bright ice throws back at the station's walls. */
const ICE_LIGHT = 0x968e94;
/** How bright the plinth's lamps light the spire at its foot, and how far up half of it is gone (units, 40 m). */
const LAMP_LEVEL = 0.75;
const LAMP_REACH = 800;

/** The station's hall (units: its middle along x, its length, its walls' height, its width) and where its spire's plinth stands along x, half of it to each side. */
const MEMORIAL_HALL = { x: -600, length: 3200, high: 480, across: 1120 };
const MEMORIAL_SPIRE = { x: 1700, half: 450 };

/** The windows along the hall's flanks in the station's frame, the ground at `floor`: half of them dark. */
function memorialPanes(floor: number): Pane[] {
  const hall = MEMORIAL_HALL;
  const r = new Randomizer(MEMORIAL_SEED);
  const panes: Pane[] = [];
  for (const side of [-1, 1]) {
    for (let x = hall.x - hall.length / 2 + 120; x < hall.x + hall.length / 2 - 80; x += 160) {
      for (const y of [floor + 140, floor + 320]) panes.push({ at: new THREE.Vector3(x, y, side * (hall.across / 2 + 6)), half: [44, 32], facing: new THREE.Vector3(0, 0, side), lit: r.nextFloat() < 0.55 });
    }
  }
  return panes;
}

/** The lamps on the plinth's corners, the ground at `floor`. */
const plinthLamps = (floor: number) => [-1, 1].flatMap((sx) => [-1, 1].map((sz) => new THREE.Vector3(MEMORIAL_SPIRE.x + sx * 430, floor + 185, sz * 430)));

/** The station on the plain (see world/footing): the walls' shade, the pools of the plinth's lamps and of the lit windows, the ice its crews banked up against the hall and its wings; the pilgrims keep the plinth clear. */
function memorialStand(): Stand {
  const { position, orientation } = memorialPlacement(0, MEMORIAL_HALF);
  const [hall, spire] = [MEMORIAL_HALL, MEMORIAL_SPIRE];
  const floor = MEMORIAL_SINK - MEMORIAL_HALF.y;
  const glows = memorialPanes(floor).filter((pane) => pane.lit).map(({ at, facing }) => ({ at: at.clone().addScaledVector(facing, 20), light: new THREE.Color(9, 7, 4.6) }));
  const corners = plinthLamps(floor).map((at) => ({ at: at.setY(at.y + 60), light: new THREE.Color(44, 48, 54) }));
  const plinth = [spire.x - spire.half, -spire.half, spire.x + spire.half, spire.half] as const;
  return {
    prints: [
      [hall.x - hall.length / 2, -hall.across / 2, hall.x + hall.length / 2, hall.across / 2],
      ...[-1, 1].map((side) => [hall.x - 1100, side * (hall.across / 2 + 250) - 250, hall.x - 100, side * (hall.across / 2 + 250) + 250] as const),
      plinth,
    ],
    lamps: [...glows, ...corners],
    x: position.x,
    z: position.z,
    rise: position.y - surfaceHeight(position.x, position.z),
    turn: orientation,
    bank: { high: 65, doors: [plinth] },
  };
}

/** The spire's blades: which corner each stands at, how much of its height it still has. */
const SPIRE_BLADES = [{ x: -1, z: -1, high: 1 }, { x: 1, z: -1, high: 1 }, { x: 1, z: 1, high: 0.62 }, { x: -1, z: 1, high: 1 }] as const;
/** How far from the spire's axis a blade's middle stands at the foot and at the top, and half its width there (units). */
const SPIRE_FOOT = 205;
const SPIRE_TOP = 75;
const BLADE_FOOT = 105;
const BLADE_TOP = 32;
/** A blade from its foot at y 0 to `part` of the spire's `high`, narrowing on its way up as the whole one would; a snapped one ends askew. */
function blade(high: number, part: number): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(2, high * part, 2, 1, 24, 1).translate(0, (high * part) / 2, 0);
  const at = geometry.getAttribute('position');
  for (let i = 0; i < at.count; i++) {
    const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
    const wide = BLADE_FOOT + (BLADE_TOP - BLADE_FOOT) * (y / high);
    const torn = part < 1 && y > high * part - 1 ? (x + 0.6 * z) * 130 : 0;
    at.setXYZ(i, x * wide, y + torn, z * wide);
  }
  geometry.computeVertexNormals();
  return geometry.toNonIndexed();
}
/** Leans what stands at the corner (x, z) in towards the spire's axis on its way up `high`. */
const leaning = (x: number, z: number, high: number) => {
  const lean = (SPIRE_TOP - SPIRE_FOOT) / high;
  return new THREE.Matrix4().set(1, x * lean, 0, 0, 0, 1, 0, 0, 0, z * lean, 1, 0, 0, 0, 0, 1);
};

/**
 * The Memorial Station (where it stands in world/triton), in its box's frame (`half` its half
 * extents): the Navy's oldest base, a hall of 160 m under a vault with two wings beside it, rows
 * of small windows, half of them dark; MEMORIAL STATION · NEVER FORGET in blue neon along both its
 * flanks, tubes gone dead; the memorial, a spire of 149 m on its plinth, four blades of hull plate leaning together, one snapped off where it was hit, with a red beacon
 * on top and lamps lighting it from the plinth's corners; a mast with the dish on the hall's roof.
 * All of it in the Navy's oldest grey, patched where it was hit.
 */
export function memorialStation(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  // the ground it stands on in its box's frame: the box is sunk, so what stands on the ground starts here
  const floor = MEMORIAL_SINK - half.y;
  const plated: THREE.BufferGeometry[] = [];
  // the hall, its vault, the wings
  const [hall, spire] = [MEMORIAL_HALL, { ...MEMORIAL_SPIRE, high: 2 * half.y - MEMORIAL_SINK - 220 }];
  // a block standing on the ground, its foundation reaching down into it
  const standing = (x: number, high: number, z: number, cx: number, cz: number) => block(x, high + MEMORIAL_SINK, z, cx, floor + (high - MEMORIAL_SINK) / 2, cz);
  plated.push(standing(hall.length, hall.high, hall.across, hall.x, 0));
  plated.push(rotateZ(new THREE.CylinderGeometry(hall.across / 2, hall.across / 2, hall.length, 20, 1, false, 0, Math.PI), Math.PI / 2).translate(hall.x, floor + hall.high, 0).toNonIndexed());
  for (const side of [-1, 1]) plated.push(standing(1000, 360, 500, hall.x - 600, side * (hall.across / 2 + 250)));
  // the memorial: a square spire on its plinth beyond the hall's end
  plated.push(standing(900, 160, 900, spire.x, 0));
  // four blades of hull plate leaning together, a slot of dark between them, one snapped off where it was hit
  const shaft = mergeGeometries(SPIRE_BLADES.map(({ x, z, high }) => blade(spire.high, high).translate(x * SPIRE_FOOT, 0, z * SPIRE_FOOT).applyMatrix4(leaning(x, z, spire.high)).translate(spire.x, floor + 160, 0)));
  plated.push(shaft);
  const plating = patchedPlating(MEMORIAL_PAINT.key, MEMORIAL_PAINT);
  // the bright ice all round throws its light back at the walls
  plating.emissive.setHex(ICE_LIGHT);
  group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries(plated), PLATING_TILE), 0.4), plating));
  group.add(spireLight(shaft, floor + 160, plating.map));
  // windows along the hall's flanks, half dark, a room behind each (see view/windows)
  group.add(litWindows(memorialPanes(floor)));
  // the mast on the hall's roof and its dish, tilted at the sky
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(MEMORIAL_STEEL_SEED), 2), color: 0x80858c, emissive: 0x26252a });
  const roof = floor + hall.high + hall.across / 2;
  const mastHalf = new THREE.Vector3(60, 300, 60);
  group.add(new THREE.Mesh(boxUv(mergeGeometries(lattice(mastHalf, 150).map((part) => noUv(part.translate(hall.x - 1100, roof + mastHalf.y - 40, 0)))), 400), steel));
  group.add(new THREE.Mesh(rotateZ(rotateX(new THREE.SphereGeometry(300, 20, 6, 0, Math.PI * 2, 0, 0.7), Math.PI).translate(0, 300, 0), -0.5).translate(hall.x - 1100, roof + mastHalf.y * 2 - 40, 0), steel));
  // lamps at the plinth's corners lighting the spire; the beacon
  const lamps = plinthLamps(floor).map(({ x, y, z }) => block(50, 50, 50, x, y, z));
  group.add(new THREE.Mesh(mergeGeometries(lamps), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.85, 0.9, 1).multiplyScalar(2.5), toneMapped: false })));
  group.add(new THREE.Mesh(block(60, 60, 60, spire.x, floor + 160 + spire.high + 30, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(3), toneMapped: false })));
  // the neon along both flanks of the vault, laid on its curve, one sign facing each way
  const neon = new THREE.MeshBasicMaterial({ map: signTexture('MEMORIAL STATION · NEVER FORGET', '#4d91ff', [3, 17]), transparent: true, toneMapped: false });
  for (const side of [-1, 1]) {
    const sign = sleeveSign(2400, 600, () => hall.across / 2 + 8, 0.62);
    if (side < 0) rotateY(sign, Math.PI);
    group.add(new THREE.Mesh(sign.translate(hall.x, floor + hall.high, 0), neon));
  }
  return withCollider(group, half);
}

/**
 * The light the lamps at the plinth's corners throw up the spire (`shaft`, its foot at height
 * `foot`): the plating's own picture added once more, brightest at the foot and falling off
 * upwards as a lamp's light does, half of it gone LAMP_REACH up. No light of the scene's: a
 * change in their number would recompile every lit material.
 */
function spireLight(shaft: THREE.BufferGeometry, foot: number, map: THREE.Texture | null): THREE.Mesh {
  const lit = boxUv(shaft.clone(), PLATING_TILE);
  const position = lit.getAttribute('position');
  const colors = new Float32Array(position.count * 3);
  for (let i = 0; i < position.count; i++) {
    const up = (position.getY(i) - foot) / LAMP_REACH;
    const level = LAMP_LEVEL / (1 + up * up);
    colors.set([level * 0.85, level * 0.92, level], i * 3);
  }
  lit.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  const material = new THREE.MeshBasicMaterial({ map, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.fragmentShader = shader.fragmentShader.replace('#include <map_fragment>', `#include <map_fragment>\n  diffuseColor.rgb = ${soften('diffuseColor.rgb')};`);
  };
  const mesh = new THREE.Mesh(lit, material);
  mesh.userData.shadowless = true;
  return mesh;
}

/** The geysers: dark dust rising at 60 m/s, from 15 m wide at the vent to their column's width, bending with the wind at their tops (see world/plumes, Jets). */
export const TRITON_JETS: Jets = { vents: GEYSERS_AT, reach: GEYSER_HEIGHT, start: 300, end: GEYSER_RADIUS, rise: 1200, wind: new THREE.Vector3(9000, 0, 3000), dark: true, tone: new THREE.Color(0.42, 0.37, 0.34), seed: 14009 };

/** Triton's plain: its pinkish nitrogen ice (it reflects some 70 % of the far sun's light), darker in long streaks the geysers' dust laid down downwind (+x), long and thin. */
const ICE = new THREE.Color(0.46, 0.4, 0.38);
const STREAK = new THREE.Color(0.2, 0.17, 0.16);
const streaks = new Noise(14010);
function iceTone(x: number, z: number, color: THREE.Color) {
  color.copy(ICE).lerp(STREAK, THREE.MathUtils.smoothstep(streaks.fractal(x / 90000, 0.2, z / 12000, 3), 0.15, 0.4));
}

/** Neptune: a little bluer than Uranus's cyan, faint bands. */
const NEPTUNE_COLOR = 0x6fa3dd;

/** The plain beyond the field's ground, from 3.4 km out to its horizon some 25 km away, and Neptune, drawn behind everything. */
export function triton(): THREE.Group {
  const neptune = new THREE.Mesh(new THREE.SphereGeometry(NEPTUNE_SIZE, 64, 32), behindAll(new THREE.MeshStandardMaterial({ color: NEPTUNE_COLOR, roughness: 1, metalness: 0, emissive: 0x08101c })));
  neptune.position.copy(NEPTUNE_AT);
  neptune.userData.shadowless = true;
  return moonBeyond(GROUND_HALF.x, 25 * 20000, surfaceHeight, iceTone, TRITON_GLOW, 'ice').add(neptune);
}
