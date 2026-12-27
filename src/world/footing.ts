import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, exp, hypot, sin } from '../detmath';
import { hazeUniforms } from '../view/haze';
import { Noise } from './noise';
import { type GroundGrid, gridHeight, lines } from './groundlod';
import { SOIL_UNIFORMS, type SoilKind, soilRead, soilTexture } from './soil';

/**
 * Where a building meets the ground: the dust round its foot darker, the sky and the bright
 * ground hidden from it by the walls, and the pools its lamps and lit windows throw on it, the
 * ground's small relief (see world/soil) standing out in their light, away from the lamp. One
 * sheet laid on the ground as it is drawn, seen from above only, light and shade baked into its
 * corners; one draw call, on every rung of the picture's quality.
 *
 * Nothing stands on a ground like a box on a table: whoever builds on an airless world banks its
 * dust and rubble up against the walls (a shield against radiation and the cold), and a wreck
 * ploughs it up. So a building with a `bank` stands in a bank of its ground (see banks): uneven,
 * low here and high there, steep at the wall and running out flat, let down in front of its doors.
 * Looks only: a hull meets the building's box behind it.
 */

/** A building's footprint in its own frame (units): a box from x0, z0 to x1, z1, or a round one of a middle x, z and a radius. */
export type Footprint = readonly [number, number, number, number] | readonly [number, number, number];
/** A lamp in the building's frame: where it hangs and its light: what it adds to the ground straight below it from 1 m. */
export interface GroundLamp {
  at: THREE.Vector3;
  light: THREE.Color;
}

/** A building standing on a ground, for the ground to lay its footing (see reliefGround): its footprint and lamps in its frame, where its frame's middle stands, how far over the ground there, and how it is turned. */
export interface Stand {
  prints: readonly Footprint[];
  lamps: readonly GroundLamp[];
  x: number;
  z: number;
  rise: number;
  turn: THREE.Quaternion;
  bank?: Bank;
}

/** The ground banked up against a building's walls: how high on average (units), and where it is let down (its doors, in the building's frame). */
export interface Bank {
  high: number;
  doors?: readonly Footprint[];
}

/** The sheet's cells (units, 3 m), and how far it reaches round the building (units, 60 m). */
const CELL = 60;
const REACH = 1200;
/** How far the shade spreads from a wall (units: a hard foot of 2 m, a soft one of 15 m) and how dark each is. */
const FOOT = [{ spread: 40, dark: 0.55 }, { spread: 300, dark: 0.4 }] as const;
/** How far over the ground the sheet lies (units, 30 cm). */
const LIFT = 6;

/** The way from (x, z) to a footprint, 0 inside it. */
export function away(print: Footprint, x: number, z: number): number {
  if (print.length === 3) return Math.max(0, hypot(x - print[0], z - print[1]) - print[2]);
  const [x0, z0, x1, z1] = print;
  const dx = Math.max(x0 - x, 0, x - x1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return Math.sqrt(dx * dx + dz * dz);
}

/** How much of the sheet shows `d` units in from its rim: nothing at the rim, all of it 45 m in, eased at both ends. */
function fade(d: number): number {
  const t = Math.min(1, d / 900);
  return t * t * (3 - 2 * t);
}

/** The shade (0..1) round `prints` at (x, z). */
export function footShade(prints: readonly Footprint[], x: number, z: number): number {
  let open = 1;
  for (const print of prints) {
    const d = away(print, x, z);
    for (const { spread, dark } of FOOT) open *= 1 - dark * exp(-d / spread);
  }
  return 1 - open;
}

/** A sheet's corners in the building's frame, `nx` by `nz` cells: where corner (ix, iz) lies, and how much of the sheet shows there. */
interface Sheet {
  nx: number;
  nz: number;
  at(ix: number, iz: number): [number, number];
  rim(ix: number, iz: number): number;
  /** How far over the ground as drawn the corner lies, on a bank (units). */
  over?(ix: number, iz: number): number;
}

/** The details a sheet comes in, for buildings seen from afar: every how many-th corner it takes along the wall and out from it. */
export const FOOT_DETAILS = [[1, 1], [3, 2], [8, 4]] as const;

/** `sheet` with only the corners of `detail` (see FOOT_DETAILS), its first and last always among them. */
function thinned(sheet: Sheet, detail: number): Sheet {
  if (detail === 0) return sheet;
  const [along, out] = FOOT_DETAILS[detail];
  const [xs, zs] = [lines(0, sheet.nx, along), lines(0, sheet.nz, out)];
  return {
    nx: xs.length - 1,
    nz: zs.length - 1,
    at: (ix, iz) => sheet.at(xs[ix], zs[iz]),
    rim: (ix, iz) => sheet.rim(xs[ix], zs[iz]),
    over: sheet.over && ((ix, iz) => sheet.over!(xs[ix], zs[iz])),
  };
}

/** The rings a round building's sheet has, closer together towards its wall, and how long the stretch between two spokes is at the wall (units, 10 m). */
const RINGS = 20;
const SPOKE = 200;

/** The sheet round one round building: rings from its wall out, nothing under it. */
function roundSheet([x, z, radius]: readonly [number, number, number]): Sheet {
  const nx = Math.max(48, Math.ceil((2 * Math.PI * radius) / SPOKE));
  const out = (iz: number) => (REACH * iz * iz) / (RINGS * RINGS);
  return {
    nx,
    nz: RINGS,
    at: (ix, iz) => {
      // turning against the clock seen from above, so the faces look up
      const a = (-ix / nx) * 2 * Math.PI;
      return [x + (radius + out(iz)) * cos(a), z + (radius + out(iz)) * sin(a)];
    },
    rim: (_, iz) => fade(REACH - out(iz)),
  };
}

/** The sheet over `prints`: a grid over all of them and REACH round them. */
function squareSheet(prints: readonly Footprint[]): Sheet {
  const box = new THREE.Box2();
  for (const print of prints) {
    const [x0, z0, x1, z1] = print.length === 3 ? [print[0] - print[2], print[1] - print[2], print[0] + print[2], print[1] + print[2]] : print;
    box.expandByPoint(new THREE.Vector2(x0, z0)).expandByPoint(new THREE.Vector2(x1, z1));
  }
  box.expandByScalar(REACH);
  const size = box.getSize(new THREE.Vector2());
  const [nx, nz] = [Math.ceil(size.x / CELL), Math.ceil(size.y / CELL)];
  return {
    nx,
    nz,
    at: (ix, iz) => [box.min.x + (ix / nx) * size.x, box.min.y + (iz / nz) * size.y],
    rim: (ix, iz) => fade(Math.min(ix, nx - ix) * (size.x / nx)) * fade(Math.min(iz, nz - iz) * (size.y / nz)),
  };
}

/** A bank's rings from the wall out, how far it starts inside the wall (units, 2 m), how far it runs out for its height, and how deep it ends under the ground (units, 40 cm). */
const BANK_RINGS = 8;
const BANK_IN = 40;
const BANK_RUN = 3.6;
const BANK_UNDER = 8;
/** The stretch between two of a bank's spokes along a wall (units, 2.5 m), and how many turn round a corner. */
const BANK_SPOKE = 50;
const BANK_CORNER = 5;
/** How the heights of all banks wander along their walls: in long swells and in short heaps (units, 45 m and 9 m). */
const heaps = new Noise(7731);
const SWELL = 900;
const HEAP = 180;

/** Round a footprint once, turning against the clock seen from above: where each spoke leaves the wall, which way it runs out, and how far inside the wall it starts (not at all where it turns round a corner, so its sheet never folds over). */
function spokes(print: Footprint): [x: number, z: number, outX: number, outZ: number, inside: number][] {
  const list: [number, number, number, number, number][] = [];
  if (print.length === 3) {
    const [x, z, radius] = print;
    const n = Math.max(24, Math.ceil((2 * Math.PI * radius) / BANK_SPOKE));
    for (let i = 0; i <= n; i++) {
      const a = (-i / n) * 2 * Math.PI;
      list.push([x + radius * cos(a), z + radius * sin(a), cos(a), sin(a), BANK_IN]);
    }
    return list;
  }
  const [x0, z0, x1, z1] = print;
  const corners = [[x1, z1], [x1, z0], [x0, z0], [x0, z1], [x1, z1]] as const;
  for (let side = 0; side < 4; side++) {
    const [[ax, az], [bx, bz]] = [corners[side], corners[side + 1]];
    const n = Math.max(1, Math.ceil((Math.abs(bx - ax) + Math.abs(bz - az)) / BANK_SPOKE));
    const facing = (-side * Math.PI) / 2;
    for (let i = 0; i <= n; i++) list.push([ax + ((bx - ax) * i) / n, az + ((bz - az) * i) / n, cos(facing), sin(facing), i > 0 && i < n ? BANK_IN : 0]);
    for (let i = 1; i < BANK_CORNER; i++) {
      const a = facing - ((i / BANK_CORNER) * Math.PI) / 2;
      list.push([bx, bz, cos(a), sin(a), 0]);
    }
  }
  list.push(list[0]);
  return list;
}

/** The bank round one footprint: rings from inside its wall out to where it ends under the ground. */
function bankSheet(print: Footprint, { high, doors = [] }: Bank): Sheet {
  const round = spokes(print).map(([x, z, outX, outZ, inside]) => {
    const swell = heaps.fractal(x / SWELL, 0.5, z / SWELL, 2);
    const heap = heaps.fractal(x / HEAP, 7.5, z / HEAP, 2);
    let open = 1;
    for (const door of doors) open = Math.min(open, away(door, x, z) / 100);
    const top = high * Math.max(0.1, 0.9 + 1.3 * swell + 0.5 * heap) * open * open;
    return { x, z, outX, outZ, inside, top, run: inside + BANK_RUN * (0.5 * high + 0.5 * top) };
  });
  const out = (ix: number, iz: number) => -round[ix].inside + (round[ix].run * iz) / BANK_RINGS;
  return {
    nx: round.length - 1,
    nz: BANK_RINGS,
    at: (ix, iz) => [round[ix].x + round[ix].outX * out(ix, iz), round[ix].z + round[ix].outZ * out(ix, iz)],
    rim: (ix, iz) => fade(REACH - out(ix, iz)),
    over: (ix, iz) => {
      const { x, z, outX, outZ, top } = round[ix];
      const left = 1 - iz / BANK_RINGS;
      const d = out(ix, iz);
      // heaps on its slope, none where it ends
      const lumps = 0.25 * top * heaps.fractal((x + outX * d) / 90, 3.5, (z + outZ * d) / 90, 2) * left;
      return (top + BANK_UNDER) * left * restEase(left) - BANK_UNDER + lumps;
    },
  };
}

/** A bank's slope: near the angle its rubble rests at by the wall, flatter and flatter on the way out. */
const restEase = (left: number) => 0.35 + 0.65 * left;

/** The banks of the ground against every building of `stands` that has one, in the frame of the ground whose drawn grid is `grid`, for the ground's own material, in `detail` (see FOOT_DETAILS); null if none has. */
export function banks(stands: readonly Stand[], grid: GroundGrid, detail = 0): THREE.BufferGeometry | null {
  const parts = stands.flatMap(({ prints, bank, ...stand }) => {
    if (!bank) return [];
    const pose = poseOf(stand, grid);
    return prints.map((print) => {
      const sheet = thinned(bankSheet(print, bank), detail);
      const positions = new Float32Array((sheet.nx + 1) * (sheet.nz + 1) * 3);
      const p = new THREE.Vector3();
      for (let iz = 0; iz <= sheet.nz; iz++) for (let ix = 0; ix <= sheet.nx; ix++) onGround(sheet, ix, iz, pose, grid, p).toArray(positions, (iz * (sheet.nx + 1) + ix) * 3);
      const geometry = new THREE.BufferGeometry();
      geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
      geometry.setIndex(sheetIndex(sheet));
      geometry.computeVertexNormals();
      return geometry;
    });
  });
  return parts.length ? mergeGeometries(parts) : null;
}

/** Corner (ix, iz) of `sheet` in the ground's frame (into `p`), on the ground as drawn or on the bank over it. */
function onGround(sheet: Sheet, ix: number, iz: number, pose: THREE.Matrix4, grid: GroundGrid, p: THREE.Vector3): THREE.Vector3 {
  const [x, z] = sheet.at(ix, iz);
  p.set(x, 0, z).applyMatrix4(pose);
  // a wall leaning over the ground meets it beside its middle's foot
  p.set(x, gridHeight(grid, p.x, p.z) - p.y, z).applyMatrix4(pose);
  p.y = gridHeight(grid, p.x, p.z) + (sheet.over?.(ix, iz) ?? 0);
  return p;
}

/** A sheet's faces, looking up. */
function sheetIndex({ nx, nz }: Sheet): number[] {
  const index: number[] = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  }
  return index;
}

/** The sheets round a building of `prints`, each with the detail it comes in where `detail` is asked for. */
function sheetsOf(prints: readonly Footprint[], bank: Bank | undefined, detail: number): [Sheet, number][] {
  const [first] = prints;
  return [prints.length === 1 && first.length === 3 ? [roundSheet(first), detail] : [squareSheet(prints), Math.min(1, detail)], ...(bank ? prints.map((print): [Sheet, number] => [bankSheet(print, bank), detail]) : [])];
}

/** The footing of a building of `prints` and `lamps`, in its frame, on `grid`; `pose` takes the building's frame into the ground's, whose small relief is of `soil`; with a `bank`, on it too; in `detail` (see FOOT_DETAILS; a square sheet never in the coarsest, which would lose the pools of light). */
export function footing(prints: readonly Footprint[], lamps: readonly GroundLamp[], grid: GroundGrid, pose: THREE.Matrix4, soil: SoilKind = 'dust', bank?: Bank, detail = 0): THREE.Mesh {
  const parts = sheetsOf(prints, bank, detail).map(([sheet, taken]) => thinned(sheet, taken)).map((sheet) => sheetGeometry(sheet, prints, lamps, grid, pose));
  const mesh = new THREE.Mesh(parts.length > 1 ? mergeGeometries(parts) : parts[0], footingMaterial(soil));
  mesh.userData.shadowless = true;
  return mesh;
}

/** One sheet of a footing, the shade and the light baked into its corners. */
function sheetGeometry(sheet: Sheet, prints: readonly Footprint[], lamps: readonly GroundLamp[], grid: GroundGrid, pose: THREE.Matrix4): THREE.BufferGeometry {
  const { nx, nz } = sheet;
  const positions = new Float32Array((nx + 1) * (nz + 1) * 3);
  const colors = new Float32Array((nx + 1) * (nz + 1) * 4);
  // where a corner lies on the ground, and the way from there to the lamps that light it, level over upright
  const ground = new Float32Array((nx + 1) * (nz + 1) * 4);
  const back = pose.clone().invert();
  const lean = new THREE.Vector3();
  const p = new THREE.Vector3();
  const lit = new THREE.Color();
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const k = iz * (nx + 1) + ix;
      const [x, z] = sheet.at(ix, iz);
      onGround(sheet, ix, iz, pose, grid, p).y += LIFT;
      ground.set([p.x, p.z], k * 4);
      p.applyMatrix4(back);
      p.toArray(positions, k * 3);
      // nothing left of either at the sheet's rim
      const rim = sheet.rim(ix, iz);
      lit.setRGB(0, 0, 0);
      lean.set(0, 1e-9, 0);
      for (const lamp of lamps) {
        const [dx, dy, dz] = [p.x - lamp.at.x, lamp.at.y - p.y, p.z - lamp.at.z];
        const d2 = dx * dx + dy * dy + dz * dz + 400;
        const share = (400 * Math.max(0, dy)) / (d2 * Math.sqrt(d2));
        lit.r += lamp.light.r * share;
        lit.g += lamp.light.g * share;
        lit.b += lamp.light.b * share;
        lean.x -= dx * share * lamp.light.g;
        lean.y += Math.max(0, dy) * share * lamp.light.g;
        lean.z -= dz * share * lamp.light.g;
      }
      lean.transformDirection(pose);
      ground.set([lean.x / lean.y, lean.z / lean.y], k * 4 + 2);
      colors.set([lit.r * rim, lit.g * rim, lit.b * rim, footShade(prints, x, z) * rim], k * 4);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('ground', new THREE.BufferAttribute(ground, 4));
  geometry.setIndex(sheetIndex(sheet));
  return geometry;
}

/** What a footing is drawn with, over a ground whose small relief is of `soil`. */
function footingMaterial(soil: SoilKind): THREE.MeshBasicMaterial {
  // the light added, the ground under it dimmed by the shade, in one blend
  const material = new THREE.MeshBasicMaterial({
    vertexColors: true,
    transparent: true,
    depthWrite: false,
    blending: THREE.CustomBlending,
    blendSrc: THREE.OneFactor,
    blendDst: THREE.OneMinusSrcAlphaFactor,
    polygonOffset: true,
    polygonOffsetFactor: -2,
    polygonOffsetUnits: -4,
  });
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.uniforms.soilMap = { value: soilTexture(soil) };
    shader.vertexShader = shader.vertexShader.replace('void main() {', 'attribute vec4 ground;\nvarying vec4 vGround;\nvoid main() {\n  vGround = ground;');
    shader.fragmentShader = shader.fragmentShader
      .replace('void main() {', `varying vec4 vGround;\n${SOIL_UNIFORMS}void main() {`)
      .replace('#include <color_fragment>', `#include <color_fragment>${soilRead('vGround.xy')}
  // a slope towards the lamp takes more of its light, one away from it less, a hollow least
  diffuseColor.rgb *= clamp( 1.0 - dot( soilSlope, vGround.zw ), 0.0, 2.5 ) * soilOpen * soilOpen;`);
  };
  return material;
}

/** The frame of a stand's building in its ground's. */
function poseOf({ x, z, rise, turn }: Pick<Stand, 'x' | 'z' | 'rise' | 'turn'>, grid: GroundGrid): THREE.Matrix4 {
  return new THREE.Matrix4().makeRotationFromQuaternion(turn).setPosition(x, gridHeight(grid, x, z) + rise, z);
}

/** The footing of `stand` in the frame of the ground it stands on, whose drawn grid is `grid`. */
export function footingOn(stand: Stand, grid: GroundGrid, soil?: SoilKind, detail = 0): THREE.Mesh {
  const pose = poseOf(stand, grid);
  const mesh = footing(stand.prints, stand.lamps, grid, pose, soil, stand.bank, detail);
  mesh.position.setFromMatrixPosition(pose);
  mesh.quaternion.copy(stand.turn);
  return mesh;
}

/** How far (units) what lies round `stand` on `grid` strays up or down at most in `detail` from its finest: its sheets take only some of the ground's corners. */
export function footStray(stand: Stand, grid: GroundGrid, detail: number): number {
  const pose = poseOf(stand, grid);
  const p = new THREE.Vector3();
  let most = 0;
  for (const [sheet, taken] of sheetsOf(stand.prints, stand.bank, detail)) {
    const wide = sheet.nx + 1;
    const heights = Float32Array.from({ length: wide * (sheet.nz + 1) }, (_, k) => onGround(sheet, k % wide, Math.floor(k / wide), pose, grid, p).y);
    const [along, out] = FOOT_DETAILS[taken];
    const [xs, zs] = [lines(0, sheet.nx, along), lines(0, sheet.nz, out)];
    for (let i = 0; i + 1 < xs.length; i++) {
      for (let j = 0; j + 1 < zs.length; j++) {
        const at = (ix: number, iz: number) => heights[iz * wide + ix];
        const [a, b, c, d] = [at(xs[i], zs[j]), at(xs[i + 1], zs[j]), at(xs[i], zs[j + 1]), at(xs[i + 1], zs[j + 1])];
        for (let ix = xs[i]; ix <= xs[i + 1]; ix++) {
          for (let iz = zs[j]; iz <= zs[j + 1]; iz++) {
            const [u, v] = [(ix - xs[i]) / (xs[i + 1] - xs[i]), (iz - zs[j]) / (zs[j + 1] - zs[j])];
            most = Math.max(most, Math.abs((a + (b - a) * u) * (1 - v) + (c + (d - c) * u) * v - at(ix, iz)));
          }
        }
      }
    }
  }
  return most;
}

/** The footings of several buildings in their ground's frame, each on the `grid` it stands on, as one draw call, in `detail` (see FOOT_DETAILS). */
export function footings(buildings: readonly { prints: readonly Footprint[]; lamps: readonly GroundLamp[]; grid: GroundGrid; bank?: Bank }[], detail = 0): THREE.Mesh {
  const sheets = buildings.map(({ prints, lamps, grid, bank }) => footing(prints, lamps, grid, new THREE.Matrix4(), undefined, bank, detail));
  const [first] = sheets;
  first.geometry = mergeGeometries(sheets.map((sheet) => sheet.geometry));
  return first;
}
