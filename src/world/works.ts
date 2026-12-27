import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, hypot, sin } from '../detmath';
import { rotateZ } from '../detthree';
import { boxUv, industrialSurface, STATION_TILE, surfaced } from '../view/surfaces';
import { litWindows, type Pane } from '../view/windows';
import { lattice, macroUv, patchedPlating } from './boneyard';
import { DOMES, GATE_FRONT, GATE_HALF, onFace, planHeight, REACTOR, VILLAGES, WORKS_PLAN } from './ceres';
import type { Stand } from './footing';

/**
 * The Works of Occator: a town of thousands is no row of outposts each with its own plant, so its
 * power, water, air and sewage come from one place and go back to it. On its yard beside the
 * landing field the reactor under its containment, its heat thrown off by a row of tall radiator
 * fins, dull red at their foot; the ice house where Ceres's own ice is melted, and the
 * electrolysis hall that splits part of it for its oxygen; spheres of water and frosted
 * bottles of oxygen; the sewage in round basins under lids, for in vacuum nothing stands open;
 * a mast of transformers. From it the MAINS run to every village, four side by side on
 * trestles: power in its orange sleeve, water in its lagging, oxygen in white, sewage, the
 * thickest, in rusty brown coming back; along the terrace and straight up each cliff, a valve house at each village.
 * A small station, by contrast, is its own plant (see world/outposts). Looks only but for the
 * reactor, a piece of the field.
 */

/** Into the ground's frame from the place's axes (u, y, w). */
type InGround = (u: number, y: number, w: number) => THREE.Vector3;

/** The mains: each one's half width (units), its color, how far it lies from their middle line. */
const MAINS = [
  { radius: 14, color: 0xa85a14, off: -92 },
  { radius: 26, color: 0x7e8a90, off: -34 },
  { radius: 20, color: 0xb9bcbc, off: 26 },
  { radius: 34, color: 0x5a3a26, off: 96 },
] as const;
/** How high they run over the ground (units, 4 m), a trestle every this often (units, 30 m). */
const MAINS_HIGH = 80;
const TRESTLE = 600;

/** The mains keep this far from a house (units, 10 m). */
export const HOUSE_CLEAR = 200;

/** The least way between a main along `way` and any dome (units). */
export function clearance(way: readonly THREE.Vector3[]): number {
  let least = Infinity;
  for (let i = 1; i < way.length; i++)
    for (let s = 0; s <= 20; s++) {
      const [u, w] = [way[i - 1].x + ((way[i].x - way[i - 1].x) * s) / 20, way[i - 1].z + ((way[i].z - way[i - 1].z) * s) / 20];
      for (const { at, radius } of DOMES) least = Math.min(least, hypot(at.x - u, at.z - w) - radius);
    }
  return least;
}

/** The mains' ways along the place's axes: from the Works along the terrace to the first cliff's villages, and from each cliff's nearest village up to those over it. */
export function mainsWays(): THREE.Vector3[][] {
  const hub = (village: number) => {
    const { k, w } = VILLAGES[village];
    // behind its domes, at the scree's foot
    return new THREE.Vector3(onFace(k, w, 0).x - 3300, 0, w);
  };
  const works = new THREE.Vector3(WORKS_PLAN.x + 2600, 0, WORKS_PLAN.z - 600);
  const ways: THREE.Vector3[][] = [];
  const level = (a: THREE.Vector3, b: THREE.Vector3, k: number) => {
    // along the foot of cliff k, round its spurs; past the market into the gatehouse's one flank and out of the other
    const steps = Math.max(1, Math.round(Math.abs(b.z - a.z) / 1500));
    const way: THREE.Vector3[] = [];
    let inside = false;
    for (let i = 0; i <= steps; i++) {
      const w = a.z + ((b.z - a.z) * i) / steps;
      if (k === 1 && Math.abs(w) < 5000) {
        const from = Math.sign(b.z - a.z);
        if (!inside) way.push(...[-from, from].map((side) => new THREE.Vector3(GATE_FRONT + 120, 0, side * GATE_HALF.x)));
        inside = true;
      } else way.push(new THREE.Vector3(i === 0 ? a.x : i === steps ? b.x : onFace(k, w, 0).x - 3300, 0, w));
    }
    return way;
  };
  const reached: number[][] = [];
  for (let k = 1; k <= Math.max(...VILLAGES.map((village) => village.k)); k++) {
    const here = VILLAGES.flatMap((village, i) => (village.k === k ? [i] : [])).sort((a, b) => VILLAGES[a].w - VILLAGES[b].w);
    reached.push(here);
    const nodes = k === 1 ? [works, ...here.map(hub)].sort((a, b) => a.z - b.z) : here.map(hub);
    for (let i = 1; i < nodes.length; i++) ways.push(level(nodes[i - 1], nodes[i], k));
    if (k === 1) continue;
    // up the cliff below beside the village there nearest to one of these, where the way passes no house
    const pairs = reached[k - 2].flatMap((from) => here.map((to) => [from, to] as const));
    const [from, to] = pairs.reduce((best, pair) => (Math.abs(VILLAGES[pair[0]].w - VILLAGES[pair[1]].w) < Math.abs(VILLAGES[best[0]].w - VILLAGES[best[1]].w) ? pair : best));
    const [a, b] = [hub(from), hub(to)];
    const up = (w: number) => {
      const face = [0.02, 0.2, 0.42, 0.5, 0.75, 0.92, 1].map((share) => new THREE.Vector3(onFace(k - 1, w, share).x, 0, w));
      const foot = (cliff: number) => new THREE.Vector3(onFace(cliff, w, 0).x - 3300, 0, w);
      return [...level(a, foot(k - 1), k - 1), ...face, ...level(foot(k), b, k)];
    };
    const tries = [0, 6000, -6000, 9000, -9000, 12000, -12000, 15000, -15000].map((off) => up(b.z + off));
    ways.push(tries.find((way) => clearance(way) > HOUSE_CLEAR) ?? tries[1]);
  }
  return ways;
}

/** `geometry` in one color. */
function tinted(geometry: THREE.BufferGeometry, color: number): THREE.BufferGeometry {
  const flat = boxUv(geometry.index ? geometry.toNonIndexed() : geometry, STATION_TILE);
  const [tint, count] = [new THREE.Color(color), flat.getAttribute('position').count];
  const colors = new Float32Array(count * 3);
  for (let i = 0; i < count; i++) tint.toArray(colors, i * 3);
  return flat.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

const pipework = () => new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(3470), 1), color: 0xffffff, vertexColors: true });
const Y = new THREE.Vector3(0, 1, 0);

/** The mains to every village, one draw call a way, so those out of view are not drawn. */
export function mains(inGround: InGround): THREE.Group {
  const group = new THREE.Group();
  const material = pipework();
  for (const way of mainsWays()) {
    const parts: THREE.BufferGeometry[] = [];
    // a point every trestle, on the ground there
    const points: THREE.Vector3[] = [];
    way.forEach((b, i) => {
      if (!i) return;
      const a = way[i - 1];
      const steps = Math.max(1, Math.round(hypot(b.x - a.x, b.z - a.z) / TRESTLE));
      for (let s = i > 1 ? 1 : 0; s <= steps; s++) {
        const [u, w] = [a.x + ((b.x - a.x) * s) / steps, a.z + ((b.z - a.z) * s) / steps];
        points.push(inGround(u, planHeight(u, w), w));
      }
    });
    const side = points.map((_, i) => {
      const along = points[Math.min(points.length - 1, i + 1)].clone().sub(points[Math.max(0, i - 1)]).setY(0).normalize();
      return new THREE.Vector3(along.z, 0, -along.x);
    });
    points.forEach((p, i) => {
      if (i) {
        for (const { radius, color, off } of MAINS) {
          const [a, b] = [points[i - 1].clone().addScaledVector(side[i - 1], off), p.clone().addScaledVector(side[i], off)].map((q) => q.setY(q.y + MAINS_HIGH));
          const run = b.clone().sub(a);
          const pipe = new THREE.CylinderGeometry(radius, radius, run.length() + radius, 8, 1, true).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, run.normalize()));
          parts.push(tinted(pipe.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2), color));
          // the flange where two lengths meet
          parts.push(tinted(new THREE.CylinderGeometry(radius * 1.35, radius * 1.35, 14, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, run)).translate(b.x, b.y, b.z), 0x4a4d50));
        }
      }
      const turn = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(1, 0, 0), side[i]);
      for (const leg of [new THREE.BoxGeometry(300, 12, 16).translate(0, MAINS_HIGH - 40, 0), ...[-130, 130].map((x) => new THREE.BoxGeometry(14, MAINS_HIGH + 30, 14).translate(x, MAINS_HIGH / 2 - 50, 0))]) parts.push(tinted(leg.applyQuaternion(turn).translate(p.x, p.y, p.z), 0x54565a));
    });
    const mesh = new THREE.Mesh(mergeGeometries(parts), material);
    mesh.castShadow = mesh.receiveShadow = true;
    group.add(mesh);
  }
  return group;
}

/** What stands on the Works' yard, about its middle: along u, along w (units). */
const BASINS = [[-1500, -1500], [-1500, -600], [-1500, 300]] as const;
const SPHERES = [[-300, 900], [350, 1100], [-300, 1550]] as const;
const HALL = { u: 1700, w: 900, half: new THREE.Vector3(750, 230, 380) } as const;
const FINS = 7;

/** The Works on the ground (see world/footing): its buildings' shade, dust and yard lamps. */
export function worksStand(): Stand {
  const light = new THREE.Color(110, 78, 34);
  // the world's x is -w, its z is u
  const print = (u: number, w: number, radius: number) => [-w, u, radius] as const;
  return {
    prints: [print(REACTOR.u, REACTOR.w, REACTOR.radius), ...BASINS.map(([u, w]) => print(u, w, 330)), ...SPHERES.map(([u, w]) => print(u, w, 60)), [-HALL.w - HALL.half.x, HALL.u - HALL.half.z, -HALL.w + HALL.half.x, HALL.u + HALL.half.z]],
    lamps: LAMP_SPOTS.map(([u, w]) => ({ at: new THREE.Vector3(-w, LAMP_POST, u), light })),
    x: -WORKS_PLAN.z,
    z: WORKS_PLAN.x,
    rise: 0,
    turn: new THREE.Quaternion(),
    bank: { high: 50 },
  };
}
const LAMP_SPOTS = [[-900, -1000], [-900, 200], [100, 400], [900, 300], [-200, -1900]] as const;
const LAMP_POST = 260;

/** The Works' yard: everything but the mains. */
export function worksYard(inGround: InGround): THREE.Group {
  const group = new THREE.Group();
  const at = (u: number, w: number) => inGround(WORKS_PLAN.x + u, planHeight(WORKS_PLAN.x + u, WORKS_PLAN.z + w), WORKS_PLAN.z + w);
  const plated: THREE.BufferGeometry[] = [];
  const pipes: THREE.BufferGeometry[] = [];
  const hot: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const panes: Pane[] = [];
  const onto = <T extends THREE.BufferGeometry>(geometry: T, p: THREE.Vector3): T => geometry.translate(p.x, p.y, p.z);
  const plate = (geometry: THREE.BufferGeometry, p: THREE.Vector3) => plated.push(onto(boxUv(geometry.toNonIndexed(), STATION_TILE), p));
  // the reactor: a drum under a flat dome, ribbed, a gallery and a hatch round its foot
  const core = at(REACTOR.u, REACTOR.w);
  const { radius, height } = REACTOR;
  plate(new THREE.CylinderGeometry(radius, radius * 1.04, height * 0.72 + 100, 36, 1, true).translate(0, height * 0.36 - 50, 0), core);
  plate(new THREE.SphereGeometry(radius, 36, 10, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, (height * 0.28) / radius, 1).translate(0, height * 0.72, 0), core);
  for (let k = 0; k < 18; k++) {
    const a = (k / 18) * Math.PI * 2;
    pipes.push(tinted(onto(new THREE.BoxGeometry(24, height * 0.72, 24).translate(cos(a) * radius * 1.03, height * 0.36, sin(a) * radius * 1.03), core), 0x5c5f63));
  }
  // its radiators: tall fins edge on to the low sun, the coolant hot in their lowest pipes
  for (let k = 0; k < FINS; k++) {
    const p = at(REACTOR.u + 1150 + (k % 2) * 40, REACTOR.w - 900 + k * 260);
    pipes.push(tinted(onto(new THREE.BoxGeometry(14, 1500, 1000).translate(0, 850, 0), p), 0x3a3c40));
    for (const z of [-480, -160, 160, 480]) pipes.push(tinted(onto(new THREE.BoxGeometry(30, 1600, 20).translate(0, 800, z), p), 0x6a6d70));
    for (const [y, share] of [[130, 1], [210, 0.6], [290, 0.3]] as const) hot.push(onto(tinted(new THREE.BoxGeometry(18, 34, 940).translate(0, y, 0), 0xffffff), p).setAttribute('color', shaded(share)));
  }
  // the ice house and the electrolysis hall in one long vault
  const hall = at(HALL.u, HALL.w);
  plate(rotateZ(new THREE.CylinderGeometry(HALL.half.z, HALL.half.z, HALL.half.x * 2, 24, 1, false, 0, Math.PI), Math.PI / 2).scale(1, 1, 1).translate(0, -10, 0), hall);
  for (let x = -HALL.half.x; x <= HALL.half.x; x += 250) pipes.push(tinted(onto(new THREE.TorusGeometry(HALL.half.z + 6, 14, 4, 20, Math.PI).applyMatrix4(ACROSS).translate(x, -10, 0), hall), 0x5c5f63));
  for (let x = -600; x <= 600; x += 170) panes.push({ at: new THREE.Vector3(x, 150, -HALL.half.z + 25).add(hall), half: [48, 34], facing: new THREE.Vector3(0, 0.35, -0.94).normalize(), lit: x % 3 !== 0, cold: true });
  // oxygen in its bottles before the hall, frosted white
  for (let k = 0; k < 5; k++) {
    const p = at(HALL.u - 640, HALL.w - 500 + k * 240);
    pipes.push(tinted(onto(new THREE.CapsuleGeometry(85, 420, 6, 14).translate(0, 330, 0), p), 0xc8cccd), tinted(onto(new THREE.CylinderGeometry(95, 95, 60, 14).translate(0, 30, 0), p), 0x55585b));
  }
  // the water in spheres on legs
  for (const [u, w] of SPHERES) {
    const p = at(u, w);
    pipes.push(tinted(onto(new THREE.SphereGeometry(260, 24, 14).translate(0, 420, 0), p), 0x7e8a90), tinted(onto(new THREE.CylinderGeometry(24, 24, 460, 8).translate(0, 230, 0), p), 0x7e8a90));
    for (let k = 0; k < 6; k++) {
      const a = (k / 6) * Math.PI * 2;
      pipes.push(tinted(onto(new THREE.BoxGeometry(18, 440, 18).translate(cos(a) * 235, 210, sin(a) * 235), p), 0x5c5f63));
    }
  }
  // the sewage's basins under their lids, a scraper's bridge on each, their sides stained
  for (const [u, w] of BASINS) {
    const p = at(u, w);
    pipes.push(tinted(onto(new THREE.CylinderGeometry(330, 345, 150, 30).translate(0, 60, 0), p), 0x4d4438), tinted(onto(new THREE.ConeGeometry(335, 60, 30).translate(0, 165, 0), p), 0x5a5a56), tinted(onto(new THREE.BoxGeometry(670, 14, 40).translate(0, 190, 0), p), 0x6a5a34), tinted(onto(new THREE.CylinderGeometry(40, 40, 60, 12).translate(0, 200, 0), p), 0x54565a));
  }
  // pipes across the yard, from every plant to where the mains begin
  const start = at(2600, -600);
  for (const [u, w, color, thick] of [[REACTOR.u, REACTOR.w, 0xa85a14, 14], [-1500, -600, 0x5a3a26, 34], [-300, 900, 0x7e8a90, 26], [HALL.u - 640, HALL.w, 0xb9bcbc, 20]] as const) {
    const from = at(u, w);
    const corner = new THREE.Vector3(from.x, 0, start.z);
    for (const [a, b] of [[from, corner], [corner, start]]) {
      const [p, q] = [a, b].map((point) => new THREE.Vector3(point.x, from.y + 70 + thick, point.z));
      const run = q.clone().sub(p);
      if (run.length() < 1) continue;
      pipes.push(tinted(new THREE.CylinderGeometry(thick, thick, run.length() + thick * 2, 8).applyQuaternion(new THREE.Quaternion().setFromUnitVectors(Y, run.normalize())).translate((p.x + q.x) / 2, p.y, (p.z + q.z) / 2), color));
    }
  }
  // the transformers' mast, the yard's lamps
  const mast = at(0, -300);
  for (const part of lattice(new THREE.Vector3(60, 700, 60), 200)) pipes.push(tinted(onto(part.translate(0, 700, 0), mast), 0x6a6d70));
  for (const y of [900, 1150]) pipes.push(tinted(onto(new THREE.BoxGeometry(520, 16, 16).translate(0, y, 0), mast), 0x6a6d70));
  for (const [u, w] of LAMP_SPOTS) {
    const p = at(u, w);
    pipes.push(tinted(onto(new THREE.BoxGeometry(12, LAMP_POST, 12).translate(0, LAMP_POST / 2, 0), p), 0x54565a));
    lamps.push(onto(new THREE.BoxGeometry(50, 14, 30).translate(0, LAMP_POST, 0).toNonIndexed(), p));
  }
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material) => group.add(Object.assign(new THREE.Mesh(mergeGeometries(parts), material), { castShadow: true, receiveShadow: true }));
  group.add(Object.assign(new THREE.Mesh(macroUv(mergeGeometries(plated), 0.4), patchedPlating('occator-works', { seed: 3471, tint: 0x8d8a80, texts: ['THE WORKS', 'REACTOR 2', 'NO SMOKING', 'WATER', 'O2'], even: 0.5 })), { castShadow: true, receiveShadow: true }));
  add(pipes, pipework());
  add(hot, new THREE.MeshBasicMaterial({ color: new THREE.Color(0.5, 0.07, 0.015), vertexColors: true }));
  add(lamps, new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.45).multiplyScalar(2.6), toneMapped: false }));
  return group.add(litWindows(panes, 1.6));
}

/** A ring standing across x. */
const ACROSS = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
/** The colors of a box (its 36 corners), all at `share`. */
const shaded = (share: number) => new THREE.BufferAttribute(new Float32Array(36 * 3).fill(share), 3);
