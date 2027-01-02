import * as THREE from 'three';
import { atan2, cos, exp, sin } from '../detmath';
import { HAZE_UNIFORMS, hazeUniforms } from '../view/haze';
import { WIDE } from '../view/wide';
import type { Air } from './air';
import { StormClouds } from './stormclouds';

/**
 * Lightning in an arena's air: branched bolts that strike down out of a thundercloud (see
 * world/stormclouds), onto the sea where one lies under it, or aslant towards the next, each flickering in STROKES strokes over
 * STRIKE_SECONDS, its channel glowing on for a moment, the haze around it lit with it (see
 * view/haze). The weather comes in squalls: every SQUALL seconds a strike falls every
 * STRIKES[1] seconds, between them every STRIKES[0]. By chance on each browser, for the eye and
 * the ear alone: a bolt hits and harms nobody.
 */
const SQUALL = 55;
const STRIKES = [8, 1.8] as const;
/** At least so long between two strikes (s): with their strokes never a flicker. */
const APART = 1.1;
const STROKES = 3;
const STRIKE_SECONDS = 0.45;
/** How brightly a stroke lights the haze around where it comes from (see hazeFlash): the cloud over it flares up from within, the rest of the world stays dark. */
const FLASH_STRENGTH = 0.22;
/** How wide a piece's glow is drawn, in its core's half widths. */
const GLOW_WIDE = 26;
/** How long the branches glow (s, to a third). */
const BRANCHES_LAST = 0.16;
/** How long a stroke's light and the channel's afterglow last (s, to a third), and the afterglow's share of the stroke. */
const STROKE_LASTS = 0.06;
const GLOW_LASTS = 0.22;
const AFTERGLOW = 0.5;
/** The clouds a bolt comes from: none nearer to the eye across than NEAREST (units, 600 m) nor farther than FARTHEST, and IN_VIEW of the bolts from one within AHEAD of where the eye looks (radians), where one hangs there. */
const NEAREST = 12000;
const FARTHEST = 150000;
const IN_VIEW = 0.7;
const AHEAD = 0.8;
/** Where in its cloud a bolt begins: how far from its middle and over its belly (units), and how far down it runs. */
const INSIDE = 13000;
const OVER_BELLY = 2500;
const DOWN = [14000, 30000] as const;
/** The share of the bolts that run aslant towards another cloud, and how far (units). */
const SIDEWAYS = 0.25;
const SIDEWAYS_LONG = [20000, 40000] as const;
/**
 * The channel's pieces, its branches and theirs, the twigs on them and theirs; how far the
 * channel's middle strays (a share of its length), and how much of it each halving keeps: little
 * at first and much on the way down, so a bolt runs nearly straight and is finely jagged.
 */
const CHANNEL = 128;
const BRANCHES = 11;
const BRANCH = 24;
const TWIGS = 16;
const TWIG = 10;
const STRAY = 0.075;
const KEPT = 0.68;
const PIECES = CHANNEL + BRANCHES * BRANCH + TWIGS * TWIG;

/** Each piece a capsule on screen: its glow's distance is measured to the piece itself, and the brightest of what overlaps counts (see the material), so the channel shows no joints. */
const vertex = /* glsl */ `
  attribute vec3 from;
  attribute vec3 to;
  attribute float thick;
  uniform vec2 resolution;
  uniform float mirror;
  uniform float surface;
  varying vec2 vAt;
  varying float vLong;
  varying float vThick;
  varying float vCore;
  #include <fog_pars_vertex>
  void main() {
    vec3 start = from;
    vec3 stop = to;
    if (mirror > 0.5) {
      start.y = 2.0 * surface - start.y;
      stop.y = 2.0 * surface - stop.y;
    }
    vec4 mvPosition = viewMatrix * vec4(position.y < 0.5 ? start : stop, 1.0);
    vec4 a = projectionMatrix * viewMatrix * vec4(start, 1.0);
    vec4 b = projectionMatrix * viewMatrix * vec4(stop, 1.0);
    vThick = thick;
    gl_Position = vec4(0.0, 0.0, 2.0, 1.0);
    if (a.w > 1.0 && b.w > 1.0) {
      vec4 end = position.y < 0.5 ? a : b;
      vec2 span = (b.xy / b.w - a.xy / a.w) * resolution * 0.5;
      vLong = length(span);
      vec2 along = vLong > 0.001 ? span / vLong : vec2(0.0, 1.0);
      // the core up to 3.5 m to each side, never under a share of a pixel, and thinner the fainter; its glow ${GLOW_WIDE} times as wide
      vCore = max(70.0 * projectionMatrix[1][1] * resolution.y * 0.5 / end.w * (0.3 + 0.7 * thick), resolution.y / 900.0 * (0.6 + 0.9 * thick));
      float wide = vCore * ${GLOW_WIDE.toFixed(1)};
      vAt = vec2(position.y < 0.5 ? -wide : vLong + wide, position.x * wide);
      vec2 off = vec2(-along.y, along.x) * vAt.y + along * (position.y < 0.5 ? -wide : wide);
      gl_Position = vec4(end.xy + off * 2.0 / resolution * end.w, end.zw);
    }
    #include <fog_vertex>
  }
`;
const fragment = /* glsl */ `
  uniform vec3 color;
  uniform float strength;
  uniform float first;
  uniform float fogged;
  varying vec2 vAt;
  varying float vLong;
  varying float vThick;
  varying float vCore;
  #include <fog_pars_fragment>
  void main() {
    float away = length(vec2(vAt.x - clamp(vAt.x, 0.0, vLong), vAt.y)) / vCore;
    float edge = 1.0 - smoothstep(0.5, 1.0, away / ${GLOW_WIDE.toFixed(1)});
    vec3 light = vec3(0.9, 0.94, 1.0) * 3.0 * exp(-away * away * 0.9) + color * (0.7 * exp(-away * 0.5) + 0.16 * exp(-away * 0.13)) * edge;
    // the branches carry the first stroke alone and are gone while the channel flickers on
    float lit = vThick * mix(first, 1.0, smoothstep(0.6, 0.75, vThick));
    gl_FragColor = vec4(light * strength * lit, 1.0);
    #ifdef USE_FOG
      // it burns through the haze's swaths, which would cut it to pieces
      if (fogged > 0.5) gl_FragColor.rgb *= pow(hazeAlong(cameraPosition, vHazeWorld).a, 0.3);
    #endif
  }
`;

const pick = ([low, high]: readonly [number, number]) => low + (high - low) * Math.random();
const [top, bottom, spot, wayside] = Array.from({ length: 4 }, () => new THREE.Vector3());
const reducedMotion = typeof matchMedia === 'undefined' ? null : matchMedia('(prefers-reduced-motion: reduce)');

export class Lightning {
  readonly mesh: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** Where the last bolt passed the eye's height, for its thunder and its light. */
  readonly strikePoint = new THREE.Vector3();
  private air: Air | null = null;
  /** The height of the sea a bolt ends on, over the air's deck (units). */
  private sea = -Infinity;
  private struckAt = -Infinity;
  private readonly strokes = new Float32Array(STROKES);
  private due = 1;
  private clockAt = 0;
  private readonly from = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly to = new THREE.InstancedBufferAttribute(new Float32Array(PIECES * 3), 3).setUsage(THREE.DynamicDrawUsage);
  private readonly thick = new THREE.InstancedBufferAttribute(new Float32Array(PIECES), 1).setUsage(THREE.DynamicDrawUsage);
  /** The same bolt as a sea shows it (see mirrorVeils in world/veils). */
  readonly image: THREE.Mesh<THREE.InstancedBufferGeometry, THREE.ShaderMaterial>;
  /** The clouds they come from. */
  readonly heads: StormClouds;
  /** Where the bolt leaves its cloud. */
  private readonly source = new THREE.Vector3();
  private readonly path = new Float32Array((CHANNEL + 1) * 3);
  private pieces = 0;

  /** `surface`: the height of the sea that shows its image (see Veils.surface); `glow`: the curtains' light on the clouds. */
  constructor(surface: THREE.IUniform<number> = { value: 0 }, glow?: THREE.Color) {
    this.heads = new StormClouds(glow, surface);
    const geometry = new THREE.InstancedBufferGeometry();
    geometry.setAttribute('position', new THREE.Float32BufferAttribute([-1, 0, 0, 1, 0, 0, -1, 1, 0, 1, 1, 0], 3));
    geometry.setIndex([0, 1, 2, 2, 1, 3]);
    geometry.setAttribute('from', this.from).setAttribute('to', this.to).setAttribute('thick', this.thick);
    geometry.instanceCount = 0;
    const uniforms = { resolution: WIDE.resolution, color: { value: new THREE.Color(0.28, 0.42, 1) }, strength: { value: 0 }, first: { value: 0 } };
    const material = (mirror: number, surface: THREE.IUniform<number>) => {
      const made = new THREE.ShaderMaterial({
      vertexShader: vertex,
      fragmentShader: fragment,
      transparent: true,
      depthWrite: false,
      side: THREE.DoubleSide,
      blending: THREE.CustomBlending,
      blendEquation: THREE.MaxEquation,
      blendSrc: THREE.OneFactor,
      blendDst: THREE.OneFactor,
      fog: mirror === 0,
      });
      made.uniforms = { ...uniforms, mirror: { value: mirror }, fogged: { value: 1 - mirror }, surface };
      made.onBeforeCompile = (shader) => hazeUniforms(shader, made);
      return made;
    };
    this.mesh = new THREE.Mesh(geometry, material(0, { value: 0 }));
    this.image = new THREE.Mesh(geometry, material(1, surface));
    // over the clouds and the curtains of light
    this.mesh.renderOrder = this.image.renderOrder = 2;
    for (const mesh of [this.mesh, this.image]) {
      mesh.frustumCulled = false;
      mesh.visible = false;
    }
  }

  /** The arena's air, or none; `sea` how far under its deck a sea lies (units), where one does. */
  setAir(air: Air | null, sea = Infinity, closed = false) {
    this.air = air;
    this.heads.setAir(air, sea < Infinity, closed);
    this.sea = -sea;
    this.calm();
  }

  /** Nothing of a strike goes on. */
  calm() {
    this.struckAt = -Infinity;
    this.mesh.visible = this.image.visible = false;
    HAZE_UNIFORMS.hazeFlash.value.w = 0;
  }

  /**
   * One frame at field time `time`, seen from `eye` looking along `ahead`: on the field time, so
   * a paused round begins no strike that would stand lit through the pause. Returns whether one
   * began (see strikePoint).
   */
  update(time: number, eye: THREE.Vector3, ahead: THREE.Vector3): boolean {
    if (!this.air) return false;
    this.heads.place(time, eye);
    // a new round starts its clock again: nothing passes for the strikes
    const passed = Math.max(0, time - this.clockAt);
    if (time < this.clockAt) this.struckAt = -Infinity;
    this.clockAt = time;
    const swell = 0.5 - 0.5 * cos((time / SQUALL) * Math.PI * 2);
    this.due -= passed / (STRIKES[0] + (STRIKES[1] - STRIKES[0]) * swell * swell);
    const begun = this.due <= 0 && time - this.struckAt > APART;
    if (begun) {
      this.due = 0.4 + 1.2 * Math.random();
      this.begin(time, eye, ahead);
    }
    this.flicker(time);
    return begun;
  }

  /** A bolt from `time` on, seen from `eye`, out of one of the clouds, most often of one within view `ahead` (always, with `seen`: the one nearest to where the eye looks). */
  begin(time: number, eye: THREE.Vector3, ahead: THREE.Vector3, seen = false) {
    const air = this.air!;
    this.heads.place(time, eye);
    const toward = atan2(ahead.z, ahead.x);
    const clouds = this.heads.at.map((at) => {
      const [x, z] = [at.x - eye.x, at.z - eye.z];
      const turn = Math.abs(atan2(z, x) - toward);
      return { at, far: Math.sqrt(x * x + z * z), aside: Math.min(turn, 2 * Math.PI - turn) };
    });
    const near = clouds.filter(({ far }) => far > NEAREST && far < FARTHEST);
    const inView = near.filter(({ aside }) => aside < AHEAD);
    const among = inView.length && (seen || Math.random() < IN_VIEW) ? inView : near.length ? near : clouds;
    if (seen) among.sort((a, b) => a.aside - b.aside);
    const { at } = among[seen ? 0 : Math.floor(Math.random() * among.length)];
    const [turn, off] = [Math.random() * Math.PI * 2, INSIDE * Math.random()];
    // heights over the deck, which bends with the planet: a point is set to one along the line from its center
    const height = (point: THREE.Vector3) => point.distanceTo(air.center) - air.radius;
    const lift = (point: THREE.Vector3, to: number) => point.sub(air.center).setLength(air.radius + to).add(air.center);
    lift(top.set(at.x + cos(turn) * off, at.y, at.z + sin(turn) * off), height(at) + OVER_BELLY);
    if (!seen && Math.random() < SIDEWAYS) {
      const long = pick(SIDEWAYS_LONG);
      const down = Math.min(0.35 * long, height(top) - this.sea);
      lift(bottom.set(top.x + cos(turn) * long, top.y, top.z + sin(turn) * long), height(top) - down);
    } else {
      const down = pick(DOWN);
      const [aslant, way] = [0.3 * Math.random(), Math.random() * Math.PI * 2];
      const deep = Math.min(down, height(top) - this.sea);
      bottom.set(top.x + cos(way) * aslant * deep, top.y - deep, top.z + sin(way) * aslant * deep);
    }
    // where it passes the eye's height, or the end nearer to it
    const passes = THREE.MathUtils.clamp((top.y - eye.y) / Math.max(top.y - bottom.y, 1), 0, 1);
    this.strikePoint.lerpVectors(top, bottom, passes);
    this.source.copy(top);
    this.lay();
    this.struckAt = time;
    const calm = reducedMotion?.matches;
    for (let i = 0; i < STROKES; i++) this.strokes[i] = i === 0 || calm ? 0 : Math.random() * STRIKE_SECONDS;
  }

  /** Lays the bolt from `top` to `bottom`: the channel by halving it again and again, each middle strayed by its stretch's length, then branches running on ahead of it. */
  private lay() {
    const { path } = this;
    this.pieces = 0;
    const long = top.distanceTo(bottom);
    this.stray(path, CHANNEL, top, bottom, 1);
    const taken = CHANNEL * 3;
    // it comes out of its cloud by and by, and is a little fainter towards its end
    for (let i = 0; i < taken; i += 3) this.piece(path, i, Math.min(1, 0.05 + (22 * i) / taken) * (1 - 0.2 * (i / taken)));
    const branches = Array.from({ length: BRANCHES }, () => {
      const branch = new Float32Array((BRANCH + 1) * 3);
      const bright = 0.25 + 0.33 * Math.random();
      this.fork(path, Math.floor(CHANNEL * (0.06 + 0.8 * Math.random())), branch, BRANCH, long * (0.08 + 0.3 * Math.random() * Math.random()), bright);
      return { branch, bright };
    });
    const twig = new Float32Array((TWIG + 1) * 3);
    for (let k = 0; k < TWIGS; k++) {
      const { branch, bright } = branches[k % BRANCHES];
      this.fork(branch, Math.floor(BRANCH * (0.1 + 0.6 * Math.random())), twig, TWIG, long * (0.03 + 0.07 * Math.random()), 0.6 * bright);
    }
    for (const attribute of [this.from, this.to, this.thick]) attribute.needsUpdate = true;
    this.mesh.geometry.instanceCount = this.pieces;
  }

  /** A way of `count` pieces into `out`, forking off `way` at its knot `root` and running on ahead of the bolt aslant, `reach` long (units), as bright as `bright` and paling towards its end. */
  private fork(way: Float32Array, root: number, out: Float32Array, count: number, reach: number, bright: number) {
    spot.fromArray(way, root * 3);
    wayside.subVectors(bottom, top).normalize();
    const [turn, aslant] = [Math.random() * Math.PI * 2, 0.45 + 0.6 * Math.random()];
    wayside.x += cos(turn) * aslant;
    wayside.y += (Math.random() - 0.5) * 0.3;
    wayside.z += sin(turn) * aslant;
    wayside.setLength(reach).add(spot);
    this.stray(out, count, spot, wayside, 1.3);
    for (let i = 0; i < count; i++) this.piece(out, i * 3, bright * (1 - 0.8 * (i / count)));
  }

  /** A crooked way of `count` pieces from `a` to `b` into `out`. */
  private stray(out: Float32Array, count: number, a: THREE.Vector3, b: THREE.Vector3, wild: number) {
    const off = [0, 0, 0];
    const span = a.distanceTo(b);
    for (let i = 0; i <= count; i++) {
      const k = i / count;
      for (let axis = 0; axis < 3; axis++) out[i * 3 + axis] = a.getComponent(axis) + (b.getComponent(axis) - a.getComponent(axis)) * k;
    }
    // broad bends first, then ever finer kinks on them, each held at the way's ends
    for (let knots = 2, size = STRAY * wild; knots <= count; knots *= 2, size *= KEPT) {
      let last = [0, 0, 0];
      let next = [0, 0, 0];
      let knot = -1;
      for (let i = 1; i < count; i++) {
        const at = (i / count) * knots;
        while (knot < Math.floor(at)) {
          knot++;
          last = next;
          next = knot + 1 >= knots ? [0, 0, 0] : off.map(() => (Math.random() - 0.5) * size * span);
        }
        const k = at - knot;
        for (let axis = 0; axis < 3; axis++) out[i * 3 + axis] += last[axis] + (next[axis] - last[axis]) * k;
      }
    }
  }

  private piece(way: Float32Array, i: number, thick: number) {
    const n = this.pieces++;
    this.from.setXYZ(n, way[i], way[i + 1], way[i + 2]);
    this.to.setXYZ(n, way[i + 3], way[i + 4], way[i + 5]);
    this.thick.setX(n, thick);
  }

  /** The strike's strokes into the haze's flash and the bolt's light. */
  private flicker(time: number) {
    const since = time - this.struckAt;
    const flash = HAZE_UNIFORMS.hazeFlash.value;
    if (since > STRIKE_SECONDS + 1.2) {
      flash.w = 0;
      this.mesh.visible = this.image.visible = false;
      return;
    }
    let stroke = 0;
    let glow = 0;
    for (const at of this.strokes) {
      if (since < at) continue;
      stroke = Math.max(stroke, exp(-(since - at) / STROKE_LASTS));
      glow = Math.max(glow, exp(-(since - at) / GLOW_LASTS));
    }
    // where motion is to be reduced a bolt glows up once and softly
    const calm = reducedMotion?.matches ? 0.4 : 1;
    flash.set(this.source.x, this.source.y, this.source.z, stroke * FLASH_STRENGTH * calm);
    const { uniforms } = this.mesh.material;
    uniforms.strength.value = Math.max(stroke, AFTERGLOW * glow) * calm;
    uniforms.first.value = exp(-since / BRANCHES_LAST);
    this.mesh.visible = this.image.visible = true;
  }
}
