import * as THREE from 'three';
import { Randomizer } from '../random';
import { SOIL_UNIFORMS, soilRead, soilTexture } from './soil';
import { BAY_MOUTH, DEPOT_LAYOUT, DEPOT_PARTS, GROUND, PSYCHE_FALL, RACK_DEPTH, RACK_GAP, RACK_HEIGHT, RACK_LENGTH, ROW_SPACING, TANK_RADIUS, YARD_SEED } from './yard';

/**
 * The Boneyard at work: the light that comes and goes among the racks. Rack hands weld and cut at
 * the dead fighters: an arc's blue-white point with its light on the ground before it, and the
 * sparks it throws, which in vacuum fly out straight in a fan and only slowly sink (Psyche pulls
 * at 0.013 g), white-hot to a dull red; the cutters at the crusher in orange; a seam at a tank
 * and one at the dome letting off gas, seen in the sunlight for a few meters before it has spread
 * into nothing; the masts' beacons; the lamps down the lane and on the racks beside it, what they throw on the dust; and the depot's
 * searchlight, wandering over the yard's floor.
 * Every light has its source, and nothing hangs in the vacuum between them. Looks only: three
 * draw calls, moved in the shader by the field's time; steady where motion is to be reduced.
 */

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** A place somebody works at: where, which way its sparks go, its light's color, how far that reaches on the ground (units). */
interface Job {
  at: THREE.Vector3;
  way: THREE.Vector3;
  light: THREE.Color;
  pool: number;
}
const ARC = new THREE.Color(0.62, 0.78, 1);
const TORCH = new THREE.Color(1, 0.52, 0.16);
/** The racks' fronts towards the lane, and a tier's height there. */
const FRONT = ROW_SPACING - RACK_DEPTH / 2 - 20;
const tier = (k: number) => GROUND + 70 + k * 290;
const crusher = DEPOT_LAYOUT.crusher;
export const JOBS: readonly Job[] = [
  { at: v(-17600, tier(0), -FRONT), way: v(0.3, 0.5, 1), light: ARC, pool: 520 },
  { at: v(-11200, tier(1), FRONT), way: v(-0.4, 0.2, -1), light: ARC, pool: 620 },
  { at: v(-1300, tier(0), -FRONT), way: v(-0.6, 0.7, 1), light: TORCH, pool: 440 },
  { at: v(7300, tier(2), FRONT), way: v(0.2, 0.1, -1), light: ARC, pool: 700 },
  { at: v(14500, tier(0), -FRONT), way: v(0.5, 0.6, 1), light: ARC, pool: 520 },
  // on the pad in the hall, and at the crusher's mouth
  { at: v(BAY_MOUTH + 500, GROUND + 90, 560), way: v(-1, 0.6, -0.5), light: ARC, pool: 460 },
  { at: v(crusher.center.x - crusher.half.x - 20, GROUND + 420, crusher.center.z + 120), way: v(-1, 0.5, 0.2), light: TORCH, pool: 600 },
];

/** The lamps down both sides of the lane (units, one every 45 m, 75 m from its middle), one in six dead. */
export const LANE_LAMPS = Array.from({ length: Math.floor((BAY_MOUTH + 21000) / 900) }, (_, k) => [-1, 1].map((side) => ({ x: -21600 + k * 900, z: side * 1500, lit: (k * 5 + side * 2 + 6) % 6 !== 0 }))).flat();
/** The floodlights on the racks beside the lane, over their fronts: one a rack on either side, some dead. */
export const RACK_FLOODS = [-3, -2, -1, 0, 1, 2, 3].flatMap((column) => [-1, 1].filter((side) => (column + side + 9) % 4 !== 0).map((side) => ({ x: column * (RACK_LENGTH + RACK_GAP) + side * 700, z: side * (ROW_SPACING - RACK_DEPTH / 2 - 30) })));
/** What they throw on the ground, and how wide (units). */
const LANE_POOL = { radius: 420, light: new THREE.Color(0.34, 0.18, 0.055) } as const;
const RACK_POOL = { radius: 1900, light: new THREE.Color(0.38, 0.36, 0.32) } as const;

/** Where gas gets out, and which way. */
const LEAKS = [
  { at: DEPOT_LAYOUT.tankA.center.clone().add(v(-TANK_RADIUS * 0.7, TANK_RADIUS * 0.72, 0)), way: v(-0.8, 0.7, -0.1) },
  { at: DEPOT_LAYOUT.printer.center.clone().add(v(-820, 420, 300)), way: v(-0.7, 1, 0.3) },
];

/** Sparks of a job; puffs of a leak. */
const SPARKS = 160;
const PUFFS = 46;
/** A spark's speed (units/s, 8 to 26 m/s), how long it glows (s), how much of its way it draws (s). */
const SPEED = [160, 520] as const;
const GLOWS = [0.5, 1.9] as const;
const TRAIL = 0.045;

/** How bright a job's arc burns at `t`: struck for a few seconds, off for some, flickering as it burns. */
const burning = /* glsl */ `
  uniform float time;
  uniform float still;
  float roll(float n) { return fract(sin(n * 12.9898) * 43758.5453); }
  float burning(float job, float t) {
    float turn = t / 4.0 + job * 7.31;
    float on = step(0.4, roll(floor(turn) + job * 17.0));
    float f = fract(turn);
    on *= step(0.02, f) * step(f, 0.93);
    return on * mix(0.65 + 0.35 * roll(floor(t * 24.0) + job * 91.0), 0.8, still);
  }
`;

const material = (vertexShader: string, fragmentShader: string) =>
  new THREE.ShaderMaterial({
    uniforms: { time: { value: 0 }, viewport: { value: 1000 }, still: { value: typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 1 : 0 } },
    vertexShader,
    fragmentShader,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });

/** A geometry of `attributes` (name, item size, values). */
function geometryOf(attributes: readonly (readonly [string, number, readonly number[]])[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry();
  for (const [name, size, values] of attributes) geometry.setAttribute(name, new THREE.Float32BufferAttribute(values as number[], size));
  return geometry;
}

/** The sparks of every job, each a short line along its flight. */
function sparks(): THREE.LineSegments {
  const r = new Randomizer(YARD_SEED + 90);
  const [position, way, seed]: number[][] = [[], [], []];
  const fly = new THREE.Vector3();
  JOBS.forEach(({ at, way: out }, job) => {
    for (let k = 0; k < SPARKS; k++) {
      fly.set(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(0.55).add(out.clone().normalize()).normalize().multiplyScalar(r.range(...SPEED));
      const own = [r.nextFloat(), r.range(...GLOWS), job];
      for (const tail of [0, 1]) {
        position.push(at.x, at.y, at.z);
        way.push(fly.x, fly.y, fly.z);
        seed.push(...own, tail);
      }
    }
  });
  return new THREE.LineSegments(
    geometryOf([['position', 3, position], ['way', 3, way], ['seed', 4, seed]]),
    material(
      /* glsl */ `
      ${burning}
      attribute vec3 way;
      attribute vec4 seed;
      varying vec3 vGlow;
      void main() {
        // seed: its turn, how long it glows, its job, which end of its line
        float s = fract(time / seed.y + seed.x);
        float age = s * seed.y;
        float lit = step(0.01, burning(seed.z, time - age));
        age = max(0.0, age - seed.w * ${TRAIL.toFixed(3)});
        vec3 at = position + way * age;
        at.y = max(at.y - ${(PSYCHE_FALL / 2).toFixed(2)} * age * age, ${(GROUND + 3).toFixed(1)});
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        vec3 heat = mix(vec3(1.0, 0.86, 0.62), vec3(1.0, 0.24, 0.04), smoothstep(0.1, 0.8, s));
        vGlow = heat * lit * (1.0 - s) * (1.0 - s) * 3.4 * (1.0 - 0.7 * seed.w);
      }`,
      /* glsl */ `
      varying vec3 vGlow;
      void main() { gl_FragColor = vec4(vGlow, 1.0); }`,
    ),
  );
}

/** The points of light: the arcs, the beacons on the masts, the searchlight's lens, and the gas of the leaks. */
function glows(): THREE.Points {
  const r = new Randomizer(YARD_SEED + 91);
  const [position, way, color, seed]: number[][] = [[], [], [], []];
  // seed: kind (0 an arc, 1 a beacon, 2 gas), its job or its turn, its size (units)
  const add = (at: THREE.Vector3, light: THREE.Color, own: readonly [number, number, number], fly = v(0, 0, 0)) => {
    position.push(at.x, at.y, at.z);
    way.push(fly.x, fly.y, fly.z);
    color.push(light.r, light.g, light.b);
    seed.push(...own);
  };
  JOBS.forEach(({ at, light }, job) => add(at, light.clone().multiplyScalar(3), [0, job, 260]));
  DEPOT_PARTS.filter((part) => DEPOT_LAYOUT[part].shape === 'mast').forEach((part, k) => {
    const { center, half } = DEPOT_LAYOUT[part];
    add(v(center.x, center.y + half.y + 76, center.z), new THREE.Color(1.6, 0.1, 0.06), [1, k * 0.13, 150]);
  });
  for (const { at, way: out } of LEAKS) {
    for (let k = 0; k < PUFFS; k++) {
      const fly = v(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).multiplyScalar(0.22).add(out.clone().normalize()).multiplyScalar(r.range(380, 520));
      add(at, new THREE.Color(0.085, 0.09, 0.1), [2, (k + r.nextFloat()) / PUFFS, 60], fly);
    }
  }
  return new THREE.Points(
    geometryOf([['position', 3, position], ['way', 3, way], ['tone', 3, color], ['seed', 3, seed]]),
    material(
      /* glsl */ `
      ${burning}
      uniform float viewport;
      attribute vec3 way;
      attribute vec3 tone;
      attribute vec3 seed;
      varying vec3 vGlow;
      varying float vHard;
      void main() {
        vec3 at = position;
        float size = seed.z;
        float bright;
        vHard = 1.0;
        if (seed.x < 0.5) bright = burning(seed.y, time);
        else if (seed.x < 1.5) bright = still > 0.5 ? 0.6 : smoothstep(0.75, 0.8, fract(time / 2.4 + seed.y)) * (1.0 - smoothstep(0.92, 1.0, fract(time / 2.4 + seed.y)));
        else {
          float s = fract(time / 1.3 + seed.y);
          at += way * s;
          size *= 1.0 + 9.0 * s;
          bright = (1.0 - s) * (1.0 - s) * smoothstep(0.0, 0.04, s);
          vHard = 0.0;
        }
        vec4 view = modelViewMatrix * vec4(at, 1.0);
        gl_Position = projectionMatrix * view;
        gl_PointSize = clamp(size * projectionMatrix[1][1] * viewport * 0.5 / -view.z, vHard * 3.0, viewport * 0.4);
        vGlow = tone * bright;
      }`,
      /* glsl */ `
      varying vec3 vGlow;
      varying float vHard;
      void main() {
        float d = length(gl_PointCoord * 2.0 - 1.0);
        if (d >= 1.0) discard;
        // a light: a hot point in its halo; gas: a soft ball
        float halo = (1.0 - d) * (1.0 - d);
        float shape = mix(halo, halo * halo * 0.35 + (1.0 - smoothstep(0.04, 0.16, d)) * 2.0, vHard);
        gl_FragColor = vec4(vGlow * shape, 1.0);
      }`,
    ),
  );
}

/** The searchlight's pool on the floor: its half width (units, 45 m), its light. */
const SEARCH = { radius: 900, light: new THREE.Color(0.2, 0.19, 0.165) } as const;

/** What the jobs' arcs and the searchlight throw on the crater floor: a soft pool each, flat on it, flickering with its arc or wandering, the ground's small relief (see world/soil) standing out in it, away from its lamp. */
function pools(): THREE.Mesh {
  const [position, corner, color, seed, lamp]: number[][] = [[], [], [], [], []];
  // `high` the lamp's height over the ground, `aside` how far along z it hangs off the pool's middle
  const add = (x: number, z: number, radius: number, light: THREE.Color, job: number, high: number, aside = 0) => {
    for (const [a, b] of [[-1, -1], [-1, 1], [1, 1], [-1, -1], [1, 1], [1, -1]]) {
      position.push(x, GROUND + 9, z);
      corner.push(a, b);
      color.push(light.r, light.g, light.b);
      seed.push(job, radius);
      lamp.push(high, aside);
    }
  };
  // an arc close over the ground lights it harder than one on the upper tier
  JOBS.forEach(({ at, light, pool, way }, job) => add(at.x + way.x * 60, at.z + way.z * 90, pool, light.clone().multiplyScalar(70 / (at.y - GROUND + 60)), job, at.y - GROUND + 60, -way.z * 90));
  add(0, 0, SEARCH.radius, SEARCH.light, -1, 1500);
  // steady lamps
  for (const { x, z } of LANE_LAMPS.filter(({ lit }) => lit)) add(x, z, LANE_POOL.radius, LANE_POOL.light, -2, 90);
  for (const { x, z } of RACK_FLOODS) add(x, z - Math.sign(z) * 700, RACK_POOL.radius, RACK_POOL.light, -2, RACK_HEIGHT, Math.sign(z) * 700);
  const mesh = new THREE.Mesh(
    geometryOf([['position', 3, position], ['corner', 2, corner], ['tone', 3, color], ['seed', 2, seed], ['lamp', 2, lamp]]),
    material(
      /* glsl */ `
      ${burning}
      attribute vec2 corner;
      attribute vec3 tone;
      attribute vec2 seed;
      varying vec3 vGlow;
      varying vec2 vAt;
      varying vec2 vGround;
      varying vec2 vLean;
      attribute vec2 lamp;
      void main() {
        vec3 at = position;
        float bright = 1.0;
        if (seed.x < -1.5) bright = 1.0;
        else if (seed.x < 0.0) {
          // down the lane and back, swinging across it; standing where motion is to be reduced
          float t = still > 0.5 ? 40.0 : time;
          at.xz += vec2(sin(t * 0.043) * 17000.0, sin(t * 0.117) * 3200.0);
        } else bright = burning(seed.x, time);
        at.xz += corner * seed.y;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(at, 1.0);
        vGlow = tone * bright;
        vAt = corner;
        vGround = at.xz;
        // towards the lamp, level over upright
        vLean = (vec2(0.0, lamp.y) - corner * seed.y) / lamp.x;
      }`,
      /* glsl */ `
      varying vec3 vGlow;
      varying vec2 vAt;
      varying vec2 vGround;
      varying vec2 vLean;
      ${SOIL_UNIFORMS}
      void main() {
        float d = length(vAt);
        if (d >= 1.0) discard;
        // light falls off with the square of the way from a source a little over the ground
        float fall = 1.0 / (1.0 + 14.0 * d * d) - 1.0 / 15.0;
        ${soilRead('vGround')}
        // a slope towards the lamp takes more of its light, one away from it less, a hollow least
        float ground = clamp(1.0 - dot(soilSlope, clamp(vLean, -2.5, 2.5)), 0.0, 2.5) * soilOpen * soilOpen;
        gl_FragColor = vec4(vGlow * fall * ground, 1.0);
      }`,
    ),
  );
  mesh.material.uniforms.soilMap = { value: soilTexture() };
  return mesh;
}

/** The yard's work as the scene shows it, and its materials: all timed, those of the points sized by the picture's height. */
export function yardwork(): { group: THREE.Group; timed: THREE.ShaderMaterial[] } {
  const parts = [pools(), sparks(), glows()];
  for (const part of parts) {
    part.frustumCulled = false;
    part.userData.shadowless = true;
  }
  return { group: new THREE.Group().add(...parts), timed: parts.map((part) => part.material as THREE.ShaderMaterial) };
}

/** What the rack hands leave lying before their jobs (see world/litter). */
export const JOB_SITES = JOBS.map(({ at, way }, k) => ({ x: at.x + (k % 2 ? 400 : -400), z: at.z + Math.sign(way.z) * 700, size: 600, busy: 0.2, town: true }));
