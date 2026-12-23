import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, exp, hypot, sin } from '../detmath';
import { hazeUniforms } from '../view/haze';
import { type GroundGrid, gridHeight } from './groundlod';
import { SOIL_UNIFORMS, type SoilKind, soilRead, soilTexture } from './soil';

/**
 * Where a building meets the ground: the dust round its foot darker, the sky and the bright
 * ground hidden from it by the walls, and the pools its lamps and lit windows throw on it, the
 * ground's small relief (see world/soil) standing out in their light, away from the lamp. One
 * sheet laid on the ground as it is drawn, seen from above only, light and shade baked into its
 * corners; one draw call, on every rung of the picture's quality.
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
}

/** The sheet's cells (units, 3 m), and how far it reaches round the building (units, 60 m). */
const CELL = 60;
const REACH = 1200;
/** How far the shade spreads from a wall (units: a hard foot of 2 m, a soft one of 15 m) and how dark each is. */
const FOOT = [{ spread: 40, dark: 0.55 }, { spread: 300, dark: 0.4 }] as const;
/** How far over the ground the sheet lies (units, 30 cm). */
const LIFT = 6;

/** The way from (x, z) to a footprint, 0 inside it. */
function away(print: Footprint, x: number, z: number): number {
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

/** The footing of a building of `prints` and `lamps`, in its frame, on `grid`; `pose` takes the building's frame into the ground's, whose small relief is of `soil`. */
export function footing(prints: readonly Footprint[], lamps: readonly GroundLamp[], grid: GroundGrid, pose: THREE.Matrix4, soil: SoilKind = 'dust'): THREE.Mesh {
  const [first] = prints;
  const sheet = prints.length === 1 && first.length === 3 ? roundSheet(first) : squareSheet(prints);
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
      p.set(x, 0, z).applyMatrix4(pose);
      p.y = gridHeight(grid, p.x, p.z) + LIFT;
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
  const index: number[] = [];
  for (let iz = 0; iz < nz; iz++) {
    for (let ix = 0; ix < nx; ix++) {
      const a = iz * (nx + 1) + ix;
      index.push(a, a + nx + 1, a + 1, a + 1, a + nx + 1, a + nx + 2);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 4));
  geometry.setAttribute('ground', new THREE.BufferAttribute(ground, 4));
  geometry.setIndex(index);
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
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.shadowless = true;
  return mesh;
}

/** The footing of `stand` in the frame of the ground it stands on, whose drawn grid is `grid`. */
export function footingOn(stand: Stand, grid: GroundGrid, soil?: SoilKind): THREE.Mesh {
  const at = new THREE.Vector3(stand.x, gridHeight(grid, stand.x, stand.z) + stand.rise, stand.z);
  const mesh = footing(stand.prints, stand.lamps, grid, new THREE.Matrix4().makeRotationFromQuaternion(stand.turn).setPosition(at), soil);
  mesh.position.copy(at);
  mesh.quaternion.copy(stand.turn);
  return mesh;
}

/** The footings of several buildings in their ground's frame, each on the `grid` it stands on, as one draw call. */
export function footings(buildings: readonly { prints: readonly Footprint[]; lamps: readonly GroundLamp[]; grid: GroundGrid }[]): THREE.Mesh {
  const sheets = buildings.map(({ prints, lamps, grid }) => footing(prints, lamps, grid, new THREE.Matrix4()));
  const [first] = sheets;
  first.geometry = mergeGeometries(sheets.map((sheet) => sheet.geometry));
  return first;
}
