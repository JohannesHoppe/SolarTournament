import * as THREE from 'three';
import { reliefGround } from './boneyard';
import type { TracePlan } from './traces';
import { moonBeyond } from './horizon';
import { Noise } from './noise';
import { Randomizer } from '../random';
import { GROUND_HALF, groundRelief, PLUME_END, PLUME_REACH, PLUME_START, stripeRelief, surfaceHeight, VENTS } from './enceladus';

/**
 * How the Plumes at Enceladus look (where things are in world/enceladus): the ground of the field
 * as the piece it collides as (its relief, see Relief), the crater floor's photograph tinted to
 * Enceladus's white ice, the stripes' troughs a little bluer where fresh ice lines them; the plumes
 * rising from the vents as grains of ice glittering in the sun; and the polar plain beyond, drawn
 * behind everything.
 */


/** The ground of the field in its box's frame (`half` its half extents), on the relief world/enceladus gives, in the plain's tones (see reliefGround). */
export const enceladusGround = (half: THREE.Vector3): THREE.Group => reliefGround(half, groundRelief, iceTone, { cell: GROUND_CELL, soil: 'ice', snowed: true, traces: ENCELADUS_TRACES });

/** The ground's grid (units, 20 m): fine enough for the stripes' narrow floors, which cross it at a slant. */
const GROUND_CELL = 400;

/** Nobody stays at the Plumes, only a few lone lines of prints out on the plain (see world/traces): the plumes' snow falls on the south pole by a millimeter or so a year, burying an old landing site's ring within centuries: only fresh lines of prints, faint already. */
const ENCELADUS_TRACES: TracePlan = { seed: 4297, sites: [], wilds: 2, landings: 0, weathering: 0.6 };

/** Enceladus's colors: the plain's snow of fallen plume grains, almost pure white, the brightest ground in the solar system; the stripes' troughs a little blue and grey, where fresh ice and old dust show. */
const SNOW = new THREE.Color(0.82, 0.84, 0.86);
const TROUGH = new THREE.Color(0.3, 0.35, 0.42);
const drifts = new Noise(10008);
function iceTone(x: number, z: number, color: THREE.Color) {
  color.copy(SNOW).multiplyScalar(0.92 + 0.08 * drifts.fractal(x / 30000, 0.2, z / 30000, 2));
  // the troughs: below the plain, the bluer the deeper
  color.lerp(TROUGH, Math.min(1, Math.max(0, -stripeRelief(x, z) / 2400)));
}

/** The polar plain beyond the field's ground, from 3.4 km out to its horizon some 20 km away, drawn behind everything; the plumes over the field. */
export function enceladus(): THREE.Group {
  return moonBeyond(GROUND_HALF.x, 20 * 20000, surfaceHeight, iceTone, 'ice');
}

/**
 * Jets of grains rising from vents (Enceladus's plumes, Triton's geysers), one draw call: PUFFS
 * wide billows of vapor or dust and GRAINS bright specks among them, both shared evenly among the
 * vents. They rise at `rise` (units/s) to `reach` over their vent, the jet widening from `start`
 * to `end` in radius and its billows with it, and leaning along `wind` (units of sideways drift at
 * the top, the jet bent by thin air); bright jets add their light (ice scattering the sun, most
 * of it onwards, so a jet between the eye and the sun shines), dark ones cover what is behind
 * (dust, lit from the sun's side, its far side in its own shade).
 */
export interface Jets {
  vents: readonly THREE.Vector3[];
  reach: number;
  start: number;
  end: number;
  rise: number;
  wind: THREE.Vector3;
  dark: boolean;
  /** The grains' tone over the sun's light. */
  tone: THREE.Color;
  seed: number;
}
export const GRAINS = 7500;
export const PUFFS = 1500;
/** A grain's size (units, 2 m) and how large it may grow on screen (device px). */
const GRAIN_SIZE = 40;
const GRAIN_PIXELS = 5;
/** A billow's size: a share of its jet's radius where it is, and what it has at the vent (units, 35 m); on screen at most a share of the picture's height. */
const PUFF_SPREAD = 1.7;
const PUFF_LEAST = 700;
const PUFF_SCREEN = 0.4;
/** How much a billow shows at a jet's foot: vapor's faint glow, dust's thicker cover. */
const PUFF_VAPOR = 0.06;
const PUFF_DUST = 0.6;

const jetVertex = /* glsl */ `
  attribute vec4 seed;
  attribute vec3 vent;
  uniform float time;
  uniform float viewport;
  uniform vec4 shape;
  uniform vec3 wind;
  uniform vec3 sun;
  uniform float puff;
  uniform float dark;
  varying float vShade;
  varying float vPuff;
  varying float vLit;
  varying vec3 vSun;
  varying vec2 vTurn;
  varying vec2 vSeed;
  void main() {
    // shape: reach, start radius, end radius, rise
    float s = fract(seed.x + time * shape.w / shape.x);
    // spread over the jet's round section, winding slowly as it rises, bent along the wind
    float turn = seed.y * 6.2832 + s * 2.0;
    float radius = mix(shape.y, shape.z, s);
    vec3 aside = vec3(cos(turn), 0.0, sin(turn)) * sqrt(seed.z) * 0.8;
    vec3 at = vent + aside * radius + vec3(0.0, s * shape.x, 0.0) + wind * s * s;
    vec4 view = modelViewMatrix * vec4(at, 1.0);
    gl_Position = projectionMatrix * view;
    vPuff = seed.w;
    float size = vPuff > 0.5 ? radius * ${PUFF_SPREAD.toFixed(2)} + ${PUFF_LEAST.toFixed(1)} : ${GRAIN_SIZE.toFixed(1)};
    float pixels = size * projectionMatrix[1][1] * viewport * 0.5 / -view.z;
    gl_PointSize = clamp(pixels, 1.5, vPuff > 0.5 ? viewport * ${PUFF_SCREEN.toFixed(2)} : ${GRAIN_PIXELS.toFixed(1)});
    // a grain smaller than its point keeps its light, spread thinner, so it never twinkles
    float thin = min(1.0, pixels / gl_PointSize);
    vShade = (1.0 - s) * (1.0 - s) * smoothstep(0.0, 0.02, s) * (vPuff > 0.5 ? puff : 0.9 * max(thin, 0.25));
    // a billow right before the eye thins out: flown through, a jet is a haze, never a wall of discs
    if (vPuff > 0.5) vShade *= smoothstep(0.3, 1.5, -view.z / size);
    vSun = (viewMatrix * vec4(sun, 0.0)).xyz;
    // dust is lit on the jet's side towards the sun; ice throws the light on past itself
    float towards = max(0.0, dot(normalize(view.xyz), vSun));
    vLit = dark > 0.5 ? dot(aside, sun) : 0.6 + 1.8 * pow(towards, 8.0);
    // every billow turned its own way, rolling over as it climbs
    float roll = seed.y * 40.0 + s * (seed.z - 0.5) * 9.0;
    vTurn = vec2(cos(roll), sin(roll));
    vSeed = seed.yz * 57.0;
  }
`;

const jetFragment = /* glsl */ `
  uniform vec3 light;
  uniform vec3 tone;
  uniform float dark;
  varying float vShade;
  varying float vPuff;
  varying float vLit;
  varying vec3 vSun;
  varying vec2 vTurn;
  varying vec2 vSeed;
  float lattice(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }
  float billow(vec2 p) {
    vec2 i = floor(p);
    vec2 f = p - i;
    f = f * f * (3.0 - 2.0 * f);
    return mix(mix(lattice(i), lattice(i + vec2(1.0, 0.0)), f.x), mix(lattice(i + vec2(0.0, 1.0)), lattice(i + vec2(1.0, 1.0)), f.x), f.y);
  }
  void main() {
    vec2 at = gl_PointCoord * 2.0 - 1.0;
    float d = dot(at, at);
    if (d >= 1.0 || vShade <= 0.0005) discard;
    float lit = vLit;
    float shape;
    if (vPuff > 0.5) {
      // torn into wisps: two sizes of clumps eat into the soft ball
      vec2 own = vec2(at.x * vTurn.x - at.y * vTurn.y, at.x * vTurn.y + at.y * vTurn.x) + vSeed;
      float clumps = billow(own * 2.2) * 0.65 + billow(own * 5.1) * 0.35;
      shape = smoothstep(0.1, 0.95, (1.0 - d) * (0.45 + 1.1 * clumps)) * (1.0 - d);
      // each billow a ball of its own under the sun, over the jet's own light and dark side
      if (dark > 0.5) lit = 0.08 + 0.92 * smoothstep(-0.9, 1.1, vLit * 1.1 + 0.55 * dot(vec3(at.x, -at.y, sqrt(1.0 - d)), vSun) + (clumps - 0.5) * 0.7);
    } else {
      shape = 1.0 - smoothstep(0.25, 1.0, d);
      if (dark > 0.5) lit = 0.5 + 0.5 * vLit;
    }
    // a bright jet adds the sun it scatters; a dark one covers, in its own tone
    float cover = shape * vShade;
    gl_FragColor = dark > 0.5 ? vec4(light * tone * lit, min(1.0, cover)) : vec4(light * tone * cover * lit, 1.0);
  }
`;

/** The jets of `spec` over its vents, one draw call: each grain's vent, where it starts on its way up and where across. `light` is the sun's color; the place shown sets the direction to it (see Landmarks.show). */
export function jets(light: THREE.Color, spec: Jets): THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  const r = new Randomizer(spec.seed);
  const count = PUFFS + GRAINS;
  const seeds = new Float32Array(count * 4);
  const vents = new Float32Array(count * 3);
  // the billows first, so a lower quality thins the grains and never tears a jet into beads (see thinJets)
  for (let i = 0; i < count; i++) {
    // a jet's billows follow each other at even heights, a little out of step, so none leaves a gap
    const billow = i < PUFFS;
    const height = billow ? ((Math.floor(i / spec.vents.length) + r.nextFloat() * 0.8) * spec.vents.length) / PUFFS : r.nextFloat();
    seeds.set([height, r.nextFloat(), r.nextFloat(), billow ? 1 : 0], i * 4);
    spec.vents[i % spec.vents.length].toArray(vents, i * 3);
  }
  const geometry = new THREE.BufferGeometry();
  // the points lie where the shader puts them; the attribute only sizes the draw
  geometry.setAttribute('position', new THREE.BufferAttribute(new Float32Array(count * 3), 3));
  geometry.setAttribute('seed', new THREE.BufferAttribute(seeds, 4));
  geometry.setAttribute('vent', new THREE.BufferAttribute(vents, 3));
  const material = new THREE.ShaderMaterial({
    uniforms: {
      time: { value: 0 },
      viewport: { value: 1000 },
      light: { value: light },
      sun: { value: new THREE.Vector3(0, 1, 0) },
      shape: { value: new THREE.Vector4(spec.reach, spec.start, spec.end, spec.rise) },
      wind: { value: spec.wind },
      tone: { value: spec.tone },
      dark: { value: spec.dark ? 1 : 0 },
      // a puff of dust covers more than one of vapor shines
      puff: { value: spec.dark ? PUFF_DUST : PUFF_VAPOR },
    },
    vertexShader: jetVertex,
    fragmentShader: jetFragment,
    blending: spec.dark ? THREE.NormalBlending : THREE.AdditiveBlending,
    depthWrite: false,
    transparent: true,
    toneMapped: false,
  });
  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  points.userData.shadowless = true;
  return points;
}

/** Draws `share` of a jet's grains (see view/quality, Look.particles), and all of its billows. */
export function thinJets(points: THREE.Points, share: number) {
  points.geometry.setDrawRange(0, PUFFS + Math.round(GRAINS * share));
}

/** Enceladus's plumes: grains of ice rising at 40 m/s (a jet's vapor is far faster but the grains it carries fall back), crossing a plume in some 75 s, scattering the sun a little bluer than it shines. */
export const ENCELADUS_JETS: Jets = { vents: VENTS, reach: PLUME_REACH, start: PLUME_START, end: PLUME_END, rise: 800, wind: new THREE.Vector3(), dark: false, tone: new THREE.Color(0.85, 0.94, 1.08), seed: 10009 };
