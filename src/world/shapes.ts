import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import type { TemplateSet } from './asteroids';
import { canvas, toTexture } from '../view/textures';
import {
  boxUv,
  foilSurface,
  LIVERY_FAIRING,
  LIVERY_LINING,
  LIVERY_STAGE,
  LOGO_LIGHT,
  logoSign,
  networkLivery,
  ravagedSurface,
  shine,
  tiledUv,
  solarWing,
  surfaced,
  WING_BACK,
  WING_CELLS_ACROSS,
  WING_CELLS_ALONG,
  WING_FRONT,
  wornSurface,
  type Wear,
} from '../view/surfaces';
import { glintHeld } from '../view/skylight';
import type { Lettering } from '../view/lettering';
import { biodome, domeGlass, frozenGarden } from './biodome';
import { beacons, FAILING_SHARE, frosted, paint, windowMaterials } from './worldship';
import { asin, atan2, cos, hypot, pow, sin } from '../detmath';
import { cylinderGeometry, rotateX, rotateY, rotateZ } from '../detthree';
import { bore, bores } from './nozzle';
import { BUS_DENSITY, CUBIC, ENGINE_SHARE, FAIRING_SHEET, SQUARE, STACK_DENSITY, TANK_WALL, WING_SHEET, type JunkBuild } from './junk';

/**
 * The shapes the arenas are built from besides rock and ice (see world/ice): the junk of a
 * satellite network (see debrisSet) and the hull sections of a wrecked world ship. They carry
 * an invisible collider box whose size is
 * computed, so the collision shape is the same on every browser: an ellipsoid of 90 % of the box
 * for debris (see AsteroidField), the box itself for the hull.
 */

/** The collision ellipsoid of a piece that is no box is this share of its collider box (see AsteroidField). */
export const SHAPE_FILL = 0.9;
/** Seeds of the shapes: fixed, so every browser builds the same debris and hull. */
const DEBRIS_SEED = 7351;
const DEBRIS_COUNT = 8;
/** Mean size of a debris template (units, about 45 m), like the rock templates, so arenas scale both alike. */
const DEBRIS_SIZE = 900;
/** Hull templates are as long as this (units, 100 m) before an arena scales them up. */
const HULL_LENGTH = 2000;
/** A segment of the keel's girder (see keel): its type among the hull's templates, its half extents (units, laid out unscaled: 60 m long, 12 m square). */
export const KEEL_TYPE = 8;
export const KEEL_HALF = new THREE.Vector3(600, 120, 120);
/** The half extents of each hull template's collider box (units, before an arena scales it), in the order of hullSet: a section, a torn section, an engine block, a bridge tower, a truss, the three painted sections, and the keel's segments, whole and ravaged. */
const SECTION_HALF = new THREE.Vector3(HULL_LENGTH * 0.5, HULL_LENGTH * 0.16, HULL_LENGTH * 0.14);
export const HULL_BOXES: readonly THREE.Vector3[] = [
  SECTION_HALF,
  SECTION_HALF,
  new THREE.Vector3(HULL_LENGTH * 0.22, HULL_LENGTH * 0.2, HULL_LENGTH * 0.2),
  new THREE.Vector3(HULL_LENGTH * 0.12, HULL_LENGTH * 0.3, HULL_LENGTH * 0.1),
  new THREE.Vector3(HULL_LENGTH * 0.5, HULL_LENGTH * 0.04, HULL_LENGTH * 0.04),
  SECTION_HALF,
  SECTION_HALF,
  SECTION_HALF,
  KEEL_HALF,
  KEEL_HALF,
];

/** An invisible box whose `fill` (90 % for rock-like pieces, all of it for a box piece) is the collision shape with these semi-axes. */
function collider(semiAxes: THREE.Vector3, fill = SHAPE_FILL): THREE.Mesh {
  const box = new THREE.Mesh(new THREE.BoxGeometry((semiAxes.x * 2) / fill, (semiAxes.y * 2) / fill, (semiAxes.z * 2) / fill));
  box.userData.collider = true;
  box.visible = false;
  return box;
}

/** A deck of windows: lit ones in runs, with dark stretches where the power is out (a wreck's emergency power still runs). */
function windowTexture(seed: number): THREE.CanvasTexture {
  const r = new Randomizer(seed);
  const [element, ctx] = canvas(256, 4);
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, element.width, element.height);
  let lit = true;
  for (let x = 0; x < element.width; x += 4) {
    if (r.nextFloat() < 0.12) lit = !lit;
    if (!lit || r.nextFloat() < 0.2) continue;
    ctx.fillStyle = r.nextFloat() < 0.85 ? '#ffd9a0' : '#9fc4ff';
    ctx.fillRect(x, 0, 3, element.height);
  }
  return tiled(element);
}

/** A drawn canvas as a texture repeated across a surface. */
function tiled(element: HTMLCanvasElement): THREE.CanvasTexture {
  const texture = toTexture(element);
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  return texture;
}

/** How deep seams, rivets and craters look (see surfaced), and how large a tile of plating is (units, 8 m). */
const RELIEF = 2;
const TILE = 160;

/** How large a repeat of the foil's crinkles is on a satellite's bus (units, 10 m). */
const FOIL_TILE = 200;

/** The colors of the junk's hardware (see tint): its dark electronics and mounts, bare metal, white paint and insulation yellowed by the sun, black baffles and nozzles. */
const DARK = 0x34373e;
const METAL = 0x8c9098;
const WHITE = 0x9c9486;
const BLACK = 0x141416;

/**
 * A part of the junk's hardware in its color (one color, or one by the part's own x), for the
 * material that takes its colors from the vertices and carries no texture.
 */
function tint(geometry: THREE.BufferGeometry, color: THREE.ColorRepresentation | ((x: number) => THREE.Color)): THREE.BufferGeometry {
  const part = geometry.index ? geometry.toNonIndexed() : geometry;
  part.deleteAttribute('uv');
  const position = part.attributes.position;
  const colors = new Float32Array(position.count * 3);
  const fixed = typeof color === 'function' ? null : new THREE.Color(color);
  for (let i = 0; i < position.count; i++) (fixed ?? (color as (x: number) => THREE.Color)(position.getX(i))).toArray(colors, i * 3);
  part.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  return part;
}

/**
 * A body of revolution about the x axis through the profile's points [x, radius], x rising (a
 * point given twice makes a sharp edge there), from the angle `start` (at +z, turning towards +y)
 * over `sweep`. Its texture runs around it from `u[0]` to `u[1]` and along it from `v[0]` at the
 * first point's x to `v[1]` at the last's; `inward` faces it inwards (a lining).
 */
function revolve(profile: readonly (readonly [number, number])[], segments: number, options: { start?: number; sweep?: number; u?: readonly [number, number]; v?: readonly [number, number]; inward?: boolean } = {}): THREE.BufferGeometry {
  const { start = 0, sweep = Math.PI * 2, u = [0, 1], v = [0, 1], inward = false } = options;
  const first = profile[0][0];
  const last = profile[profile.length - 1][0];
  const positions: number[] = [];
  const normals: number[] = [];
  const uvs: number[] = [];
  const indices: number[] = [];
  profile.forEach(([x, radius], i) => {
    // the normal in the profile's plane: the mean of the segments on either side that have a length
    let nx = 0;
    let nr = 0;
    for (const [a, b] of [[i - 1, i], [i, i + 1]]) {
      if (a < 0 || b >= profile.length) continue;
      const dx = profile[b][0] - profile[a][0];
      const dr = profile[b][1] - profile[a][1];
      const length = hypot(dx, dr);
      if (length === 0) continue;
      nx -= dr / length;
      nr += dx / length;
    }
    const length = (hypot(nx, nr) || 1) * (inward ? -1 : 1);
    for (let j = 0; j <= segments; j++) {
      const angle = start + (sweep * j) / segments;
      positions.push(x, radius * sin(angle), radius * cos(angle));
      normals.push(nx / length, (nr / length) * sin(angle), (nr / length) * cos(angle));
      uvs.push(u[0] + ((u[1] - u[0]) * j) / segments, v[0] + (v[1] - v[0]) * (last === first ? i / (profile.length - 1) : (x - first) / (last - first)));
    }
  });
  for (let i = 0; i < profile.length - 1; i++) {
    for (let j = 0; j < segments; j++) {
      const a = i * (segments + 1) + j;
      const b = a + segments + 1;
      if (inward) indices.push(a, a + 1, b, b, a + 1, b + 1);
      else indices.push(a, b, a + 1, b, b + 1, a + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uvs, 2));
  geometry.setIndex(indices);
  return geometry;
}

/**
 * Texture coordinates of a solar wing's box `width` wide (see solarWing): the cells on its top
 * face, square, the white sheet on its bottom face, the gray frame on its edges (a white edge
 * beside the dark cells would flicker afar, in a stack layer upon layer).
 */
export function wingUv(box: THREE.BoxGeometry, width: number): THREE.BoxGeometry {
  const position = box.attributes.position;
  const normal = box.attributes.normal;
  const uv = box.attributes.uv;
  const repeat = (width / WING_CELLS_ACROSS) * WING_CELLS_ALONG;
  for (let i = 0; i < position.count; i++) {
    const ny = normal.getY(i);
    const [from, to] = ny > 0.5 ? WING_FRONT : ny < -0.5 ? WING_BACK : [WING_FRONT[1], WING_FRONT[1]];
    const across = THREE.MathUtils.clamp(position.getZ(i) / width + 0.5, 0, 1);
    uv.setXY(i, position.getX(i) / repeat, from + (to - from) * across);
  }
  return box;
}

/** A small parabolic dish `radius` across its rim and `depth` deep, opening along +y. */
const dish = (radius: number, depth: number) =>
  rotateZ(revolve(Array.from({ length: 6 }, (_, i) => [depth * pow(i / 5, 2), radius * (i / 5)] as const), 12), Math.PI / 2);

/** Merges parts into one geometry (all without an index). */
const merged = (parts: THREE.BufferGeometry[]) => mergeGeometries(parts.map((p) => (p.index ? p.toNonIndexed() : p)));

/** The kinds of junk among the templates, in turn: a satellite, an upper stage, a fairing half, a stack, a shredded satellite, a stage, a satellite, a stack with its neon. */
const JUNK_KINDS = ['satellite', 'stage', 'fairing', 'stack', 'shredded', 'stage', 'satellite', 'sign'] as const;
/** The foil each template's satellites are wrapped in, by template (see JUNK_KINDS). */
const FOIL_TONES = ['gold', 'gold', 'gold', 'silver', 'gold', 'gold', 'silver', 'gold'] as const;

/**
 * The junk of the Orbital Freedom Network, its mega-constellation rotting in orbit, each
 * template pointing along its longest axis: a flat satellite with its single long solar wing
 * (whole, or shredded, its wing broken off in pieces and its foil torn), a spent upper stage with
 * its cold engine, half of a payload fairing, a stack of flat satellites that was never released,
 * one of them still lighting the network's logo in neon. A satellite's bus is wrapped in
 * crinkled gold or silver foil (see foilSurface) and carries its antennas: the flat phased array
 * underneath, two dishes and a star tracker on top, a white radiator on its flank, thrusters at
 * its front; its wing shows deep blue cells on the front and a white sheet behind (see
 * solarWing). The stages and fairings wear the network's livery laid once around each (see
 * networkLivery); a stage closes in domes at both ends, an adapter ring at the front, at the back
 * its thrust frame, pressure bottles and an engine whose bell darkens from the copper of its
 * throat through the heat's tint to soot. The solar cells and the foil are glossy: as a piece
 * turns, they flash in the sun.
 *
 * Each collides as an ellipsoid hugging its bulk (see SHAPE_FILL), measured from its outline: the
 * boxes and cylinders listed in `outline`, the details around them left out; and as the box around
 * each part of it drawn in foil, solar cells or paint besides (`userData.parts`, see
 * AsteroidField.attach), which an ellipsoid alone would cut short at a wing's tip or a stage's end.
 */
export function debrisSet(): TemplateSet {
  const r = new Randomizer(DEBRIS_SEED);
  // the details have a sequence of their own, so the outlines draw the same numbers whatever details there are
  const d = new Randomizer(DEBRIS_SEED + 2);
  const foils = { gold: foilSurface('gold'), silver: foilSurface('silver') };
  // the sun flashes on foil, cells and paint, and never turns a piece of junk into a lamp (see glintHeld)
  const foil = (tone: 'gold' | 'silver') => glintHeld(new THREE.MeshStandardMaterial({ map: foils[tone].map, normalMap: foils[tone].normalMap, roughness: 0.32, metalness: 0.7, envMap: shine(), envMapIntensity: 1.1 }), 0.45);
  const foilMaterials = { gold: foil('gold'), silver: foil('silver') };
  const panels = solarWing();
  const cells = glintHeld(new THREE.MeshStandardMaterial({ map: panels.map, roughnessMap: panels.orm, metalnessMap: panels.orm, roughness: 1, metalness: 1, envMap: shine(), envMapIntensity: 1.2 }), 0.45);
  const livery = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(networkLivery(), RELIEF), envMap: shine(), envMapIntensity: 0.5 }), 0.25);
  const hardware = glintHeld(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55, metalness: 0.3, envMap: shine(), envMapIntensity: 0.5, side: THREE.DoubleSide }), 0.4);
  const neon = new THREE.MeshBasicMaterial({ map: logoSign('network'), color: new THREE.Color().setScalar(LOGO_LIGHT), toneMapped: false });
  const near: THREE.Object3D[] = [];
  for (let i = 0; i < DEBRIS_COUNT; i++) {
    const length = DEBRIS_SIZE * r.range(1.4, 2.4);
    const L = length;
    const kind = JUNK_KINDS[i];
    const group = new THREE.Group();
    /** What the collision ellipsoid hugs; drawn only where a part also lands in one of the lists below. */
    const outline: THREE.BufferGeometry[] = [];
    const foiled: THREE.BufferGeometry[] = [];
    const painted: THREE.BufferGeometry[] = [];
    const parts: THREE.BufferGeometry[] = [];
    const wings: THREE.BufferGeometry[] = [];
    // what it is built of (see world/junk), in the template's frame before it is centered on its bulk
    const build: JunkBuild = { kind, sheets: 0, core: 0, hard: null, ply: 0 };
    if (kind === 'satellite' || kind === 'shredded') {
      // a flat bus, a boom and the single wing reaching on to the far end, the wing cut into pieces when shredded (some missing, the rest bent)
      const shredded = kind === 'shredded';
      const x0 = -L / 2;
      const busLength = L * 0.26;
      const bus = new THREE.BoxGeometry(busLength, L * 0.03, L * 0.15).translate(x0 + busLength / 2, 0, 0);
      const boom = new THREE.BoxGeometry(L * 0.04, L * 0.008, L * 0.008).translate(x0 + busLength + L * 0.02, 0, 0);
      outline.push(bus, boom);
      foiled.push(bus);
      parts.push(tint(boom, METAL));
      const start = x0 + busLength + L * 0.04;
      const pieces = shredded ? 4 : 1;
      const piece = (L / 2 - start) / pieces;
      for (let k = 0; k < pieces; k++) {
        if (shredded && k > 0 && r.nextFloat() < 0.35) continue;
        const wing = wingUv(new THREE.BoxGeometry(piece * 0.96, L * 0.006, L * 0.14), L * 0.14);
        if (shredded) rotateZ(rotateX(wing, r.range(-0.6, 0.6)), r.range(-0.25, 0.25));
        wings.push(wing.translate(start + piece * (k + 0.5), shredded ? r.range(-0.03, 0.03) * L : 0, 0));
        build.sheets += piece * 0.96 * L * 0.14 * SQUARE * WING_SHEET;
      }
      outline.push(...wings);
      // the bus and its boom are its core; the wing's panels are sheet
      build.core = busLength * L * 0.03 * L * 0.15 * CUBIC * BUS_DENSITY;
      build.hard = { min: x0 - L * 0.01, max: start };
      build.ply = WING_SHEET;
      const middle = x0 + busLength / 2;
      // the wing's drive at the boom's end
      parts.push(tint(new THREE.BoxGeometry(L * 0.012, L * 0.02, L * 0.024).translate(start - L * 0.006, 0, 0), DARK));
      // the phased array underneath, facing Earth
      parts.push(tint(new THREE.BoxGeometry(busLength * 0.86, L * 0.003, L * 0.12).translate(middle, -L * 0.0165, 0), DARK));
      // two dishes on short masts and a star tracker with its black baffle on top
      for (const side of [1, -1]) {
        const at = new THREE.Vector3(x0 + busLength * (side > 0 ? 0.22 : 0.45), L * 0.015, side * L * 0.04);
        parts.push(tint(new THREE.CylinderGeometry(L * 0.0018, L * 0.0018, L * 0.012, 6).translate(at.x, at.y + L * 0.006, at.z), METAL));
        parts.push(tint(rotateZ(rotateX(dish(L * 0.022, L * 0.007), d.range(-0.5, 0.5)), d.range(-0.5, 0.5)).translate(at.x, at.y + L * 0.012, at.z), WHITE));
      }
      parts.push(tint(new THREE.BoxGeometry(L * 0.014, L * 0.01, L * 0.014).translate(x0 + busLength * 0.8, L * 0.02, -L * 0.045), DARK));
      parts.push(tint(rotateX(new THREE.CylinderGeometry(L * 0.006, L * 0.0045, L * 0.014, 10, 1, true), 0.5).translate(x0 + busLength * 0.8, L * 0.029, -L * 0.04), BLACK));
      // the white radiator standing off the bus's flank
      parts.push(tint(new THREE.BoxGeometry(busLength * 0.8, L * 0.024, L * 0.002).translate(middle, 0, L * 0.0765), WHITE));
      // thrusters at the bus's front corners
      for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        parts.push(tint(rotateZ(new THREE.CylinderGeometry(L * 0.0015, L * 0.004, L * 0.008, 8, 1, true), Math.PI / 2).translate(x0 - L * 0.003, y * L * 0.01, z * L * 0.06), BLACK));
      }
      if (shredded) {
        // the foil torn open, its flaps sticking out from the bus
        for (let k = 0; k < 4; k++) {
          const flap = new THREE.BoxGeometry(L * d.range(0.03, 0.06), L * 0.0008, L * d.range(0.02, 0.04));
          rotateZ(rotateY(flap.translate(flap.parameters.width / 2, 0, 0), d.range(0, Math.PI * 2)), d.range(-0.8, 0.8));
          foiled.push(flap.translate(x0 + busLength * d.range(0.1, 0.9), (d.nextFloat() < 0.5 ? 1 : -1) * L * 0.015, d.range(-0.06, 0.06) * L));
        }
      }
    } else if (kind === 'stage') {
      // a spent upper stage: its tank, the payload adapter's ring at the front, the engine at the back
      const R = L * 0.13;
      // the tank (its barrel and domes), the adapter's ring and the bell are sheet, two walls deep
      // through the tank; the thrust frame and the engine's chamber its core, weighing a share of the sheet
      const walls = (2 * Math.PI * R * L * 0.72 + 2 * Math.PI * R * R + 2 * Math.PI * R * 1.04 * L * 0.08 + Math.PI * R * 1.3 * hypot(L * 0.22, R * 0.6)) * SQUARE * TANK_WALL;
      build.sheets = walls * (1 + ENGINE_SHARE);
      build.hard = { min: L * 0.26, max: L * 0.345 };
      build.ply = 2 * TANK_WALL;
      // its outline's cylinders give its collision boxes, so they are built on the deterministic functions
      outline.push(rotateZ(cylinderGeometry(R, R, L * 0.72, 16), Math.PI / 2).translate(-L * 0.1, 0, 0));
      outline.push(rotateZ(cylinderGeometry(R * 1.04, R * 1.04, L * 0.08, 16, 1, true), Math.PI / 2).translate(-L * 0.44, 0, 0));
      outline.push(rotateZ(cylinderGeometry(R * 0.35, R * 0.95, L * 0.22, 16, 1, true), Math.PI / 2).translate(L * 0.37, 0, 0));
      painted.push(revolve([[-L * 0.46, R], [L * 0.26, R]], 32, { v: [LIVERY_STAGE[1], LIVERY_STAGE[0]] }));
      parts.push(tint(revolve([[-L * 0.474, 0], [-L * 0.47, R * 0.55], [-L * 0.465, R * 0.85], [-L * 0.46, R]], 32), 0x8f8878));
      parts.push(tint(revolve([[-L * 0.48, R * 0.3], [-L * 0.48, R * 0.47], [-L * 0.472, R * 0.62]], 24), METAL));
      parts.push(tint(revolve([[-L * 0.48, R * 1.04], [-L * 0.4, R * 1.04]], 32), (x) => new THREE.Color(x < -L * 0.474 ? DARK : 0x74757a)));
      parts.push(tint(revolve([[L * 0.26, R], [L * 0.285, R * 0.85], [L * 0.3, R * 0.55], [L * 0.31, R * 0.2], [L * 0.312, 0]], 32), 0x4c4844));
      parts.push(tint(revolve([[L * 0.27, R * 0.75], [L * 0.33, R * 0.25]], 16), DARK));
      // pressure bottles on the thrust frame, the attitude thrusters' pods on the tank
      for (const side of [1, -1]) {
        parts.push(tint(new THREE.SphereGeometry(R * 0.14, 10, 8).translate(L * 0.3, R * 0.55, side * R * 0.5), WHITE));
        parts.push(tint(new THREE.BoxGeometry(L * 0.04, L * 0.012, L * 0.03).translate(L * 0.2, side * (R + L * 0.006), 0), DARK));
      }
      // the engine: combustion chamber, throat and bell, copper at the throat, tinted by the heat, black with soot at the rim
      parts.push(tint(revolve([[L * 0.31, 0], [L * 0.31, R * 0.2], [L * 0.335, R * 0.22], [L * 0.345, R * 0.14]], 16), 0x7a4c30));
      const throat = L * 0.345;
      const exit = L * 0.48;
      const bell = Array.from({ length: 12 }, (_, k) => [throat + ((exit - throat) * k) / 11, R * 0.14 + R * 0.81 * Math.sqrt(k / 11)] as const);
      const copper = new THREE.Color(0x6e4630);
      const heat = new THREE.Color(0x4a4868);
      const soot = new THREE.Color(0x232326);
      parts.push(
        tint(revolve(bell, 32), (x) => {
          const s = (x - throat) / (exit - throat);
          if (s > 0.97) return new THREE.Color(0x77787e);
          return s < 0.35 ? copper.clone().lerp(heat, s / 0.35) : heat.clone().lerp(soot, (s - 0.35) / 0.65);
        }),
      );
      group.add(bores([bore(bell, 3, DEBRIS_SEED + 50)], 'cold'));
    } else if (kind === 'fairing') {
      // half of a payload fairing: a shell open on one side, its ogive nose, lined inside
      const R = L * 0.2;
      // all of it a shell: half a barrel and half its ogive nose (a cone's frustum as near)
      build.sheets = (Math.PI * R * L * 0.6 + (Math.PI * R * 1.15 * hypot(L * 0.4, R * 0.85)) / 2) * SQUARE * FAIRING_SHEET;
      build.ply = FAIRING_SHEET;
      outline.push(rotateZ(cylinderGeometry(R, R, L * 0.6, 16, 1, true, 0, Math.PI), Math.PI / 2).translate(-L * 0.2, 0, 0));
      outline.push(rotateZ(cylinderGeometry(R * 0.15, R, L * 0.4, 16, 1, true, Math.PI, Math.PI), -Math.PI / 2).translate(L * 0.3, 0, 0));
      const shell = (scale: number): [number, number][] => [
        [-L * 0.5, R * scale],
        [L * 0.1, R * scale],
        ...Array.from({ length: 10 }, (_, k): [number, number] => {
          const t = (k + 1) / 10;
          return [L * 0.1 + L * 0.4 * t, R * scale * (0.15 + 0.85 * Math.sqrt(1 - t * t))];
        }),
      ];
      painted.push(revolve([...shell(1), [L * 0.5, 0]], 24, { sweep: Math.PI, u: [1, 0], v: LIVERY_FAIRING }));
      painted.push(revolve(shell(0.985), 24, { sweep: Math.PI, v: LIVERY_LINING, inward: true }));
      // the separation rails along its open edges, the ring at its base
      for (const side of [1, -1]) parts.push(tint(new THREE.BoxGeometry(L * 0.6, L * 0.012, L * 0.01).translate(-L * 0.2, L * 0.006, side * R), DARK));
      parts.push(tint(revolve([[-L * 0.5, R * 0.96], [-L * 0.5, R * 1.015], [-L * 0.49, R * 1.015]], 24, { sweep: Math.PI }), METAL));
    } else {
      // a stack of flat satellites as they were launched, never released, held by four posts under a lid:
      // each a bus in foil with its wing folded on top, latched to the posts, packed so close that only a hairline shows between them (afar, a gap would flicker)
      const layers = 9;
      // a block of packed satellites: core through and through
      build.core = layers * L * 0.7 * L * 0.025 * L * 0.3 * CUBIC * STACK_DENSITY;
      build.hard = 'all';
      const turns: number[] = [];
      for (let k = 0; k < layers; k++) {
        const y = (k - (layers - 1) / 2) * L * 0.04;
        const loose = k === layers - 1 ? 0.35 : r.range(-0.04, 0.04);
        turns.push(loose);
        outline.push(rotateY(new THREE.BoxGeometry(L * 0.7, L * 0.025, L * 0.3), loose).translate(0, y, 0));
        foiled.push(rotateY(new THREE.BoxGeometry(L * 0.7, L * 0.028, L * 0.29).translate(0, -L * 0.003, 0), loose).translate(0, y, 0));
        wings.push(rotateY(wingUv(new THREE.BoxGeometry(L * 0.64, L * 0.005, L * 0.26), L * 0.26).translate(L * 0.02, L * 0.0135, 0), loose).translate(0, y, 0));
        for (const side of [1, -1]) parts.push(tint(rotateY(new THREE.BoxGeometry(L * 0.012, L * 0.02, L * 0.03).translate(side * L * 0.352, -L * 0.002, 0), loose).translate(0, y, 0), DARK));
      }
      for (const [x, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) {
        const post = new THREE.BoxGeometry(L * 0.02, L * 0.4, L * 0.02).translate(x * L * 0.33, 0, z * L * 0.14);
        outline.push(post);
        parts.push(tint(post, METAL));
      }
      const lid = new THREE.BoxGeometry(L * 0.66, L * 0.006, L * 0.26).translate(0, L * 0.2, 0);
      outline.push(lid);
      parts.push(tint(lid, DARK));
      if (kind === 'sign') {
        // the network's logo, still lit in neon on the stack's flank: painted across the satellites'
        // foil, a band on each, turned as its satellite sits, so the logo breaks where they do
        const [low, high] = [-L * 0.075, L * 0.075];
        const bands = turns.flatMap((loose, k) => {
          const y = (k - (layers - 1) / 2) * L * 0.04;
          const [bottom, top] = [Math.max(low, y - L * 0.02), Math.min(high, y + L * 0.02)];
          if (top <= bottom) return [];
          const band = new THREE.PlaneGeometry(L * 0.6, top - bottom).translate(0, (bottom + top) / 2, L * 0.148);
          const uv = band.getAttribute('uv');
          for (let i = 0; i < uv.count; i++) uv.setY(i, (bottom + uv.getY(i) * (top - bottom) - low) / (high - low));
          return [rotateY(band, loose)];
        });
        group.add(new THREE.Mesh(mergeGeometries(bands), neon));
      }
    }
    const meshes: THREE.Mesh[] = [];
    if (foiled.length) meshes.push(new THREE.Mesh(boxUv(merged(foiled), FOIL_TILE), foilMaterials[FOIL_TONES[i]]));
    if (painted.length) meshes.push(new THREE.Mesh(merged(painted), livery));
    if (parts.length) meshes.push(new THREE.Mesh(merged(parts), hardware));
    if (wings.length) meshes.push(new THREE.Mesh(merged(wings), cells));
    group.add(...meshes);
    const box = new THREE.Box3();
    for (const part of outline) {
      part.computeBoundingBox();
      box.union(part.boundingBox!);
    }
    // centered on its bulk, where the collision ellipsoid sits
    const middle = box.getCenter(new THREE.Vector3());
    for (const part of group.children) part.position.sub(middle);
    // its core's span in the frame centered on its bulk, as its collisions see it
    const hard = build.hard;
    group.userData.junk = { ...build, hard: hard === null || hard === 'all' ? hard : { min: hard.min - middle.x, max: hard.max - middle.x } } satisfies JunkBuild;
    const size = box.getSize(new THREE.Vector3());
    // the collision ellipsoid hugs the bulk of the piece, never thinner than a few percent of it
    group.add(collider(new THREE.Vector3(size.x * 0.48, Math.max(size.y * 0.42, L * 0.06), Math.max(size.z * 0.42, L * 0.06)).round()));
    // and every part of it drawn in foil, cells or paint as the box around it (a wing's panels, a
    // stage's barrel and its ends: an ellipsoid cuts off the corners of a long shape), rounded to
    // whole units, so the shape collides as far as it is seen, the same on every browser
    group.userData.parts = [...new Set([...outline, ...foiled, ...wings, ...painted])].map((part) => {
      part.computeBoundingBox();
      const bounds = part.boundingBox!;
      return { center: bounds.getCenter(new THREE.Vector3()).sub(middle).round(), half: bounds.getSize(new THREE.Vector3()).multiplyScalar(0.5).ceil() };
    });
    near.push(group);
  }
  return { near, far: [] };
}

/** A box of size (x, y, z) centered at (cx, cy, cz), as a part of a hull. */
const block = (x: number, y: number, z: number, cx = 0, cy = 0, cz = 0) => new THREE.BoxGeometry(x, y, z).translate(cx, cy, cz).toNonIndexed();

/**
 * What the world ship PAAA 01 carries painted along its flanks (see view/lettering), by hull
 * template (5, 6, 7): its motto split where it broke, PER ASPERA on the bow, AD ASTRA on the
 * stern, the emblem of the united Earth that built it and its registry near the bridge, the
 * registry again on the stern.
 */
export const HULL_PAINT: Record<number, Lettering> = {
  5: { name: 'PER ASPERA' },
  6: { emblem: true, registry: 'PAAA 01' },
  7: { name: 'AD ASTRA', registry: 'PAAA 01' },
};
/**
 * A biodome's radius and how high it rises over its ring (template units; 37 m and 22 m on the
 * derelict, whose sections are scaled 7-fold): a flat cupola between two frames over the spine,
 * under the top of the collider box.
 */
const DOME_RADIUS = 105;
const DOME_RISE = 0.6;
/** The hull template at the bow, with its shield (see bowShield). */
const BOW_TYPE = 6;
/** The livery's paint on the band along the flanks: off-white, worn, chipped and scratched over the centuries, the name's dark blue reading clearly on it. */
const LIVERY: Wear = { rust: 0.15, chips: 0.5, grime: 0.6, scratches: 0.6, seams: 0.35, stencils: [], roughness: 0.75, metalness: 0.1 };
/**
 * A tile of the hull's plating (template units; about 34 m on the derelict, whose sections are
 * scaled 7-fold): plates in courses of 2 and 4 m, rivets 40 cm apart (see ravagedSurface).
 */
const PLATING_TILE = 96;

/**
 * The hull's plating in `color` (see ravagedSurface): its relief as a normal map, frost and dust
 * in its recesses, its tone varying across the hull (see frosted). Little metalness of its own:
 * without a reflected environment, metal turns black on its shadowed side.
 */
function plating(color: THREE.ColorRepresentation): THREE.MeshStandardMaterial {
  const surface = ravagedSurface(DEBRIS_SEED + 1);
  return frosted(new THREE.MeshStandardMaterial({ map: surface.map, roughnessMap: surface.orm, metalnessMap: surface.orm, roughness: 1, metalness: 1, normalMap: surface.normal, color }), 'plating');
}

/** What a hull template is built of before it is merged: plating, the runs of windows (steady and on the two failing circuits), the domes' glass and gardens, beacons, paint. */
interface HullParts {
  parts: THREE.BufferGeometry[];
  inside: THREE.BufferGeometry[];
  linings: THREE.BufferGeometry[];
  livery: THREE.BufferGeometry[];
  lights: THREE.BufferGeometry[];
  failing: [THREE.BufferGeometry[], THREE.BufferGeometry[]];
  glass: THREE.BufferGeometry[];
  garden: THREE.BufferGeometry[];
  beacons: number[];
  decals: THREE.Mesh[];
}

/**
 * A torn section's breach (template units, as a share of its half length): whole up to a bulkhead
 * BREACH_BULKHEAD from its middle, from there on open, its plating torn off between
 * BREACH_EDGE[0] and BREACH_EDGE[1] of the way to the end of its box, its decks broken off between
 * BREACH_DECKS[0] and BREACH_DECKS[1]. The core's cross-section is BREACH_CORE of the box's.
 */
export const BREACH_BULKHEAD = -0.05;
export const BREACH_EDGE = [0.62, 0.99] as const;
const BREACH_DECKS = [0.3, 0.92] as const;
export const BREACH_CORE = 0.8;
/** Decks inside a section: the floor and the ceiling and BREACH_DECK_COUNT - 1 between them. */
export const BREACH_DECK_COUNT = 5;
/** Where a section's window decks run along its flanks (shares of its half height). */
const DECKS = [-0.62, -0.38, -0.14] as const;
/** The plating's thickness (template units, 2.8 m on the derelict's 7-fold sections). */
const SKIN = 8;
const BREACH_SEED = DEBRIS_SEED + 6;

/** A wall's outward side and the axis across it: up, down, and the two flanks. */
const WALLS = [
  { normal: new THREE.Vector3(0, 1, 0), across: new THREE.Vector3(0, 0, 1), turn: 0 },
  { normal: new THREE.Vector3(0, -1, 0), across: new THREE.Vector3(0, 0, 1), turn: Math.PI },
  { normal: new THREE.Vector3(0, 0, 1), across: new THREE.Vector3(0, 1, 0), turn: Math.PI / 2 },
  { normal: new THREE.Vector3(0, 0, -1), across: new THREE.Vector3(0, 1, 0), turn: -Math.PI / 2 },
] as const;

/**
 * A plate of a wall `wall` (see WALLS), `thick` through, `width` across, from `from` on for
 * `length` along the hull, `out` from the middle along the wall's normal and `at` across it, its
 * far end bent by `bend` (rad) towards the wall's outside (negative: inwards).
 */
function plate(wall: (typeof WALLS)[number], from: number, length: number, thick: number, width: number, out: number, at: number, bend = 0): THREE.BufferGeometry {
  const geometry = new THREE.BoxGeometry(length, thick, width).translate(length / 2, 0, 0);
  rotateZ(geometry, bend);
  rotateX(geometry, wall.turn);
  return geometry.translate(from + wall.normal.x * out, wall.normal.y * out + wall.across.y * at, wall.normal.z * out + wall.across.z * at).toNonIndexed();
}

/**
 * The open end of a torn section, within its box (`half`, template units): the hull's walls torn
 * off in strips of plating at uneven lengths, many of their ends bent out by the blast of the air
 * leaving or curled in, its linings, decks, partitions, frames and pipes bared and broken off
 * deeper inside, a bulkhead closing the dark at the back. The section stays solid as its box.
 */
function breach(half: THREE.Vector3, into: HullParts) {
  const r = new Randomizer(BREACH_SEED);
  const back = half.x * BREACH_BULKHEAD;
  const hy = half.y * BREACH_CORE;
  const hz = half.z * BREACH_CORE;
  const { parts, inside } = into;
  // the bulkhead at the back, dark where the light hardly reaches
  inside.push(block(SKIN, hy * 2, hz * 2, back + SKIN / 2));
  for (const wall of WALLS) {
    const span = wall.normal.y ? hz : hy - SKIN;
    const out = (wall.normal.y ? hy : hz) - SKIN / 2;
    for (let at = -span; at < span; ) {
      const width = Math.min(r.range(30, 80), span - at);
      const middle = at + width / 2;
      at += width;
      const end = half.x * r.range(BREACH_EDGE[0], BREACH_EDGE[1]);
      const tip = r.nextFloat() < 0.6 ? r.range(25, 60) : 0;
      parts.push(plate(wall, back, end - tip - back, SKIN, width, out, middle));
      // the lining inside it, torn short of the plating
      inside.push(plate(wall, back, end - tip - back - r.range(10, 80), 3, width - 2, out - SKIN / 2 - 2, middle));
      if (tip) parts.push(plate(wall, end - tip, tip, SKIN, width * r.range(0.6, 1), out, middle + r.range(-0.15, 0.15) * width, (r.nextFloat() < 0.75 ? 1 : -0.7) * r.range(0.25, 0.9)));
    }
  }
  // the decks, each broken off in pieces across, some bent down where they broke
  const storey = (hy * 2) / BREACH_DECK_COUNT;
  for (let k = 1; k < BREACH_DECK_COUNT; k++) {
    const y = -hy + k * storey;
    for (let at = -hz + SKIN; at < hz - SKIN; ) {
      const width = Math.min(r.range(110, 220), hz - SKIN - at);
      const middle = at + width / 2;
      at += width;
      const end = half.x * r.range(BREACH_DECKS[0], BREACH_DECKS[1]);
      const tip = r.nextFloat() < 0.4 ? r.range(30, 70) : 0;
      inside.push(plate(WALLS[0], back, end - tip - back, 6, width, y, middle));
      if (tip) inside.push(plate(WALLS[0], end - tip, tip, 6, width, y, middle, -r.range(0.2, 0.7)));
    }
    // partitions between this deck and the one below, torn short
    for (let p = 0; p < 3; p++) {
      const length = r.range(0.15, 0.6) * half.x;
      inside.push(block(length, storey - 6, 4, back + length / 2, y - storey / 2, r.range(-0.9, 0.9) * hz));
    }
  }
  // the frames inside, bare rings of girders, and outside, as on the rest of the hull
  for (let x = back + 70; x < half.x * 0.5; x += 150) {
    inside.push(block(24, 20, hz * 2 - SKIN * 2, x, hy - SKIN - 10), block(24, 20, hz * 2 - SKIN * 2, x, -hy + SKIN + 10));
    for (const side of [1, -1]) inside.push(block(24, hy * 2 - SKIN * 2, 20, x, 0, side * (hz - SKIN - 10)));
  }
  for (let x = back + 90; x < half.x * 0.55; x += (half.x * 2) / 7) parts.push(...frameRing(half, x));
  // the livery's band along each flank, torn off in strips with the plating
  const strips = 6;
  const wide = (half.y * 0.72) / strips;
  for (const side of [1, -1]) for (let k = 0; k < strips; k++) {
    const end = half.x * r.range(0.32, 0.64);
    into.livery.push(block(end - back, wide, half.z * 0.1, (end + back) / 2, half.y * 0.09 + wide * (k + 0.5), side * half.z * 0.95));
  }
  // pipes and cable runs along the ceiling and the flanks, broken off and sagging out of the breach
  for (let p = 0; p < 8; p++) {
    const wall = WALLS[p % 4];
    const span = wall.normal.y ? hz : hy;
    const end = half.x * r.range(0.5, 0.97);
    const sag = r.range(40, 70);
    const out = (wall.normal.y ? hy : hz) - SKIN - 12;
    const at = r.range(-0.8, 0.8) * span;
    inside.push(plate(wall, back, end - sag - back, 8, 8, out, at), plate(wall, end - sag, sag, 8, 8, out, at, -r.range(0.3, 1)));
  }
}

/**
 * The keel's girder that still spans the gap between the halves (see README, The Derelict): laid
 * out at its true size (scale 1, units) in segments of KEEL_HALF, a square lattice 12 m across of
 * four chords, a ring of girders every 10 m and a diagonal across each face of each bay, 60 m a
 * segment; HULL_BOXES from KEEL_TYPE on, whole and ravaged (a chord broken through and bent,
 * members missing, its plating torn). The sections are grown SECTION_SCALE-fold.
 */
const SECTION_SCALE = 7;
/** A chord's thickness and a lattice member's (units, 1.1 m and 0.7 m). */
const CHORD = 22;
const MEMBER = 14;
const KEEL_BAYS = 6;

/** The keel's four chords along a segment (`half`, units); a ravaged one has one broken through, its ends bent off line. */
function keelChords(half: THREE.Vector3, ravaged: boolean): THREE.BufferGeometry[] {
  const chords: THREE.BufferGeometry[] = [];
  const corners = [[1, 1], [1, -1], [-1, 1], [-1, -1]] as const;
  corners.forEach(([y, z], k) => {
    const cy = y * (half.y - CHORD / 2);
    const cz = z * (half.z - CHORD / 2);
    if (!ravaged || k !== 3) {
      chords.push(block(half.x * 2, CHORD, CHORD, 0, cy, cz));
      return;
    }
    // broken a little off the middle, both stubs bent inwards where they tore
    chords.push(block(half.x - 70, CHORD, CHORD, -half.x / 2 - 35, cy, cz));
    chords.push(rotateZ(new THREE.BoxGeometry(60, CHORD, CHORD).translate(30, 0, 0), 0.5).translate(-70, cy, cz).toNonIndexed());
    chords.push(block(half.x - 110, CHORD, CHORD, half.x / 2 + 55, cy, cz));
    chords.push(rotateZ(new THREE.BoxGeometry(50, CHORD, CHORD).translate(-25, 0, 0), -0.6).translate(110, cy, cz).toNonIndexed());
  });
  return chords;
}

/**
 * What braces a girder's four chords (`chord` thick) along x within `half`: a ring of members
 * (`member` thick) at the end of each of its `bays` and a diagonal across each face of each bay,
 * but those that are `gone`. Returns a bay's length and where its rings stand.
 */
function lattice(half: THREE.Vector3, bays: number, chord: number, member: number, into: THREE.BufferGeometry[], gone: () => boolean) {
  const bay = (half.x * 2 - member) / bays;
  const ring = (k: number) => -half.x + member / 2 + k * bay;
  const y = half.y - chord / 2;
  const z = half.z - chord / 2;
  for (let k = 0; k <= bays; k++) {
    const x = ring(k);
    into.push(block(member, member, z * 2, x, y), block(member, member, z * 2, x, -y));
    into.push(block(member, y * 2, member, x, 0, z), block(member, y * 2, member, x, 0, -z));
  }
  for (let k = 0; k < bays; k++) {
    const middle = (ring(k) + ring(k + 1)) / 2;
    const zig = k % 2 ? 1 : -1;
    for (let face = 0; face < 4; face++) {
      if (gone()) continue;
      const side = face % 2 ? 1 : -1;
      if (face < 2) {
        // across a flank: in its x-y plane
        const angle = atan2(zig * y * 2, bay);
        into.push(rotateZ(new THREE.BoxGeometry(hypot(bay, y * 2), member, member), angle).translate(middle, 0, side * z).toNonIndexed());
      } else {
        // across the top or the bottom: in its x-z plane
        const angle = atan2(zig * z * 2, bay);
        into.push(rotateY(new THREE.BoxGeometry(hypot(bay, z * 2), member, member), -angle).translate(middle, side * y, 0).toNonIndexed());
      }
    }
  }
  return { bay, ring };
}

/**
 * A segment of the keel's girder (`half`, units), whole or `ravaged`: chords, rings and a
 * diagonal across each face of each bay, plating over part of it, pipes and a cable run inside,
 * carrying nothing; all of it within the segment's box, its collider.
 */
function keel(half: THREE.Vector3, into: HullParts, ravaged: boolean) {
  const r = new Randomizer(BREACH_SEED + (ravaged ? 2 : 1));
  const { parts, inside } = into;
  parts.push(...keelChords(half, ravaged));
  const { bay, ring } = lattice(half, KEEL_BAYS, CHORD, MEMBER, parts, () => ravaged && r.nextFloat() < 0.3);
  const y = half.y - CHORD / 2;
  const z = half.z - CHORD / 2;
  if (ravaged) {
    // plating torn off but for a few plates, one bent off the face
    parts.push(block(bay * 1.6, 6, z * 1.6, ring(1), y + 4, r.range(-0.2, 0.2) * z));
    parts.push(rotateZ(new THREE.BoxGeometry(bay, 6, z * 1.2).translate(bay / 2, 0, 0), -0.35).translate(ring(4), y - 10, 0).toNonIndexed());
  } else {
    // a deck's worth of plating on top, a run of it down one flank
    parts.push(block(bay * 4.2, 6, z * 2 + CHORD, ring(1) + bay * 2.1, y + 4));
    parts.push(block(bay * 2.5, y * 1.4, 6, ring(3) + bay * 1.25, -y * 0.2, z + 4));
  }
  // two pipes and a cable run, sagging between the rings where its hangers tore
  for (const side of [1, -1]) inside.push(block(half.x * 2 - 20, 9, 9, 0, -y + 30, side * 45));
  for (let k = 0; k < KEEL_BAYS; k++) {
    const sag = r.range(20, 60);
    const from = ring(k);
    const angle = atan2(sag, bay / 2);
    const length = hypot(bay / 2, sag);
    inside.push(rotateZ(new THREE.BoxGeometry(length, 5, 5).translate(length / 2, 0, 0), -angle).translate(from, y - 20, -40).toNonIndexed());
    inside.push(rotateZ(new THREE.BoxGeometry(length, 5, 5).translate(-length / 2, 0, 0), angle).translate(from + bay, y - 20, -40).toNonIndexed());
  }
}

/** The keel's segment from afar: its chords and a plate over its top. */
function keelFar(half: THREE.Vector3, ravaged: boolean): THREE.BufferGeometry[] {
  return [...keelChords(half, ravaged), block(half.x * 1.2, 6, half.z * 2 - 4, 0, half.y - 4)];
}

/** A box `x` long with its four long edges cut off by `cut`: an armored block along x, its ends closed. */
function chamfered(x: number, y: number, z: number, cut: number, cx = 0, cy = 0, cz = 0): THREE.BufferGeometry {
  const [h, w] = [y / 2, z / 2];
  const outline = new THREE.Shape([[w, -h + cut], [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut], [-w, -h + cut], [-w + cut, -h], [w - cut, -h]].map(([a, b]) => new THREE.Vector2(a, b)));
  // drawn across z and y, extruded along its own z, which turned a quarter is x
  return rotateY(new THREE.ExtrudeGeometry(outline, { depth: x, bevelEnabled: false }).translate(0, 0, -x / 2), Math.PI / 2).translate(cx, cy, cz);
}

/**
 * A frame round a section's core (see BREACH_CORE) at `x`: a girder of two flanges and a web set
 * back between them, its corners cut off, open inside.
 */
function frameRing(half: THREE.Vector3, x: number, gap: { side: number; low: number; high: number } | null = null): THREE.BufferGeometry[] {
  const [hy, hz] = [half.y * BREACH_CORE, half.z * BREACH_CORE];
  const hoop = (thick: number, back: number, at: number) => {
    const [h, w, cut] = [half.y - back, half.z * 0.98 - back, 54];
    // torn off down to the core between `low` and `high` of the flank `side`
    const flank = (side: number) => (gap?.side === side ? [[w, gap.low], [hz + 3, gap.low + 9], [hz + 3, gap.high - 14], [w, gap.high]] : []);
    const outline = new THREE.Shape([[w, -h + cut], ...flank(-1), [w, h - cut], [w - cut, h], [-w + cut, h], [-w, h - cut], ...flank(1).map(([a, b]) => [-a, b]).reverse(), [-w, -h + cut], [-w + cut, -h], [w - cut, -h]].map(([a, b]) => new THREE.Vector2(a, b)));
    outline.holes.push(new THREE.Path([[hz, -hy], [-hz, -hy], [-hz, hy], [hz, hy]].map(([a, b]) => new THREE.Vector2(a, b))));
    return rotateY(new THREE.ExtrudeGeometry(outline, { depth: thick, bevelEnabled: false }).translate(0, 0, -thick / 2), Math.PI / 2).translate(at, 0, 0);
  };
  return [hoop(12, 0, x - 24), hoop(36, 18, x), hoop(12, 0, x + 24)];
}

/**
 * The outside of a section between its frames (`frames`, their places along x), from `start` to
 * `end`: armor on its flanks in courses that leave the window decks their slots, on its back and
 * its belly, some of it lost; tanks slung under the belly, a few missing; pipes along the flanks
 * under the livery's band and cargo pods clamped on. All within its box, all solid as that box.
 */
function outfit(half: THREE.Vector3, frames: readonly number[], end: number, domes: boolean, { parts, inside }: HullParts, r: Randomizer) {
  const [hy, hz] = [half.y * BREACH_CORE, half.z * BREACH_CORE];
  // the flanks' courses, between the window decks (see DECKS)
  const slots = DECKS.map((deck) => deck * half.y);
  const rows = [[-hy + 28, slots[0] - 9], [slots[0] + 9, slots[1] - 9], [slots[1] + 9, slots[2] - 9], [slots[2] + 9, half.y * 0.1]] as const;
  frames.forEach((frame, k) => {
    const from = frame + 32;
    const to = (frames[k + 1] ?? end + 32) - 32;
    if (to - from < 40) return;
    const middle = (from + to) / 2;
    for (const side of [1, -1]) {
      for (const [low, top] of rows) parts.push(...armored(r, [from, to], [low, top], top - low, 0.1, (long, high, thick, u, v) => block(long, high, thick, u, v, side * (hz + thick / 2))));
      parts.push(...armored(r, [from, to], [-hz + 30, hz - 30], 95, 0.08, (long, high, thick, u, v) => block(long, thick, high, u, side * (hy + (side > 0 && domes && k % 2 ? 1.5 : thick / 2)), v)));
      // two pipes in the shade of the band, hung from every frame, one of them torn away here and there
      for (const [y, radius] of [[half.y * 0.05, 7], [half.y * 0.005, 4]] as const) if (r.nextFloat() < 0.85) inside.push(turned([[from - 8, radius], [to + 8, radius]], y, side * (hz + 22), 8));
      // a pod of cargo on its clamps, ribbed, its ends drawn in
      if (r.nextFloat() < 0.6) {
        const long = r.range(0.45, 0.8) * (to - from);
        const at = r.range(from + long / 2, to - long / 2);
        const high = r.range(74, 118);
        const y = r.range(-0.56, -0.3) * half.y;
        const z = side * (hz + 26);
        parts.push(chamfered(long, high, 34, 11, at, y, z));
        const ribs = Math.max(3, Math.round(long / 24));
        for (let n = 0; n < ribs; n++) parts.push(chamfered(5, high + 6, 40, 12, at - long / 2 + (long * (n + 0.5)) / ribs, y, z));
        for (const share of [-0.32, 0.32]) inside.push(block(9, high + 22, 26, at + share * long, y, side * (hz + 13)));
      }
      // a tank under the belly, on saddles
      if (r.nextFloat() < 0.75) {
        const z = side * hz * 0.45;
        const y = -hy - 33;
        // a short bay's tank is all shoulders: its rings never pass each other
        const waist = (from + to) / 2;
        parts.push(turned([[from + 6, 0], [from + 10, 14], [from + 22, 24], [Math.min(from + 36, waist), 28], [Math.max(to - 36, waist), 28], [to - 22, 24], [to - 10, 14], [to - 6, 0]], y, z, 14));
        for (const share of [0.22, 0.78]) inside.push(block(12, 40, 66, from + share * (to - from), -hy - 18, z));
      }
    }
    // the belly's spine between the tanks, and valves on it
    inside.push(chamfered(to - from + 20, 30, 40, 10, middle, -hy - 15), turned([[middle - 16, 16], [middle - 12, 24], [middle + 12, 24], [middle + 16, 16]], -hy - 30, 0, 12));
  });
}

/**
 * A furrow torn into a section's flank by what struck it at a slant (template units, 7-fold on
 * the derelict): on the flank `side`, from `from`, high up in the livery's band, down to `to`,
 * where it ran out, all of it between FURROW_LOW and FURROW_HIGH and FURROW_DEEP deep into the
 * ship (some 50 m).
 */
interface Furrow {
  side: 1 | -1;
  from: number;
  to: number;
  seed: number;
}
const FURROW_LOW = -215;
const FURROW_HIGH = 246;
const FURROW_DEEP = 150;
/** Decks behind the skin, from the lowest up (template units). */
const FURROW_STOREY = 46;
const FURROW_DECKS = Array.from({ length: 10 }, (_, k) => FURROW_LOW + 8 + k * FURROW_STOREY);
/** The furrow by hull template: along the bow's second section, on its sunlit flank, through the end of its name. */
const FURROWS: Record<number, Furrow> = { 5: { side: -1, from: -250, to: -985, seed: DEBRIS_SEED + 11 } };

/** The furrow's edges at even steps along the hull (x rising), ragged, drawn together at both ends: x, the lower and the upper edge. */
function furrowEdges({ from, to, seed }: Furrow): [number, number, number][] {
  const r = new Randomizer(seed);
  const steps = Math.round(Math.abs(to - from) / 19);
  return Array.from({ length: steps + 1 }, (_, k): [number, number, number] => {
    const share = k / steps;
    // it struck where the furrow gapes widest, a third of the way, and ran out
    const wide = Math.min(1, share / 0.2) * Math.min(1, (1 - share) / 0.62 + 0.08);
    const middle = 128 - 200 * share;
    const reach = () => Math.max(3, 150 * wide * r.range(0.6, 1));
    return [from + (to - from) * share + (k % steps ? r.range(-6, 6) : 0), Math.max(FURROW_LOW + 8, middle - reach()), Math.min(FURROW_HIGH - 12, middle + reach())];
  }).sort((a, b) => a[0] - b[0]);
}

/** The lower and the upper of a furrow's `edges` at x, or null beside it. */
function furrowAt(edges: readonly [number, number, number][], x: number): [number, number] | null {
  const k = edges.findIndex(([next]) => next >= x);
  if (k < 1) return null;
  const [a, b] = [edges[k - 1], edges[k]];
  const share = (x - a[0]) / (b[0] - a[0]);
  return [a[1] + (b[1] - a[1]) * share, a[2] + (b[2] - a[2]) * share];
}

/** The rectangle [x0, x1] by [y0, y1] of the flank's plane without the furrow: strips between the edges' steps, each by its four corners, above and below it. */
function tornStrips(edges: readonly [number, number, number][], [x0, x1]: readonly [number, number], [y0, y1]: readonly [number, number]): [number, number][][] {
  const xs = [x0, ...edges.map(([x]) => x).filter((x) => x > x0 && x < x1), x1];
  const strips: [number, number][][] = [];
  const clamp = (y: number) => Math.min(y1, Math.max(y0, y));
  for (let k = 0; k + 1 < xs.length; k++) {
    const [a, b] = [xs[k], xs[k + 1]];
    const [here, next] = [furrowAt(edges, a + 0.01), furrowAt(edges, b - 0.01)];
    if (!here || !next) {
      strips.push([[a, y0], [b, y0], [b, y1], [a, y1]]);
      continue;
    }
    const [low, high] = [[clamp(here[0]), clamp(next[0])], [clamp(here[1]), clamp(next[1])]];
    if (low[0] > y0 && low[1] > y0) strips.push([[a, y0], [b, y0], [b, low[1]], [a, low[0]]]);
    if (high[0] < y1 && high[1] < y1) strips.push([[a, high[0]], [b, high[1]], [b, y1], [a, y1]]);
  }
  return strips;
}

/** A wall in the flank's plane over `x` by `y`, from z0 `thick` on, torn open along the furrow. */
function tornWall(edges: readonly [number, number, number][], x: readonly [number, number], y: readonly [number, number], z0: number, thick: number): THREE.BufferGeometry {
  return mergeGeometries(tornStrips(edges, x, y).map((corners) => new THREE.ExtrudeGeometry(new THREE.Shape(corners.map(([a, b]) => new THREE.Vector2(a, b))), { depth: thick, bevelEnabled: false }).translate(0, 0, z0)));
}

/** Takes the paint of both flanks (see paint) off the furrow: the print on its flank goes with the plating it was on. */
function tornPaint(print: THREE.Mesh, side: number, edges: readonly [number, number, number][]) {
  const whole = print.geometry;
  whole.computeBoundingBox();
  const { min, max } = whole.boundingBox!;
  const [long, high] = [max.x - min.x, max.y - min.y];
  const flank = (of: number, strips: [number, number][][]) => strips.map((corners) => {
    const shape = new THREE.ShapeGeometry(new THREE.Shape(corners.map(([x, y]) => new THREE.Vector2(x, y))));
    const at = shape.getAttribute('position');
    const uv = shape.getAttribute('uv');
    // it reads the right way from outside: on the far flank it runs against x, and faces the other way
    for (let i = 0; i < at.count; i++) uv.setXY(i, of > 0 ? (at.getX(i) - min.x) / long : (max.x - at.getX(i)) / long, (at.getY(i) - min.y) / high);
    if (of < 0) {
      const index = shape.index!;
      for (let i = 0; i < index.count; i += 3) index.setXYZ(i, index.getX(i), index.getX(i + 2), index.getX(i + 1));
      for (let i = 0; i < at.count; i++) shape.getAttribute('normal').setXYZ(i, 0, 0, -1);
    }
    return shape.translate(0, 0, of > 0 ? max.z : min.z);
  });
  const [x, y] = [[min.x, max.x], [min.y, max.y]] as const;
  print.geometry = mergeGeometries([...flank(side, tornStrips(edges, x, y)), ...flank(-side, tornStrips([], x, y))]);
  whole.dispose();
}

/** Tears a furrow into a section already clad: what was fixed to the skin there is gone, the skin and the livery's band end in bent flaps, and behind them lie the ship's decks, partitions, frames and pipes, broken off (the section's core leaves the room for them, see furrowedCore). */
function furrow(half: THREE.Vector3, at: Furrow, into: HullParts) {
  const r = new Randomizer(at.seed + 1);
  const hz = half.z * BREACH_CORE;
  const { side } = at;
  const [from, to] = [Math.min(at.from, at.to), Math.max(at.from, at.to)];
  const edges = furrowEdges(at);
  // whatever sat on the flank there: plates, pods, clamps, runs of windows (these cut short, not lost whole)
  const box = new THREE.Box3();
  /** Where along x a part on this flank lies in the furrow, or null. */
  const torn = (part: THREE.BufferGeometry): [number, number] | null => {
    part.computeBoundingBox();
    box.copy(part.boundingBox!);
    if ((side > 0 ? box.min.z : -box.max.z) < hz * 0.94) return null;
    let hit: [number, number] | null = null;
    for (let x = box.min.x; x <= box.max.x; x += 6) {
      const edge = furrowAt(edges, x);
      if (edge && box.max.y > edge[0] && box.min.y < edge[1]) hit = [hit?.[0] ?? x, x];
    }
    return hit;
  };
  for (const list of [into.parts, into.inside]) list.splice(0, list.length, ...list.filter((part) => !torn(part)));
  for (const list of [into.lights, ...into.failing]) {
    const kept = list.flatMap((run) => {
      const hit = torn(run);
      if (!hit) return [run];
      const { min, max } = run.boundingBox!;
      return [[min.x, hit[0] - 20], [hit[1] + 20, max.x]].filter(([a, b]) => b - a > 30).map(([a, b]) => block(b - a, max.y - min.y, max.z - min.z, (a + b) / 2, (min.y + max.y) / 2, (min.z + max.z) / 2));
    });
    list.splice(0, list.length, ...kept);
  }
  into.parts.push(tornWall(edges, [from, to], [FURROW_LOW, FURROW_HIGH], side > 0 ? hz - SKIN : -hz, SKIN));
  // the edges in flaps: the skin's burst outwards, the band's struck inwards
  const band = half.y * 0.09;
  for (const [k, [x, low, high]] of edges.entries()) {
    if (!k || k + 1 === edges.length) continue;
    const gape = (high - low) / 300;
    for (const [y, up] of [[low, 1], [high, -1]] as const) {
      if (r.nextFloat() < 0.25) continue;
      const painted = y > band + 6;
      const tall = r.range(25, 85) * (0.3 + gape);
      const lean = painted ? -r.range(0.5, 1.4) : Math.min(r.range(0.5, 1.5), asin(Math.min(1, 50 / tall)));
      const flap = new THREE.BoxGeometry(r.range(14, 34), tall, 4).translate(0, (up * tall) / 2, 0);
      rotateZ(flap, r.range(-0.35, 0.35));
      rotateX(flap, up * side * lean);
      (painted ? into.livery : into.parts).push(flap.translate(x, y - up * 2, side * (painted ? half.z - 6 : hz - 2)).toNonIndexed());
    }
  }
  // the decks behind it, broken off in pieces, some hanging
  const back = side * (hz - FURROW_DEEP);
  for (const y of FURROW_DECKS) for (let x = from + 4; x < to - 4; ) {
    const long = Math.min(r.range(30, 110), to - 4 - x);
    const reach = FURROW_DEEP * r.range(0.3, 0.95);
    const list = r.nextFloat() < 0.5 ? into.parts : into.inside;
    list.push(block(long - 3, 5, reach, x + long / 2, y, back + (side * reach) / 2));
    if (r.nextFloat() < 0.45) {
      const tip = r.range(18, 40);
      const hang = rotateX(new THREE.BoxGeometry(long * r.range(0.5, 0.9), 4, tip).translate(0, 0, (side * tip) / 2), side * r.range(0.4, 1.2));
      list.push(hang.translate(x + long / 2, y, back + side * (reach - 2)).toNonIndexed());
    }
    x += long;
  }
  // partitions between the decks, frames from floor to ceiling, pipes and cables torn through
  for (const y of FURROW_DECKS.slice(0, -1)) for (let x = from + r.range(10, 70); x < to - 20; x += r.range(45, 130)) {
    const reach = FURROW_DEEP * r.range(0.25, 0.85);
    into.inside.push(block(4, FURROW_STOREY - 5, reach, x, y + FURROW_STOREY / 2, back + (side * reach) / 2));
  }
  for (let x = from + 45; x < to - 20; x += 80) into.parts.push(block(11, FURROW_HIGH - FURROW_LOW, 13, x, (FURROW_HIGH + FURROW_LOW) / 2, back + side * FURROW_DEEP * r.range(0.2, 0.5)));
  for (let k = 0; k < 16; k++) {
    const x = r.range(from + 20, to - 150);
    const long = r.range(60, 140);
    const y = FURROW_DECKS[1 + Math.floor(r.range(0, FURROW_DECKS.length - 1))] - r.range(8, 14);
    const z = back + side * FURROW_DEEP * r.range(0.3, 0.85);
    into.inside.push(turned([[x, 4], [x + long, 4]], y, z, 7));
    // its end sagging where it tore
    const sag = r.range(20, 46);
    into.inside.push(rotateZ(new THREE.CylinderGeometry(4, 4, sag, 7).translate(0, -sag / 2, 0), r.range(0.2, 0.9)).translate(x + long, y, z).toNonIndexed());
  }
}

/** The core of a section from `start` to `end`, with room behind a furrow's skin. */
function furrowedCore(half: THREE.Vector3, start: number, end: number, at: Furrow): THREE.BufferGeometry[] {
  const [hy, hz] = [half.y * BREACH_CORE, half.z * BREACH_CORE];
  const [from, to] = [Math.min(at.from, at.to), Math.max(at.from, at.to)];
  const long = to - from;
  const middle = (from + to) / 2;
  return [
    chamfered(from - start, hy * 2, hz * 2, 28, (start + from) / 2),
    chamfered(end - to, hy * 2, hz * 2, 28, (to + end) / 2),
    block(long, hy - FURROW_HIGH, hz * 2, middle, (hy + FURROW_HIGH) / 2),
    block(long, hy + FURROW_LOW, hz * 2, middle, (FURROW_LOW - hy) / 2),
    block(long, FURROW_HIGH - FURROW_LOW, hz * 2 - FURROW_DEEP, middle, (FURROW_HIGH + FURROW_LOW) / 2, (-at.side * FURROW_DEEP) / 2),
  ];
}

/** A spar (see hullSet): a girder across the hull that carried its antennas and its lines, tanks strapped into some of its bays, a cable run along it, some of its members gone. */
function spar(half: THREE.Vector3, { parts, inside, beacons }: HullParts) {
  const r = new Randomizer(BREACH_SEED + 3);
  const chord = 16;
  for (const [y, z] of [[1, 1], [1, -1], [-1, 1], [-1, -1]]) parts.push(block(half.x * 2, chord, chord, 0, y * (half.y - chord / 2), z * (half.z - chord / 2)));
  const { bay, ring } = lattice(half, 14, chord, 9, parts, () => r.nextFloat() < 0.12);
  for (let k = 0; k < 14; k++) {
    const [from, to] = [ring(k) + 12, ring(k) + bay - 12];
    if (r.nextFloat() < 0.4) {
      parts.push(turned([[from, 0], [from + 4, 22], [from + 18, 38], [from + 34, 44], [to - 34, 44], [to - 18, 38], [to - 4, 22], [to, 0]], -8, 0, 16));
      for (const x of [from + 34, to - 34]) inside.push(block(8, 8, half.z * 2 - 12, x, -56), turned([[x - 5, 45], [x - 5, 48], [x + 5, 48], [x + 5, 45]], -8, 0, 16));
    }
    // the lines along its top, sagging where a hanger tore
    const sag = r.nextFloat() < 0.3 ? r.range(20, 45) : 4;
    const [angle, long] = [atan2(sag, bay / 2), hypot(bay / 2, sag)];
    for (const z of [-34, -22, 30]) {
      inside.push(rotateZ(new THREE.BoxGeometry(long, 6, 6).translate(long / 2, 0, 0), -angle).translate(ring(k), half.y - 26, z).toNonIndexed());
      inside.push(rotateZ(new THREE.BoxGeometry(long, 6, 6).translate(-long / 2, 0, 0), angle).translate(ring(k) + bay, half.y - 26, z).toNonIndexed());
    }
  }
  // what stood at its ends: a mounting plate, its struts, a beacon
  for (const side of [1, -1]) {
    parts.push(chamfered(14, half.y * 2 - 30, half.z * 2 - 30, 24, side * (half.x - 16)));
    beacons.push(side * (half.x - 6), half.y - 8, 0);
  }
}

/** A round part along x (see revolve), its plating laid round it a whole number of times. */
function turned(profile: readonly (readonly [number, number])[], cy = 0, cz = 0, segments = 28): THREE.BufferGeometry {
  const widest = Math.max(...profile.map(([, radius]) => radius));
  const long = Math.abs(profile[profile.length - 1][0] - profile[0][0]);
  const part = tiledUv(revolve(profile, segments), Math.max(1, Math.round((2 * Math.PI * widest) / PLATING_TILE)) * PLATING_TILE, Math.max(long, PLATING_TILE / 2), PLATING_TILE).translate(0, cy, cz);
  part.userData.laid = true;
  return part;
}

/**
 * Armor over one flat side: plates in courses about `course` high laid from `r` over [u0, u1] by
 * [v0, v1] of the side, each standing out of it by its own thickness, a `lost` share of them
 * torn off so the frames beneath show. `put` turns a plate (its length, its height, its
 * thickness, its middle's u and v) into the box it is on that side.
 */
function armored(r: Randomizer, [u0, u1]: readonly [number, number], [v0, v1]: readonly [number, number], course: number, lost: number, put: (long: number, high: number, thick: number, u: number, v: number) => THREE.BufferGeometry): THREE.BufferGeometry[] {
  const plates: THREE.BufferGeometry[] = [];
  const courses = Math.max(1, Math.round((v1 - v0) / course));
  const high = (v1 - v0) / courses;
  for (let k = 0; k < courses; k++) {
    for (let u = u0; u < u1 - 1; ) {
      let long = r.range(0.8, 2.6) * high;
      // the last plate of a course reaches to its end, never a sliver
      if (u1 - u - long < high * 0.6) long = u1 - u;
      if (r.nextFloat() >= lost) plates.push(put(long - 5, high - 5, r.range(5, 13), u + long / 2, v0 + (k + 0.5) * high));
      u += long;
    }
  }
  return plates;
}

/**
 * What the bow's shield took on the voyage: a crater of `radius` at (`z`, `y`) of its face
 * (template units), `through` where it went through the plate.
 */
interface Strike {
  z: number;
  y: number;
  radius: number;
  through: boolean;
}

/** Strikes over a face `wide` by `high` to each side: a few great ones first, each smaller kind more often, as whatever drifts between the stars comes; the first `holes` went through. */
function strikes(r: Randomizer, wide: number, high: number, count: number, holes: number): Strike[] {
  return Array.from({ length: count }, (_, k) => {
    const through = k < holes;
    const radius = through ? r.range(48, 74) : 9 + 46 * pow(r.nextFloat(), 5);
    const edge = through ? 90 : 40;
    return { z: r.range(edge - wide, wide - edge), y: r.range(edge - high, high - edge), radius, through };
  });
}

/** The side of a cell of a struck face, and of the slabs it is made of (template units). */
const STRUCK_CELL = 9;
const SLAB = [130, 84] as const;
/**
 * The face of a plate of the bow's shield at `x`, `wide` by `high` to each side with its corners cut off by
 * `cut`: slabs of armor, each seated a little deeper or higher, bulging forward by `bulge` in the
 * middle, with the craters of its `hits`, their rims thrown up, and ragged holes, the metal round
 * them bent inwards, where one went through. Seen from ahead only.
 */
function struckFace(r: Randomizer, x: number, wide: number, high: number, cut: number, bulge: number, hits: readonly Strike[]): THREE.BufferGeometry {
  const [across, up] = [Math.round((wide * 2) / STRUCK_CELL), Math.round((high * 2) / STRUCK_CELL)];
  const [zAt, yAt] = [(k: number) => -wide + (k * wide * 2) / across, (k: number) => -high + (k * high * 2) / up];
  const slabs = Array.from({ length: 200 }, () => (r.nextFloat() < 0.07 ? 13 : r.range(-3, 4)));
  const positions: number[] = [];
  const open: boolean[] = [];
  for (let j = 0; j <= up; j++) for (let i = 0; i <= across; i++) {
    // shifted off the grid, so no tear runs along its lines
    const [z, y] = [zAt(i) + r.range(-0.36, 0.36) * STRUCK_CELL, yAt(j) + r.range(-0.36, 0.36) * STRUCK_CELL];
    const row = Math.floor((y + high) / SLAB[1]);
    const slab = slabs[(row * 13 + 14 + Math.floor((z + wide + (row & 1) * SLAB[0] * 0.5) / SLAB[0])) % slabs.length];
    let deep = slab + (bulge * (z * z + y * y)) / (high * high);
    let gone = false;
    const ragged = r.range(0.8, 1.2);
    for (const hit of hits) {
      const share = hypot(z - hit.z, y - hit.y) / hit.radius;
      if (share > 1.5) continue;
      // a bowl a third as deep as it is wide, its rim thrown up and running out
      deep += share < 1 ? hit.radius * (0.33 * (1 - share * share) - 0.09 * share * share) : -hit.radius * 0.09 * (1.5 - share) * 2;
      if (!hit.through) continue;
      if (share < 0.74 * ragged) gone = true;
      else if (share < 0.95) deep += 34 * ragged * (0.95 - share) * 3;
    }
    positions.push(x + Math.max(0, deep + 6), y, z);
    open.push(gone);
  }
  const index: number[] = [];
  const side = across + 1;
  for (let j = 0; j < up; j++) for (let i = 0; i < across; i++) {
    const corners = [j * side + i, j * side + i + 1, (j + 1) * side + i + 1, (j + 1) * side + i];
    if (corners.some((k) => open[k]) || Math.abs(zAt(i + 0.5)) + Math.abs(yAt(j + 0.5)) > wide + high - cut) continue;
    const [a, b, c, d] = corners;
    index.push(a, b, c, a, c, d);
  }
  const face = new THREE.BufferGeometry();
  face.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  face.setIndex(index);
  // beaten metal: every facet for itself
  const beaten = face.toNonIndexed();
  beaten.computeVertexNormals();
  return beaten;
}

/** An octagonal hoop across x from `x` on, `deep` along it, `y` by `z` to each side with its corners cut off by `cut`, `broad` from its outside to its opening. */
function hoop(x: number, deep: number, y: number, z: number, cut: number, broad: number): THREE.BufferGeometry {
  const ring = (back: number) => {
    const [h, w, c] = [y - back, z - back, cut - back * 0.586];
    return [[w, -h + c], [w, h - c], [w - c, h], [-w + c, h], [-w, h - c], [-w, -h + c], [-w + c, -h], [w - c, -h]].map(([a, b]) => new THREE.Vector2(a, b));
  };
  const outline = new THREE.Shape(ring(0));
  outline.holes.push(new THREE.Path(ring(broad).reverse()));
  return rotateY(new THREE.ExtrudeGeometry(outline, { depth: deep, bevelEnabled: false }), Math.PI / 2).translate(x, 0, 0);
}

/**
 * The bow's shield (template units, from the box's end): two plates of armor across the hull, a
 * gap between them where what the first stops bursts, on struts before the hull that starts BOW
 * behind them. Both are pitted by what a voyage of centuries ran into; what went through the
 * first left its spray on the second. A stepped frame holds each, clamped at its corners.
 */
const BOW = 190;
/** How far the shield's corners are cut off (template units): an octagon, no square. */
const BOW_CUT = 170;
function bowShield(half: THREE.Vector3, { parts, inside }: HullParts, r: Randomizer) {
  const front = -half.x;
  const [wide, high] = [half.z - 44, half.y - 44];
  const hits = strikes(r, wide, high, 52, 2);
  parts.push(struckFace(r, front, wide, high, BOW_CUT - 26, 34, hits));
  // what burst through the holes, spread over the second plate
  const spray = hits.filter((hit) => hit.through).flatMap((hit) => Array.from({ length: 22 }, () => ({ z: hit.z + r.range(-80, 80), y: hit.y + r.range(-80, 80), radius: r.range(10, 30), through: false })));
  parts.push(struckFace(r, front + 88, half.z - 20, half.y - 20, BOW_CUT - 12, 0, spray), chamfered(8, half.y * 2 - 30, half.z * 2 - 30, BOW_CUT - 12, front + 132));
  // the frames: the first stepped down towards its face, the second round the whole hull
  parts.push(hoop(front + 26, 26, half.y - 26, half.z - 26, BOW_CUT - 15, 34), hoop(front + 44, 28, half.y - 10, half.z - 10, BOW_CUT - 6, 40), hoop(front + 84, 46, half.y, half.z, BOW_CUT, 34));
  // clamps over the first frame, one bent away long ago
  for (const [y, z] of [[1, 0.4], [1, -0.4], [-1, 0.4], [-1, -0.4], [0.4, 1], [-0.4, 1], [0.4, -1], [-0.4, -1]] as const) {
    if (r.nextFloat() < 0.12) continue;
    const across = Math.abs(y) === 1;
    parts.push(block(64, across ? 52 : 38, across ? 38 : 52, front + 50, y * (half.y - (across ? 27 : 0)), z * (half.z - (across ? 0 : 27))));
  }
  for (const y of [-0.5, 0, 0.5]) for (const z of [-0.5, 0, 0.5]) {
    inside.push(rotateZ(new THREE.CylinderGeometry(22, 26, BOW - 134, 10), Math.PI / 2).translate(front + 134 + (BOW - 134) / 2, y * half.y, z * half.z));
  }
  for (const y of [-0.78, 0, 0.78]) for (const z of [-0.78, 0, 0.78]) if ((y || z) && !(y && z)) inside.push(rotateZ(new THREE.CylinderGeometry(15, 15, 30, 10), Math.PI / 2).translate(front + 78, y * half.y, z * half.z));
  inside.push(block(BOW - 134, half.y * 0.9, half.z * 0.9, front + 134 + (BOW - 134) / 2));
}

/** An engine block (see hullSet): a thrust frame clad in armor, tanks lying in its corners, the pumps and pipes on its stern, three bells, cold. */
function engine(half: THREE.Vector3, { parts, inside, linings }: HullParts, r: Randomizer) {
  const [fore, aft] = [-half.x, half.x * 0.2];
  const long = aft - fore;
  const middle = (fore + aft) / 2;
  // the frame's core, collars at both ends and ribs between them, the armor in the bays
  inside.push(chamfered(long - 20, half.y * 2 - 60, half.z * 2 - 60, 110, middle));
  const ribs = [fore + 22, fore + long * 0.36, fore + long * 0.68, aft - 22];
  for (const x of ribs) parts.push(chamfered(44, half.y * 2, half.z * 2, 110, x));
  for (let k = 0; k + 1 < ribs.length; k++) {
    const [from, to] = [ribs[k] + 26, ribs[k + 1] - 26];
    for (const side of [1, -1]) {
      parts.push(...armored(r, [-half.y + 116, half.y - 116], [from, to], 70, 0.13, (l, h, t, u, v) => block(h, l, t, v, u, side * (half.z - 30 + t / 2))));
      parts.push(...armored(r, [-half.z + 116, half.z - 116], [from, to], 70, 0.13, (l, h, t, u, v) => block(h, t, l, v, side * (half.y - 30 + t / 2), u)));
    }
  }
  // a tank in every corner, between the collars, banded
  for (const y of [1, -1]) for (const z of [1, -1]) {
    const [cy, cz] = [y * (half.y - 62), z * (half.z - 62)];
    const [a, b] = [fore + 50, aft - 50];
    parts.push(turned([[a, 0], [a + 6, 30], [a + 26, 52], [a + 50, 58], [b - 50, 58], [b - 26, 52], [b - 6, 30], [b, 0]], cy, cz, 20));
    for (const share of [0.2, 0.5, 0.8]) inside.push(turned([[a + (b - a) * share - 8, 58], [a + (b - a) * share - 8, 62], [a + (b - a) * share + 8, 62], [a + (b - a) * share + 8, 58]], cy, cz, 20));
  }
  // the thrust plate, and on it the bells with their pumps, throats and the pipes between them
  parts.push(chamfered(30, half.y * 1.72, half.z * 1.72, 140, aft + 12));
  const bells = [[0.45, 0], [-0.3, 0.45], [-0.3, -0.45]] as const;
  for (const [y, z] of bells) {
    const [cy, cz] = [y * half.y, z * half.z];
    const mouth = half.x - 4;
    const deep = mouth - (aft + 80);
    const wide = half.y * 0.48;
    const at = (share: number, radius: number): [number, number] => [aft + 80 + deep * share, wide * radius];
    const wall = [at(0, 0.3), at(0.12, 0.44), at(0.3, 0.63), at(0.55, 0.82), at(0.8, 0.94), at(1, 1)];
    parts.push(turned(wall, cy, cz, 36));
    // what one sees looking into it, a few of its tubes burst loose in the centuries since it last burned
    linings.push(bore(wall, 5, DEBRIS_SEED + 40 + linings.length).translate(0, cy, cz));
    // stiffening hoops, the last one the lip
    for (const share of [0.12, 0.3, 0.55, 0.8, 0.985]) {
      const radius = wide * [0.44, 0.63, 0.82, 0.94, 0.985][[0.12, 0.3, 0.55, 0.8, 0.985].indexOf(share)];
      const x = aft + 80 + deep * share;
      inside.push(turned([[x - 5, radius - 4], [x - 5, radius + 6], [x + 5, radius + 6], [x + 5, radius - 4]], cy, cz, 36).translate(-3, 0, 0));
    }
    // the chamber, its gimbal and two pumps beside it
    parts.push(turned([[aft + 20, 74], [aft + 44, 74], [aft + 60, 62], [aft + 84, 58]], cy, cz, 20));
    for (let k = 0; k < 6; k++) {
      const angle = (k * Math.PI) / 3 + 0.3;
      inside.push(rotateZ(new THREE.CylinderGeometry(7, 7, 70, 8), Math.PI / 2 - 0.35).applyMatrix4(new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), new THREE.Vector3(0, sin(angle), cos(angle)), new THREE.Vector3(0, -cos(angle), sin(angle)))).translate(aft + 54, cy + 84 * sin(angle), cz + 84 * cos(angle)));
    }
  }
  for (const [y, z, long] of [[0.42, 0.55, 150], [0.42, -0.55, 150], [-0.1, 0, 110], [-0.72, 0, 130]] as const) {
    parts.push(turned([[aft + 20, 0], [aft + 24, 44], [aft + long * 0.7, 44], [aft + long * 0.86, 30], [aft + long, 0]], y * half.y, z * half.z, 18));
    inside.push(block(12, 12, Math.abs(z) * half.z * 0.9 + 60, aft + 50, y * half.y, (z * half.z) / 2));
  }
}

/** The bridge tower (see hullSet): storeys stepped in towards the top, each armored round its decks of windows, the bridge reaching out over them on both sides, a lattice mast with dishes. */
function bridge(half: THREE.Vector3, { parts, inside, lights, beacons }: HullParts, r: Randomizer) {
  /** A storey from `y0` to `y1`, `x` and `z` half wide: a chamfered core, ribs at its corners, armor over its four sides with a deck of windows left free every `deck`. */
  const storey = (y0: number, y1: number, x: number, z: number, deck: number, lost: number) => {
    const high = y1 - y0;
    const upright = (wide: number, deep: number, cut: number, from: number, to: number) => rotateZ(chamfered(to - from, wide * 2, deep * 2, cut), Math.PI / 2).translate(0, (from + to) / 2, 0);
    // a collar between two storeys has no deck of its own
    if (high < 60) {
      parts.push(upright(x, z, 38, y0, y1));
      return;
    }
    inside.push(upright(x - 14, z - 14, 34, y0, y1));
    parts.push(upright(x, z, 38, y0, y0 + 14), upright(x, z, 38, y1 - 14, y1));
    const decks = Math.max(1, Math.round((high - 28) / deck));
    for (let k = 0; k < decks; k++) {
      const [low, top] = [y0 + 14 + ((high - 28) * k) / decks, y0 + 14 + ((high - 28) * (k + 1)) / decks];
      for (const side of [1, -1]) {
        const faces = [[z, (l: number, h: number, t: number, u: number, v: number) => block(t, h, l, side * (x - 14 + t / 2), v, u)], [x, (l: number, h: number, t: number, u: number, v: number) => block(l, h, t, u, v, side * (z - 14 + t / 2))]] as const;
        for (const [wide, put] of faces) {
          parts.push(...armored(r, [-wide + 40, wide - 40], [low + 12, top], top - low - 12, lost, put));
          // the deck's windows, in the slot under its armor
          const run = r.range(0.45, 0.85) * (wide - 44) * 2;
          lights.push(put(run, 6, 3, r.range(-0.5, 0.5) * ((wide - 44) * 2 - run), low + 6));
        }
      }
    }
  };
  const h = half.y;
  storey(-h, -h * 0.55, half.x, half.z, 62, 0.05);
  storey(-h * 0.55, -h * 0.05, half.x * 0.8, half.z * 0.82, 58, 0.08);
  storey(-h * 0.05, h * 0.26, half.x * 0.62, half.z * 0.66, 62, 0.08);
  // buttresses up the foot's shoulders
  for (const x of [-0.5, 0, 0.5]) for (const side of [1, -1]) parts.push(rotateX(new THREE.BoxGeometry(26, 130, 24), side * -0.28).translate(x * half.x, -h * 0.47, side * half.z * 0.86));
  // the bridge, reaching out over the storeys on both sides, a band of windows all round it
  storey(h * 0.26, h * 0.31, half.x * 0.7, half.z * 0.86, 40, 0);
  storey(h * 0.31, h * 0.48, half.x * 0.78, half.z, 46, 0.04);
  storey(h * 0.48, h * 0.55, half.x * 0.5, half.z * 0.6, 40, 0.1);
  // the mast: four rails leaning together, rungs, a yard, two dishes, one of them hanging
  const [foot, head] = [h * 0.55, h - 10];
  for (const x of [1, -1]) for (const z of [1, -1]) {
    const rail = new THREE.BoxGeometry(7, head - foot, 7);
    rotateX(rotateZ(rail, x * 0.12), z * -0.12);
    inside.push(rail.translate(x * 20, (foot + head) / 2, z * 20));
  }
  for (let k = 1; k < 7; k++) {
    const wide = 80 - k * 9;
    const y = foot + ((head - foot) * k) / 7;
    inside.push(block(wide, 5, 5, 0, y, 0), block(5, 5, wide, 0, y, 0));
  }
  inside.push(block(10, 8, half.z * 1.1, 0, h * 0.8));
  parts.push(rotateZ(dish(60, 20), 0.5).translate(half.x * 0.42, h * 0.62, 0), rotateX(dish(42, 15), 2.1).translate(0, h * 0.78, half.z * 0.5));
  beacons.push(0, h - 4, 0, 0, h * 0.8 + 8, half.z * 0.55, 0, h * 0.8 + 8, -half.z * 0.55);
}

/**
 * The hull sections of the world ship PAAA 01 (see README, "The universe"), industrial and
 * angular: a core clad in armor between frames of girders, a spine on its back, tanks under its
 * belly, pods of cargo and pipes along the flanks (see outfit), a smooth band of
 * plating on each flank carrying the livery, rows of windows below it, all within the section's
 * collider box, which is its collision shape. 0 a hull section, 1 a section torn off at one end,
 * 2 an engine block with three bells (see engine), 3 the bridge tower (see bridge), 4 a long spar (see spar); 5, 6 and 7 hull
 * sections with the ship's paint (see HULL_PAINT). The sections carry shattered biodomes on
 * their backs. The ship died long ago: its plating, its break and its drive are cold and dark,
 * frost grows on its shadow side, and only the emergency power still lights some of its windows
 * and its red beacons (see world/worldship).
 */
export function hullSet(): TemplateSet {
  const metal = plating(0xb8bec8);
  const dark = plating(0x7c818b);
  // the inside of the ship, bared at its torn ends: decks, frames and linings in dull paint
  const inner = plating(0x34373d);
  const uvs = new Randomizer(DEBRIS_SEED + 5);
  const windows = windowMaterials(windowTexture(DEBRIS_SEED + 2));
  const glass = domeGlass();
  const garden = frozenGarden();
  const livery = frosted(new THREE.MeshStandardMaterial({ ...surfaced(wornSurface(DEBRIS_SEED + 4, LIVERY), RELIEF), color: 0xc4c0b4 }), 'paint');
  const r = new Randomizer(DEBRIS_SEED + 3);
  const armor = new Randomizer(DEBRIS_SEED + 7);
  const outside = new Randomizer(DEBRIS_SEED + 8);
  const L = HULL_LENGTH;

  /** A section's body: a core on frames, a spine on top, its outfit, the livery's band and window decks on both flanks, biodomes on its back with `domes`. */
  const section = (half: THREE.Vector3, end: number, into: HullParts, domes: boolean, start = -half.x, wound: Furrow | null = null) => {
    const { parts } = into;
    const length = end - start;
    const middle = (start + end) / 2;
    const frame = length / 7;
    into.inside.push(...(wound ? furrowedCore(half, start, end, wound) : [chamfered(length, half.y * 1.6, half.z * 1.6, 28, middle)]));
    const edges = wound && furrowEdges(wound);
    // where a frame crosses the furrow it is torn off with the skin
    const gapAt = (x: number) => {
      const edge = edges && furrowAt(edges, x);
      return edge && edge[1] - edge[0] > 60 ? { side: wound!.side, low: edge[0], high: edge[1] } : null;
    };
    // the frames stop a hair short of the band's face, so the two never fight
    const frames = Array.from({ length: 7 }, (_, k) => start + 40 + k * frame);
    for (const x of frames) parts.push(...frameRing(half, x, gapAt(x)));
    // the spine on top, broken by the domes where they sit: a housing with its lids, a pipe on each side
    frames.forEach((x, k) => {
      const [from, to] = [x + 30, Math.min(x + frame - 30, end)];
      if (domes && k % 2) return;
      parts.push(chamfered(to - from, half.y * 0.19, half.z * 0.5, 18, (from + to) / 2, half.y * 0.89));
      for (let at = from + 26; at < to - 20; at += 44) parts.push(chamfered(30, half.y * 0.2, half.z * 0.36, 12, at, half.y * 0.898));
      for (const side of [1, -1]) into.inside.push(turned([[from, 9], [to, 9]], half.y * 0.85, side * half.z * 0.34, 8));
    });
    outfit(half, frames, end, domes, into, outside);
    for (const side of [1, -1]) {
      // the band the livery is painted on, flush with the collider's flank
      if (edges && side === wound!.side) into.livery.push(tornWall(edges, [middle - length * 0.47, middle + length * 0.47], [half.y * 0.09, half.y * 0.81], side > 0 ? half.z * 0.9 : -half.z, half.z * 0.1));
      else into.livery.push(block(length * 0.94, half.y * 0.72, half.z * 0.1, middle, half.y * 0.45, side * half.z * 0.95));
      for (const deck of DECKS) {
        // shifted along the deck, but never past the section's ends
        const share = r.range(0.5, 0.9);
        const shift = r.range(-1, 1) * Math.min(0.1, 0.49 - share / 2);
        const run = block(length * share, 10, 6, middle + shift * length, deck * half.y, side * half.z * 0.81);
        const circuit = r.nextFloat();
        (circuit < FAILING_SHARE ? into.failing[circuit < FAILING_SHARE / 2 ? 0 : 1] : into.lights).push(run);
      }
    }
    // beacons at both ends of the spine and on each flank's middle above the band
    into.beacons.push(start + 60, half.y, 0, end - 60, half.y, 0, middle, half.y * 0.86, half.z, middle, half.y * 0.86, -half.z);
    if (!domes) return;
    // a dome between every other pair of frames
    for (let k = 1; k < 7; k += 2) biodome(r, start + 40 + (k + 0.5) * frame, half.y * 0.8, 0, DOME_RADIUS, DOME_RISE, into.glass, parts, into.garden);
  };
  const painted = (type: number) => (half: THREE.Vector3, into: HullParts) => {
    // the foremost section carries the bow's shield before it
    const start = type === BOW_TYPE ? -half.x + BOW : -half.x;
    const wound = FURROWS[type] ?? null;
    section(half, half.x, into, true, start, wound);
    if (wound) furrow(half, wound, into);
    if (type === BOW_TYPE) bowShield(half, into, armor);
    const print = paint(HULL_PAINT[type], DEBRIS_SEED + 10 + type, (start + half.x) / 2, half.y * 0.45, half.z, (half.x - start) * 0.9);
    if (wound) tornPaint(print, wound.side, furrowEdges(wound));
    into.decals.push(print);
  };

  // each built within its collider box (see HULL_BOXES)
  const builds: ((half: THREE.Vector3, into: HullParts) => void)[] = [
    (half, into) => section(half, half.x, into, true),
    (half, into) => {
      // whole up to a bulkhead short of the middle, torn open from there to the end of the box
      section(half, half.x * BREACH_BULKHEAD, into, false);
      breach(half, into);
    },
    (half, into) => engine(half, into, armor),
    (half, into) => bridge(half, into, armor),
    spar,
    painted(5),
    painted(6),
    painted(7),
    (half, into) => keel(half, into, false),
    (half, into) => keel(half, into, true),
  ];
  const flat = (geometries: THREE.BufferGeometry[]) => mergeGeometries(geometries.map((p) => (p.hasAttribute('uv') ? p.deleteAttribute('uv') : p)));
  // each part takes the plating at its own place, mirrored or not, so neighbors never show the same stretch of it
  const plated = (geometries: THREE.BufferGeometry[], tile: number) =>
    merged(
      geometries.map((p) => {
        // a round part brings its own (see turned), a flat one takes it from the box's sides
        const uv = (p.userData.laid ? p : boxUv(p, tile)).getAttribute('uv');
        const [du, dv, mirror] = [uvs.nextFloat(), uvs.nextFloat(), uvs.nextFloat() < 0.5 ? -1 : 1];
        for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * mirror + du, uv.getY(i) + dv);
        return p;
      }),
    );
  // the keel's girder is laid out at its true size, the sections grown 7-fold: the plating keeps its true scale on both
  const tileOf = (i: number) => (i >= KEEL_TYPE ? PLATING_TILE * SECTION_SCALE : PLATING_TILE);
  const near = HULL_BOXES.map((half, i) => {
    const into: HullParts = { parts: [], inside: [], linings: [], livery: [], lights: [], failing: [[], []], glass: [], garden: [], beacons: [], decals: [] };
    builds[i](half, into);
    const group = new THREE.Group();
    group.add(new THREE.Mesh(plated(into.parts, tileOf(i)), half.y < L * 0.05 ? dark : metal));
    if (into.inside.length) group.add(new THREE.Mesh(plated(into.inside, tileOf(i)), inner));
    if (into.linings.length) group.add(bores(into.linings, 'cold'));
    if (into.livery.length) group.add(new THREE.Mesh(boxUv(flat(into.livery), TILE), livery));
    if (into.lights.length) group.add(new THREE.Mesh(boxUv(flat(into.lights), 400), windows.steady));
    into.failing.forEach((runs, i) => runs.length && group.add(new THREE.Mesh(boxUv(flat(runs), 400), windows.failing[i])));
    if (into.glass.length) {
      const pane = new THREE.Mesh(flat(into.glass), glass);
      pane.userData.shadowless = true;
      group.add(pane);
    }
    if (into.garden.length) group.add(new THREE.Mesh(flat(into.garden), garden));
    if (into.beacons.length) group.add(beacons(into.beacons, r));
    for (const decal of into.decals) group.add(decal);
    group.add(collider(half.clone().round(), 1));
    return group;
  });
  // the keel's girder from afar: its chords and its plating, no lattice (see keelFar)
  const far: THREE.Object3D[] = [];
  for (let i = KEEL_TYPE; i < HULL_BOXES.length; i++) {
    const group = new THREE.Group();
    group.add(new THREE.Mesh(plated(keelFar(HULL_BOXES[i], i > KEEL_TYPE), tileOf(i)), metal));
    far[i] = group;
  }
  return { near, far, box: true };
}
