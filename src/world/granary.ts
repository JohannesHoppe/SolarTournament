import * as THREE from 'three';
import { atan2, cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { granaryFace, lanternFace, skyBody } from './face';
import { behindAll } from './horizon';
import { inSky } from './insky';
import { iceTug } from './barge';
import { sensorCone } from './solarwall';
import { boxUv, industrialSurface, surfaced } from '../view/surfaces';

/**
 * Lantern and Granary (the campaign's chapter 17, see docs/campaign/), the game's own planets X
 * and XI out on the Long Ladder, both flown in open space.
 *
 * Lantern, some 200 AU out: a world the size of Mars, its thick hydrogen air holding in its
 * core's heat over an ocean of warm, dark water; from space a black disk against the stars, its
 * night lit by lightning deep in its air and by the flares of the settlers' heat wells. Kiln, its
 * station, is a ring of settlers' beacons over it (COURIER_BUOYS).
 *
 * Granary, some 350 AU out: a small, cold ice world in a ring that is not natural, the Feeders'
 * store of comets parked round it (the field's ice); the Feeders' tugs watch it, each sweeping a
 * sensor cone (SENSOR_ANGLE wide, SENSOR_REACH long) across the ring; the comet bound for the
 * Ninth lies at the ring's far side (COMET_AT). The tugs are scenery: the cones are what matters.
 */

/** Lantern ahead of whoever arrives, a little below the field: some 30° across, black, drawn behind everything. */
const LANTERN_DISTANCE = 250000;
export const LANTERN_AT = inSky(-2.4, -0.2, LANTERN_DISTANCE);
const LANTERN_SIZE = LANTERN_DISTANCE * sin(0.26);
/** Its night's lights: FLARES heat wells and LIGHTNING bolts' places on the face towards the field. */
const FLARES = 140;
const LIGHTNING = 60;
/** The settlers live where the wells are, in this many places, the first of them the largest. */
const TOWNS = 11;

/** The settlers' beacons at Kiln, in the order they blink (units); the campaign's courier calls at the first of them (see campaign/missions, KILN_CALLS). */
export const COURIER_BUOYS: readonly THREE.Vector3[] = [
  [40000, 3000, 20000],
  [10000, -4000, 45000],
  [-30000, 2000, 30000],
  [-45000, -2000, -10000],
  [-10000, 4000, -45000],
  [30000, -3000, -35000],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));
/** Where the HUD marks Kiln: the beacons' middle. */
export const KILN_MARK = new THREE.Vector3(0, 0, 0);

/** Granary ahead of whoever arrives, a little below its ring of comets: some 20° across, its ice grey and old. */
const GRANARY_DISTANCE = 230000;
export const GRANARY_AT = inSky(-2.9, -0.2, GRANARY_DISTANCE);
const GRANARY_SIZE = GRANARY_DISTANCE * sin(0.175);

/** The Feeders' tugs watching the store: where each lies, its sensor cone sweeping round it once every SWEEP seconds, tilted DIP below the level, its phase its own. */
export const TUGS: readonly THREE.Vector3[] = [
  [15000, 2000, 25000],
  [-20000, -1000, 5000],
  [5000, 1500, -30000],
].map(([x, y, z]) => new THREE.Vector3(x, y, z));
export const SENSOR_ANGLE = 0.22;
export const SENSOR_REACH = 50000;
const SWEEP = 22;
const DIP = -0.08;
/** The comet bound for the Ninth: the field's piece nearest this point is it. */
export const COMET_AT = new THREE.Vector3(-50000, 0, -40000);
/** Where the hull slips in from: the store's near side. */
export const GRANARY_FROM = new THREE.Vector3(55000, 0, 35000);
/** Where every attempt to slip through the store begins: 500 m over its near side, above every cone (they look down by DIP), so the hull is never seen before its Host can act, and the way over them lies open before it. */
export const STEALTH_FROM = new THREE.Vector3(55000, 10000, 35000);

/** Where tug `i`'s sensor looks at field time `time`: a unit vector into `out`. */
export function sensorAim(i: number, time: number, out: THREE.Vector3): THREE.Vector3 {
  const phase = (2 * Math.PI * time) / SWEEP + i * 2.1;
  return out.set(cos(phase), DIP, sin(phase)).normalize();
}

const toward = new THREE.Vector3();
const aim = new THREE.Vector3();

/** Whether a point is held in tug `i`'s sensor cone at field time `time`. */
export function inCone(i: number, point: THREE.Vector3, time: number): boolean {
  toward.subVectors(point, TUGS[i]);
  const along = toward.dot(sensorAim(i, time, aim));
  if (along <= 0 || along > SENSOR_REACH) return false;
  const off = toward.addScaledVector(aim, -along).length();
  return atan2(off, along) < SENSOR_ANGLE;
}

/** Whether a point is held in any tug's sensor cone at field time `time`. */
export const inSensor = (point: THREE.Vector3, time: number) => TUGS.some((_, i) => inCone(i, point, time));

/** Where motion is to be reduced, Lantern's flares glow steady and its lightning stays dark. */
const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

const nightVertex = /* glsl */ `
  attribute float seed;
  uniform float time;
  uniform float motion;
  varying float vLight;
  varying float vBolt;
  void main() {
    // a flare (seed < 0.5) glows steadily, flickering a little; a bolt (seed >= 0.5) flashes now and then;
    // with motion 0 (reduced motion) the flares glow steady and no bolt flashes
    float flicker = 1.0 - motion * 0.25 * (1.0 - fract(sin((seed + floor(time * 6.0)) * 91.7) * 4371.3));
    float bolt = motion * step(0.985, fract(sin((seed * 13.1 + floor(time * 9.0)) * 57.3) * 2113.9));
    vLight = seed < 0.5 ? flicker : bolt;
    vBolt = step(0.5, seed);
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = seed < 0.5 ? 2.0 : 6.0;
  }
`;
const nightFragment = /* glsl */ `
  uniform vec3 flare;
  uniform vec3 bolt;
  varying float vLight;
  varying float vBolt;
  void main() {
    if (vLight <= 0.0) discard;
    gl_FragColor = vec4(mix(flare, bolt, vBolt) * vLight, 1.0);
  }
`;

/** A light seen from afar (a beacon, a hull's running light): where, its color, its size on screen (px), how often it blinks (seconds, 0 for steady) and when (a share of its period). */
interface Light {
  at: THREE.Vector3;
  color: THREE.Color;
  size: number;
  period: number;
  phase: number;
}

const lightVertex = /* glsl */ `
  attribute vec3 tint;
  attribute vec3 blink;
  uniform float time;
  uniform float motion;
  uniform float pixelRatio;
  varying vec3 vTint;
  void main() {
    // blink.x the period (0 steady), blink.y the phase: lit a third of each period, glimmering between;
    // with motion 0 (reduced motion) every light burns steady
    float lit = blink.x > 0.0 ? mix(1.0, max(step(fract(time / blink.x + blink.y), 0.35), 0.3), motion) : 1.0;
    vTint = tint * lit;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_PointSize = blink.z * pixelRatio;
  }
`;
const lightFragment = /* glsl */ `
  varying vec3 vTint;
  void main() {
    float glow = 1.0 - smoothstep(0.0, 1.0, length(gl_PointCoord - 0.5) * 2.0);
    gl_FragColor = vec4(vTint * glow * glow, 1.0);
  }
`;

/** Lights seen from afar as points of a fixed size on screen, blinking on the field time (see Light), in one draw call; the material's time is set each frame. */
function lights(list: readonly Light[]): { points: THREE.Points; material: THREE.ShaderMaterial } {
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(list.flatMap((l) => l.at.toArray()), 3));
  geometry.setAttribute('tint', new THREE.Float32BufferAttribute(list.flatMap((l) => l.color.toArray()), 3));
  geometry.setAttribute('blink', new THREE.Float32BufferAttribute(list.flatMap((l) => [l.period, l.phase, l.size]), 3));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, motion: { value: still ? 0 : 1 }, pixelRatio: { value: typeof devicePixelRatio === 'number' ? devicePixelRatio : 1 } },
    vertexShader: lightVertex,
    fragmentShader: lightFragment,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  return { points, material };
}

/** A settlers' beacon at Kiln: a drum of old steel (units, 3 m across, 5 m long) under its lamp, amber, blinking once every BEACON_BLINK seconds, each in its turn. */
const BEACON_BLINK = 2;
const BEACON_COLOR = new THREE.Color(1, 0.62, 0.2).multiplyScalar(3);
const BEACON_SEED = 17002;

/** Kiln's beacons (COURIER_BUOYS): their drums and their lamps, blinking one after another in their order. */
function kiln(): { group: THREE.Group; material: THREE.ShaderMaterial } {
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(BEACON_SEED), 1), color: 0x6c6a64 });
  const drum = boxUv(new THREE.CylinderGeometry(30, 30, 100, 10).toNonIndexed(), 200);
  const group = new THREE.Group();
  for (const at of COURIER_BUOYS) {
    const body = new THREE.Mesh(drum, steel);
    body.position.copy(at);
    group.add(body);
  }
  const lamps = lights(COURIER_BUOYS.map((at, i) => ({ at: at.clone().setY(at.y + 70), color: BEACON_COLOR, size: 14, period: BEACON_BLINK, phase: 1 - i / COURIER_BUOYS.length })));
  group.add(lamps.points);
  return { group, material: lamps.material };
}

/** Lantern's night: the black disk, the heat wells' flares and the lightning on its face towards the field; and Kiln's beacons, whose lamps' material (`lights`) blinks on the field time too. */
export function lantern(): { group: THREE.Group; material: THREE.ShaderMaterial; lights: THREE.ShaderMaterial } {
  const r = new Randomizer(17001);
  const toField = LANTERN_AT.clone().negate().normalize();
  const positions: number[] = [];
  const seeds: number[] = [];
  const at = new THREE.Vector3();
  const towns = Array.from({ length: TOWNS }, () => new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize());
  for (let i = 0; i < FLARES + LIGHTNING; i++) {
    // a point on the face towards the field, a little off the surface
    at.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1));
    // the wells in the settlements round them, the lightning anywhere
    if (i < FLARES) at.multiplyScalar(0.16).add(towns[Math.floor(r.range(0, 1) * r.range(0, 1) * TOWNS)]);
    at.normalize();
    // on the far face: its mirror point on the near one
    const facing = at.dot(toField);
    if (facing < 0) at.addScaledVector(toField, -2 * facing);
    at.multiplyScalar(LANTERN_SIZE * 1.002).add(LANTERN_AT);
    positions.push(at.x, at.y, at.z);
    seeds.push(i < FLARES ? r.range(0, 0.49) : r.range(0.5, 1));
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 1));
  const material = new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, motion: { value: still ? 0 : 1 }, flare: { value: new THREE.Color(1, 0.55, 0.2).multiplyScalar(1.6) }, bolt: { value: new THREE.Color(0.75, 0.8, 1).multiplyScalar(2) } },
    vertexShader: nightVertex,
    fragmentShader: nightFragment,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const night = new THREE.Points(geometry, behindAll(material));
  night.frustumCulled = false;
  night.renderOrder = -1;
  const beacons = kiln();
  return { group: new THREE.Group().add(skyBody(LANTERN_AT, LANTERN_SIZE, lanternFace()), night, beacons.group), material, lights: beacons.material };
}

/** A tug's running lights in its own frame (units; its spine along x, 60 m each way): red to port, green to starboard, a white strobe on top blinking every TUG_STROBE seconds, a white lamp at bow and stern (its bow at -x). */
const TUG_STROBE = 1.4;
const TUG_LIGHTS: readonly [THREE.Vector3, THREE.Color, number, number][] = [
  [new THREE.Vector3(0, 300, 400), new THREE.Color(1, 0.1, 0.08).multiplyScalar(2), 6, 0],
  [new THREE.Vector3(0, 300, -400), new THREE.Color(0.1, 1, 0.3).multiplyScalar(2), 6, 0],
  [new THREE.Vector3(0, 520, 0), new THREE.Color(1, 1, 1).multiplyScalar(2.5), 10, TUG_STROBE],
  [new THREE.Vector3(1500, 200, 0), new THREE.Color(1, 0.95, 0.85).multiplyScalar(1.6), 5, 0],
  [new THREE.Vector3(-1700, 200, 0), new THREE.Color(1, 0.95, 0.85).multiplyScalar(1.6), 5, 0],
];

/** Granary's store: the ice world, the Feeders' tugs with their running lights (`lights`, blinking on the field time) and their sensor cones (turned each frame, see update). */
export class GranaryScene {
  readonly group = new THREE.Group();
  readonly lights: THREE.ShaderMaterial;
  private readonly cones: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>[] = [];
  private readonly aim = new THREE.Vector3();
  private static readonly UP = new THREE.Vector3(0, 1, 0);

  constructor() {
    this.group.add(skyBody(GRANARY_AT, GRANARY_SIZE, granaryFace()));
    for (const at of TUGS) {
      const tug = iceTug().root.clone();
      tug.position.copy(at);
      this.group.add(tug);
      const cone = sensorCone(SENSOR_ANGLE, SENSOR_REACH);
      cone.position.copy(at);
      this.cones.push(cone);
      this.group.add(cone);
    }
    const running = lights(TUGS.flatMap((at, i) => TUG_LIGHTS.map(([offset, color, size, period]) => ({ at: offset.clone().add(at), color, size, period, phase: i / TUGS.length }))));
    this.lights = running.material;
    this.group.add(running.points);
  }

  /** The cones where their sensors look at field time `time`, orange where one holds `pilot` (the own ship, null for none). */
  update(time: number, pilot: THREE.Vector3 | null) {
    this.cones.forEach((cone, i) => {
      cone.quaternion.setFromUnitVectors(GranaryScene.UP, sensorAim(i, time, this.aim));
      cone.material.uniforms.held.value = pilot && inCone(i, pilot, time) ? 1 : 0;
    });
  }
}
