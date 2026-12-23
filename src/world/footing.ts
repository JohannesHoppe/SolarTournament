import * as THREE from 'three';
import { exp } from '../detmath';
import { hazeUniforms } from '../view/haze';
import { type GroundGrid, gridHeight } from './groundlod';

/**
 * Where a building meets the ground: the dust round its foot darker, the sky and the bright
 * ground hidden from it by the walls, and the pools its lamps and lit windows throw on it. One
 * sheet laid on the ground as it is drawn, seen from above only, light and shade baked into its
 * corners; one draw call, on every rung of the picture's quality.
 */

/** A building's footprint in its own frame (units): a box from x0, z0 to x1, z1. */
export type Footprint = readonly [number, number, number, number];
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
function away([x0, z0, x1, z1]: Footprint, x: number, z: number): number {
  const dx = Math.max(x0 - x, 0, x - x1);
  const dz = Math.max(z0 - z, 0, z - z1);
  return Math.sqrt(dx * dx + dz * dz);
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

/** The footing of a building of `prints` and `lamps`, in its frame, on `grid`; `pose` takes the building's frame into the ground's. */
export function footing(prints: readonly Footprint[], lamps: readonly GroundLamp[], grid: GroundGrid, pose: THREE.Matrix4): THREE.Mesh {
  const box = new THREE.Box2();
  for (const [x0, z0, x1, z1] of prints) box.expandByPoint(new THREE.Vector2(x0, z0)).expandByPoint(new THREE.Vector2(x1, z1));
  box.expandByScalar(REACH);
  const size = box.getSize(new THREE.Vector2());
  const [nx, nz] = [Math.ceil(size.x / CELL), Math.ceil(size.y / CELL)];
  const positions = new Float32Array((nx + 1) * (nz + 1) * 3);
  const colors = new Float32Array((nx + 1) * (nz + 1) * 4);
  const back = pose.clone().invert();
  const p = new THREE.Vector3();
  const lit = new THREE.Color();
  for (let iz = 0; iz <= nz; iz++) {
    for (let ix = 0; ix <= nx; ix++) {
      const k = iz * (nx + 1) + ix;
      const [x, z] = [box.min.x + (ix / nx) * size.x, box.min.y + (iz / nz) * size.y];
      p.set(x, 0, z).applyMatrix4(pose);
      p.y = gridHeight(grid, p.x, p.z) + LIFT;
      p.applyMatrix4(back);
      p.toArray(positions, k * 3);
      // nothing left of either at the sheet's rim
      const rim = Math.min(1, (4 * Math.min(ix, nx - ix)) / nx, (4 * Math.min(iz, nz - iz)) / nz);
      lit.setRGB(0, 0, 0);
      for (const lamp of lamps) {
        const [dx, dy, dz] = [p.x - lamp.at.x, lamp.at.y - p.y, p.z - lamp.at.z];
        const d2 = dx * dx + dy * dy + dz * dz + 400;
        const share = (400 * Math.max(0, dy)) / (d2 * Math.sqrt(d2));
        lit.r += lamp.light.r * share;
        lit.g += lamp.light.g * share;
        lit.b += lamp.light.b * share;
      }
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
  material.onBeforeCompile = (shader) => hazeUniforms(shader, material);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.userData.shadowless = true;
  return mesh;
}

/** The footing of `stand` in the frame of the ground it stands on, whose drawn grid is `grid`. */
export function footingOn(stand: Stand, grid: GroundGrid): THREE.Mesh {
  const at = new THREE.Vector3(stand.x, gridHeight(grid, stand.x, stand.z) + stand.rise, stand.z);
  const mesh = footing(stand.prints, stand.lamps, grid, new THREE.Matrix4().makeRotationFromQuaternion(stand.turn).setPosition(at));
  mesh.position.copy(at);
  mesh.quaternion.copy(stand.turn);
  return mesh;
}
