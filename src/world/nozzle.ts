import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, hypot, sin } from '../detmath';
import { CentripetalCurve } from '../detthree';
import { Randomizer } from '../random';
import { BORE_BANDS, boreSurface } from '../view/surfaces';

/**
 * What one sees looking into a drive's bell, the same for every hull: the wall of cooling tubes
 * the propellant ran through, tinted by the heat of the throat and black with the soot of its
 * burns, the hoop its film of coolant came from, the chamber behind the throat and at its bottom
 * the injector's plate with its rings of orifices between baffles. A bell is never an empty bowl.
 * One shape and one material a bell; looks only.
 */

/** A point of a bell's wall: along the drive's axis and out from it (units). */
export type WallPoint = readonly [number, number];

/** How far inside the wall the lining lies (a share of the mouth's radius), and how far the hoop stands into the bell. */
const LINING = 0.02;
const HOOP = 0.025;
/** Where the hoop sits along the wall (a share of its length). */
const HOOP_AT = 0.42;
/** The chamber behind the throat: how deep and how wide by the throat's radius. */
const CHAMBER_DEEP = 0.9;
const CHAMBER_WIDE = 1.18;
/** The baffles on the injector: how many, how far they stand off it by the throat's radius. */
const BAFFLES = 6;
const BAFFLE_HIGH = 0.3;
/** Faces round a bell, unless it is told otherwise. */
const SEGMENTS = 48;
/** How often the surface runs round the bell. */
const AROUND = 2;

/** A strip of the lining: `from` and `to` along the axis and out from it, `v0` and `v1` on the surface (see BORE_BANDS). */
function strip(into: Bore, from: WallPoint, to: WallPoint, v0: number, v1: number) {
  const slope = hypot(to[0] - from[0], to[1] - from[1]) || 1;
  // inwards: towards the axis from a wall, out of the mouth from the injector
  const nx = (to[1] - from[1]) / slope;
  const nr = -(to[0] - from[0]) / slope;
  const start = into.at.length / 3;
  for (let i = 0; i <= into.round; i++) {
    const angle = (i / into.round) * Math.PI * 2;
    const [y, z] = [cos(angle), sin(angle)];
    for (const [[x, out], v] of [[from, v0], [to, v1]] as const) {
      into.at.push(x, out * y, out * z);
      into.normal.push(nx, nr * y, nr * z);
      into.uv.push((i / into.round) * AROUND, v);
    }
    if (i === into.round) continue;
    const a = start + i * 2;
    into.index.push(a, a + 1, a + 2, a + 1, a + 3, a + 2);
  }
}

interface Bore {
  /** Faces round the axis. */
  round: number;
  at: number[];
  normal: number[];
  uv: number[];
  index: number[];
}

/**
 * The inside of a bell along +x whose wall runs through `wall` from its throat to its mouth;
 * `burst` of its tubes sprung off the wall and bent into the bell, from `seed`, on a dead drive; `round` faces round it.
 */
export function bore(wall: readonly WallPoint[], burst = 0, seed = 1, round = SEGMENTS): THREE.BufferGeometry {
  const [start, rootRadius] = wall[0];
  const mouth = wall[wall.length - 1][1];
  const throat = rootRadius - mouth * LINING;
  const into: Bore = { round, at: [], normal: [], uv: [], index: [] };
  const bottom = start - throat * CHAMBER_DEEP;
  const wide = throat * CHAMBER_WIDE;
  const { injector, chamber } = BORE_BANDS;
  strip(into, [bottom, 0], [bottom, wide], 0, injector);
  strip(into, [bottom, wide], [start - throat * 0.35, wide], injector, chamber * 0.9);
  strip(into, [start - throat * 0.35, wide], [start, throat], chamber * 0.9, chamber);
  // the wall, by its own length, the coolant's hoop standing out of it
  const lined = wall.map(([x, radius]): WallPoint => [x, radius - mouth * LINING]);
  const lengths = lined.map(([x, out], i) => (i ? hypot(x - lined[i - 1][0], out - lined[i - 1][1]) : 0));
  const whole = lengths.reduce((sum, length) => sum + length, 0);
  const on = (share: number, off = 0): WallPoint => {
    let left = share * whole;
    let i = 1;
    while (i < lined.length - 1 && left > lengths[i]) left -= lengths[i++];
    const k = Math.min(1, left / lengths[i]);
    const [a, b] = [lined[i - 1], lined[i]];
    return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k - off];
  };
  const v = (share: number) => chamber + (1 - chamber) * share;
  const shares = new Set([0, HOOP_AT - 0.02, HOOP_AT + 0.02, 1]);
  let run = 0;
  for (const length of lengths.slice(1)) shares.add((run += length) / whole);
  const stops = [...shares].filter((share) => share <= 1 && (Math.abs(share - HOOP_AT) >= 0.0199 || share === HOOP_AT)).sort((a, b) => a - b);
  for (let i = 1; i < stops.length; i++) {
    const [a, b] = [stops[i - 1], stops[i]];
    if (a < HOOP_AT && b > HOOP_AT) {
      const lip = mouth * HOOP;
      strip(into, on(a), on(a, lip), v(a), v(a + 0.01));
      strip(into, on(a, lip), on(b, lip), v(a + 0.01), v(b - 0.01));
      strip(into, on(b, lip), on(b), v(b - 0.01), v(b));
    } else strip(into, on(a), on(b), v(a), v(b));
  }
  const parts = [shape(into)];
  // the baffles: plates standing off the injector between its orifices, and the ring round its middle
  for (let k = 0; k < BAFFLES; k++) parts.push(plate(wide * 0.62, throat * BAFFLE_HIGH, throat * 0.045, wide * 0.66, bottom, (k / BAFFLES) * Math.PI * 2));
  const ring: Bore = { round, at: [], normal: [], uv: [], index: [] };
  const top = bottom + throat * BAFFLE_HIGH;
  strip(ring, [bottom, wide * 0.35], [top, wide * 0.35], injector, chamber * 0.8);
  strip(ring, [top, wide * 0.39], [bottom, wide * 0.39], chamber * 0.8, injector);
  strip(ring, [top, wide * 0.35], [top, wide * 0.39], injector, injector + 0.01);
  parts.push(shape(ring));
  const r = new Randomizer(seed);
  for (let k = 0; k < burst; k++) parts.push(sprung(on, mouth, r));
  return mergeGeometries(parts);
}

/** A tube of the wall burst loose at its lower end and bent into the bell. */
function sprung(on: (share: number, off?: number) => WallPoint, mouth: number, r: Randomizer): THREE.BufferGeometry {
  const angle = r.range(0, Math.PI * 2);
  const [from, to] = [r.range(0.35, 0.55), r.range(0.75, 0.98)];
  const [swing, reach] = [r.range(-0.35, 0.35), r.range(0.12, 0.34)];
  const points = [0, 0.3, 0.65, 1].map((k) => {
    const [x, out] = on(from + (to - from) * k, mouth * (0.01 + reach * k * k));
    const at = angle + swing * k * k;
    return new THREE.Vector3(x, out * cos(at), out * sin(at));
  });
  const tube = new THREE.TubeGeometry(new CentripetalCurve(points), 10, mouth * 0.014, 5);
  const uv = tube.getAttribute('uv');
  // the tubes' own stretch of the surface, sooted as the wall there is
  for (let i = 0; i < uv.count; i++) uv.setXY(i, angle / (Math.PI * 2) + uv.getY(i) * 0.02, 0.45 + uv.getX(i) * 0.4);
  return tube;
}

/** A baffle: `long` out from `out` / 2 less its half, `high` off the injector at `x`, turned to `angle` about the axis. */
function plate(long: number, high: number, thick: number, middle: number, x: number, angle: number): THREE.BufferGeometry {
  const box = new THREE.BoxGeometry(high, long, thick).translate(x + high / 2, middle, 0);
  const uv = box.getAttribute('uv');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 0.12, BORE_BANDS.injector + uv.getY(i) * 0.03);
  const [c, s] = [cos(angle), sin(angle)];
  return box.applyMatrix4(new THREE.Matrix4().set(1, 0, 0, 0, 0, c, -s, 0, 0, s, c, 0, 0, 0, 0, 1));
}

function shape({ at, normal, uv, index }: Bore): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('normal', new THREE.Float32BufferAttribute(normal, 3));
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  geometry.setIndex(index);
  return geometry;
}

/** The material of every bell's inside: a cold, dead drive's, or an idling one's, its orifices and its throat hot. */
const linings: { cold?: THREE.MeshStandardMaterial; idle?: THREE.MeshStandardMaterial } = {};
export function lining(drive: 'cold' | 'idle'): THREE.MeshStandardMaterial {
  const made = linings[drive];
  if (made) return made;
  const { map, orm, normal, glow } = boreSurface();
  // sooted and scaled, the tubes throw light back as paint does, more than they mirror: bare metal would stand black in a bell the sun does not reach
  const look = { map, roughnessMap: orm, metalnessMap: orm, normalMap: normal, roughness: 1, metalness: 0.4 };
  // no throat of its own lights a dead drive: its dust, centuries old, is paler
  return (linings[drive] = new THREE.MeshStandardMaterial(drive === 'cold' ? { ...look, color: new THREE.Color(1.8, 1.75, 1.7) } : { ...look, emissive: new THREE.Color(1, 0.42, 0.14).multiplyScalar(2.2), emissiveMap: glow }));
}

/** The insides of a hull's bells as one mesh. */
export const bores = (parts: THREE.BufferGeometry[], drive: 'cold' | 'idle') => new THREE.Mesh(mergeGeometries(parts), lining(drive));
