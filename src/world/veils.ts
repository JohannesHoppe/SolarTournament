import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { hazeUniforms } from '../view/haze';
import type { Air } from './air';

/**
 * Northern lights over and in an arena's air: a few great bands of light flowing across the whole
 * sky, kilometers long and up to a kilometer tall, broad and soft, each brightest along its hem
 * and running out upwards from the hem's color into the crown's, each air's own by the gas that glows in it. They are
 * what lights an air's night: everything behind them is dark (see the airs' colors in
 * world/jupiter, world/kraken and world/highball), a sea mirrors them (mirrorVeils), and their
 * light tints what lies under them (VEIL_LIGHT, see view/roundfx).
 * Real auroras shine in the thin air far above any clouds, and over Titan none is known; a
 * deviation for the beauty of it (see the README). Looks only: they hold nothing back from the
 * eye, the senses or a beam.
 *
 * All of them are one draw call, laid in the vertex shader in a box VEIL_BOX wide (units, 8 km)
 * that wraps around the eye, their hems between VEIL_LOWEST and VEIL_HIGHEST about the deck, fading out
 * towards the box's edges and within VEIL_NEAR of the eye (units, 250 m), so none is ever flown
 * into as a bright wall. A band is SHEETS sheets one behind the other, which makes it soft.
 */
const VEIL_BOX = 160000;
const VEIL_LOWEST = -4000;
const VEIL_HIGHEST = 3500;
const VEIL_NEAR = 5000;
/** How high over a sea the lowest hangs (units, 100 m). */
const VEIL_OVER_SEA = 2000;
/** How many bands on each tier of the picture's quality (see setDetail), how long and how tall one is (units), how many stretches it is folded in, and its sheets with the way between them (units, 40 m). */
const VEILS = [7, 6, 4];
const VEIL_LONG = 130000;
const VEIL_TALL = [13000, 24000] as const;
const FOLDS = 150;
const SHEETS = 3;
const SHEET_GAP = 800;
/** How fast they drift with the wind (units/s, 6 m/s). */
const VEIL_DRIFT = 120;
/** How bright a band is at its brightest, all its sheets together. */
const VEIL_GLOW = 0.42;
/** How much of the haze between it and the eye a band shines through: the haze's transparency to this power. */
const VEIL_THROUGH = 0.3;
/** The light the bands throw on what lies under them, as a share of the hem's color. */
export const VEIL_LIGHT = 0.05;

/** The colors of an air's curtains (linear): the hem's and the crown's. */
export type VeilColors = readonly [THREE.Color, THREE.Color];

const vertex = /* glsl */ `
  attribute vec4 seed;
  uniform vec3 eye;
  uniform float time;
  uniform float drift;
  uniform float deck;
  uniform float lowest;
  uniform float mirror;
  uniform float surface;
  varying vec2 vVeil;
  varying float vFade;
  varying float vSeed;
  varying vec3 vToEye;
  varying vec2 vRun;
  #include <fog_pars_vertex>
  void main() {
    float box = ${VEIL_BOX.toFixed(1)};
    vec2 middle = eye.xz + mod(seed.xy * box + vec2(1.0, 0.4) * drift - eye.xz, box) - 0.5 * box;
    float turn = seed.z * 6.2832 + 0.1 * sin(time * 0.02 + seed.w * 40.0);
    vec2 along = vec2(cos(turn), sin(turn));
    vec2 across = vec2(-along.y, along.x);
    float s = position.x * ${(VEIL_LONG / 2).toFixed(1)};
    float sheet = position.z;
    // the folds: one great bend, swings on it, a slow ripple, each wandering at its own pace, the sheets a little apart in them
    float phase = seed.w * 50.0;
    float bend = s * 0.00006 + phase + time * 0.02;
    float swing = s * 0.00019 - phase * 1.7 - time * 0.045 + sheet * 0.12;
    float ripple = s * 0.0006 + phase * 2.3 + time * 0.12 + sheet * 0.4;
    float fold = sin(bend) * 15000.0 + sin(swing) * 4600.0 + sin(ripple) * 480.0 + sheet * ${SHEET_GAP.toFixed(1)};
    // which way the sheet runs here
    vec2 run = along + across * (cos(bend) * 0.9 + cos(swing) * 0.87 + cos(ripple) * 0.29);
    vec2 at = middle + along * s + across * fold;
    float tall = mix(${VEIL_TALL[0].toFixed(1)}, ${VEIL_TALL[1].toFixed(1)}, fract(seed.w * 7.0)) * (0.8 + 0.2 * sin(s * 0.00013 + phase * 3.0 + time * 0.05));
    float foot = max(deck + mix(${VEIL_LOWEST.toFixed(1)}, ${VEIL_HIGHEST.toFixed(1)}, fract(seed.w * 13.0)) + sin(s * 0.0001 + phase) * 1200.0, lowest);
    // the crown leans with the wind
    vec3 world = vec3(at.x + position.y * tall * 0.18, foot + position.y * tall, at.y + position.y * tall * 0.08);
    vVeil = vec2(s, position.y);
    vSeed = phase + sheet * 0.6;
    vToEye = eye - world;
    vRun = run;
    float away = distance(world, eye);
    vFade = (1.0 - smoothstep(0.3, 0.5, distance(world.xz, eye.xz) / box)) * smoothstep(${(VEIL_NEAR * 0.3).toFixed(1)}, ${(VEIL_NEAR * 1.6).toFixed(1)}, away)
      * (1.0 - smoothstep(0.55, 1.0, abs(position.x))) * (sheet == 0.0 ? 0.46 : 0.27);
    // seen in a sea: as deep under its surface as it stands over it
    if (mirror > 0.5) world.y = 2.0 * surface - world.y;
    vec4 mvPosition = viewMatrix * vec4(world, 1.0);
    gl_Position = projectionMatrix * mvPosition;
    #include <fog_vertex>
  }
`;

const fragment = /* glsl */ `
  uniform vec3 hem;
  uniform vec3 crown;
  uniform float time;
  uniform float mirror;
  varying vec2 vVeil;
  varying float vFade;
  varying float vSeed;
  varying vec3 vToEye;
  varying vec2 vRun;
  #include <fog_pars_fragment>
  float veilHash(float n) { return fract(sin(n) * 43758.5453); }
  float veilNoise(float x) {
    float i = floor(x);
    float f = fract(x);
    return mix(veilHash(i), veilHash(i + 1.0), f * f * (3.0 - 2.0 * f));
  }
  void main() {
    if (vFade < 0.002) discard;
    float s = vVeil.x;
    float h = vVeil.y;
    // broad stretches brighten and pale along the band, soft rays stand in them, taller where it is bright
    float broad = smoothstep(0.2, 0.85, veilNoise(s * 0.00011 + vSeed + time * 0.03));
    float rays = veilNoise(s * 0.0009 + vSeed * 3.0 - time * 0.07);
    float fine = mix(0.5, veilNoise(s * 0.0034 + vSeed * 7.0 + time * 0.13), 1.0 - smoothstep(0.3, 0.9, fwidth(s) * 0.0034));
    float ray = (0.03 + 0.97 * broad) * (0.35 + 0.65 * rays) * (0.72 + 0.28 * fine);
    float up = h / (0.4 + 0.6 * rays * (0.5 + 0.5 * broad));
    // a soft hem, the light brightest just over it and running out upwards, a wide pale glow round it
    float core = smoothstep(0.0, 0.11, h) * exp(-5.5 * max(up - 0.08, 0.0));
    float glow = smoothstep(0.0, 0.3, h) * exp(-2.2 * up);
    float light = (core * 1.5 + glow * 0.4) * ray * (1.0 - smoothstep(0.55, 1.0, h));
    // towards a fold the sheet is seen along, through more of its light, and where it turns away it ends softly
    float facing = abs(dot(normalize(vec2(-vRun.y, vRun.x)), normalize(vToEye.xz + 0.001)));
    light *= 0.75 / max(0.45, facing) * smoothstep(0.02, 0.4, facing);
    vec3 color = mix(hem, crown, smoothstep(0.12, 0.7, up));
    color *= light * vFade * ${(VEIL_GLOW * 1.7).toFixed(2)};
    #ifdef USE_FOG
      if (mirror < 0.5) color *= pow(max(hazeAlong(cameraPosition, vHazeWorld).a, 0.0001), ${VEIL_THROUGH.toFixed(2)});
    #endif
    gl_FragColor = vec4(color, 1.0);
  }
`;

/** The sheets' strips: along each (x) from -1 to 1 and up it (y) from 0 to 1, which of its band's sheets it is (z), with its band's seed. */
function strips(): THREE.BufferGeometry {
  const r = new Randomizer(71503);
  const at: number[] = [];
  const seeds: number[] = [];
  const index: number[] = [];
  for (let k = 0; k < VEILS[0]; k++) {
    // spread round the box, so a tier's first few are not all on one side
    const angle = k * 2.4;
    const out = 0.12 + 0.09 * (k % 3);
    const seed = [0.5 + out * cos(angle), 0.5 + out * sin(angle), r.nextFloat(), r.nextFloat()];
    for (let sheet = 0; sheet < SHEETS; sheet++) {
      const start = at.length / 3;
      for (let i = 0; i <= FOLDS; i++) {
        for (const y of [0, 1]) {
          at.push((i / FOLDS) * 2 - 1, y, sheet - 1);
          seeds.push(...seed);
        }
        if (i === FOLDS) continue;
        const a = start + i * 2;
        index.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(at, 3));
  geometry.setAttribute('seed', new THREE.Float32BufferAttribute(seeds, 4));
  geometry.setIndex(index);
  return geometry;
}

/** The bands as a sea throws them back: their picture seen from the eye with the sea's surface for a mirror (see mirrorVeils), the size of the picture it is laid on, and whether there is any. */
export const VEIL_MIRROR = { seaVeils: { value: null as THREE.Texture | null }, seaVeilsSize: { value: new THREE.Vector2(1, 1) }, seaVeilsOn: { value: 0 } };
/** The mirrored picture's size, a share of the picture's. */
const MIRROR_SHARE = 0.25;
/** The bands on screen, for the sea to mirror. */
let shown: Veils | null = null;
let mirrorTarget: THREE.WebGLRenderTarget | null = null;
const viewport = new THREE.Vector4();

/** Draws the bands as a sea with its surface at height `surface` (units) mirrors them for `camera`; called as the sea is about to be drawn. */
export function mirrorVeils(renderer: THREE.WebGLRenderer, camera: THREE.Camera, surface: number) {
  const lit = shown !== null && shown.mesh.visible && camera.position.y > surface;
  VEIL_MIRROR.seaVeilsOn.value = lit ? 1 : 0;
  if (!lit) return;
  renderer.getCurrentViewport(viewport);
  const [wide, high] = [Math.max(1, Math.ceil(viewport.z * MIRROR_SHARE)), Math.max(1, Math.ceil(viewport.w * MIRROR_SHARE))];
  mirrorTarget ??= new THREE.WebGLRenderTarget(wide, high, { type: THREE.HalfFloatType, depthBuffer: false });
  if (mirrorTarget.width !== wide || mirrorTarget.height !== high) mirrorTarget.setSize(wide, high);
  const before = renderer.getRenderTarget();
  const shadows = renderer.shadowMap.autoUpdate;
  renderer.shadowMap.autoUpdate = false;
  renderer.setRenderTarget(mirrorTarget);
  renderer.render(shown!.mirrored(surface), camera);
  renderer.shadowMap.autoUpdate = shadows;
  renderer.setRenderTarget(before);
  VEIL_MIRROR.seaVeils.value = mirrorTarget.texture;
  VEIL_MIRROR.seaVeilsSize.value.set(viewport.z, viewport.w);
}

export class Veils {
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** The light the bands throw on what lies under them (see VEIL_LIGHT). */
  readonly light = new THREE.Color(0, 0, 0);
  /** 0 where motion is to be reduced: they hang still. */
  private readonly motion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;
  /** The same bands as a sea shows them, in a scene of their own, and the height of the sea's surface (units). */
  readonly inSea = new THREE.Scene();
  readonly surface = { value: 0 };

  constructor() {
    const uniforms = { eye: { value: new THREE.Vector3() }, time: { value: 0 }, drift: { value: 0 }, deck: { value: 0 }, lowest: { value: -Infinity }, hem: { value: new THREE.Color() }, crown: { value: new THREE.Color() } };
    // both read the very same bands
    const material = (mirror: number) => {
      const made = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.SrcAlphaFactor, blendDst: THREE.OneFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor, fog: mirror === 0 });
      made.uniforms = { ...uniforms, mirror: { value: mirror }, surface: this.surface };
      made.onBeforeCompile = (shader) => hazeUniforms(shader, made);
      return made;
    };
    const geometry = strips();
    this.mesh = new THREE.Mesh(geometry, material(0));
    // laid around the eye in the vertex shader
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
    const image = new THREE.Mesh(geometry, material(1));
    image.frustumCulled = false;
    this.inSea.add(image);
    this.inSea.background = new THREE.Color(0, 0, 0);
  }

  /** The bands as a sea at height `surface` (units) shows them, a scene to draw. */
  mirrored(surface: number): THREE.Scene {
    this.surface.value = surface;
    return this.inSea;
  }

  /** The curtains of an arena's air in its colors, or none; over a sea `sea` under its deck (units) all of them hang clear of it. */
  setAir(air: Air | null, colors?: VeilColors, sea = Infinity) {
    this.mesh.visible = air !== null && colors !== undefined;
    shown = this.mesh.visible ? this : null;
    this.light.setRGB(0, 0, 0);
    if (!air || !colors) return;
    const { hem, crown, deck, lowest } = this.mesh.material.uniforms;
    hem.value.copy(colors[0]);
    crown.value.copy(colors[1]);
    this.light.copy(colors[0]).multiplyScalar(VEIL_LIGHT);
    // the deck's height in the field's middle, over which the planet is flat enough
    deck.value = air.center.y + air.radius;
    lowest.value = deck.value + Math.max(2 * VEIL_LOWEST, VEIL_OVER_SEA - sea);
  }

  /** Fewer of them on the picture's cheaper tiers. */
  setDetail(tier: number) {
    this.mesh.geometry.setDrawRange(0, VEILS[tier] * SHEETS * FOLDS * 6);
  }

  /** One frame at field time `time`, seen from `eye`. */
  update(time: number, eye: THREE.Vector3) {
    if (!this.mesh.visible) return;
    const { uniforms } = this.mesh.material;
    uniforms.eye.value.copy(eye);
    uniforms.time.value = time * this.motion;
    uniforms.drift.value = time * this.motion * VEIL_DRIFT;
  }
}
