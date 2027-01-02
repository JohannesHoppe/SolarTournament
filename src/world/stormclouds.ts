import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { FLASH_COLOR, hazeUniforms } from '../view/haze';
import type { Air } from './air';

/**
 * The clouds of an arena's air as real volumes: thunderheads towering kilometers high out of the
 * haze, through the deck and into an anvil (every bolt of world/lightning comes out of one, which
 * flares up from within), and, where no sea or ground lies under the air, a floor of billows far
 * below. Each line of sight is followed through them step by step: how thick the cloud is there
 * (a broad shape eaten into by a noise of heaped cells, its edges frayed by a finer one), how much
 * of the light from above still reaches that point through the cloud over it, and what the haze
 * lets through on the way to the eye. That is drawn into a picture of its own at a share of the
 * resolution (see setDetail), over whatever else is soft and far in that sky (see behind), and laid over the scene. Looks only: whatever is nearer than
 * BEFORE is always drawn before them, and they thin out round the eye, so no ship hides in one.
 */
export const HEADS = 5;
/** The clouds hang in a box so wide (units, 17 km) that wraps around the eye and drifts with the wind. */
const HEADS_BOX = 340000;
/** Half a cloud's width and its height over its belly (units, 2.1 km and 2.2 km), each cloud 0.75 to 1.2 times that. */
const HEAD_WIDE = 42000;
const HEAD_HIGH = 44000;
/** How high their bellies hang about the deck (units): over a sea high over it, else at any depth ships fly in. */
const BELLY_OVER_SEA = [-3600, -2700] as const;
const BELLY = [-7000, -2700] as const;
/** How fast they drift (units/s, 8 m/s). */
const HEAD_DRIFT = 160;
/** The floor's top is the first of FLOORS below the eye (units under the deck, 800 m and 2.4 km), FLOOR_THICK its billows' height (700 m); it comes and goes over FLOOR_FADE of the eye's height, so a ship diving to it meets the next one instead of a wall. */
const FLOORS = [16000, 48000];
const FLOOR_THICK = 14000;
const FLOOR_FADE = 7000;
/** Where a deck closes that hides nothing: under every cloud (units). */
const OPEN = -1e9;
/** Over how deep a dive through a closed deck the floor comes into view (units, 75 m). */
const DIVE_FADE = 1500;
/** What is nearer to the eye than this is drawn before every cloud (units, 2 km). */
const BEFORE = 40000;
/** On each tier of the picture's quality: the clouds' share of its resolution, the steps through a tower and through the floor, and every how many frames they are drawn anew: between them the last picture turns with the eye. */
const DETAIL = [
  { share: 0.5, tower: 72, floor: 44, every: 1 },
  { share: 0.34, tower: 44, floor: 30, every: 1 },
  { share: 0.2, tower: 20, floor: 14, every: 2 },
];
/** The noise's texels along each side. */
const NOISE = 64;

/** How far each texel lies from the nearest of a point in each of `cells`³ cells, 1 at a point and 0 a cell away, tiling. */
function heaps(cells: number, seed: number): Float32Array {
  const r = new Randomizer(seed);
  const points = Float32Array.from({ length: cells * cells * cells * 3 }, () => r.nextFloat());
  const out = new Float32Array(NOISE * NOISE * NOISE);
  const scale = cells / NOISE;
  let o = 0;
  for (let z = 0; z < NOISE; z++) {
    for (let y = 0; y < NOISE; y++) {
      for (let x = 0; x < NOISE; x++) {
        const [px, py, pz] = [x * scale, y * scale, z * scale];
        const [cx, cy, cz] = [Math.floor(px), Math.floor(py), Math.floor(pz)];
        let least = 1;
        for (let k = -1; k <= 1; k++) {
          for (let j = -1; j <= 1; j++) {
            for (let i = -1; i <= 1; i++) {
              const at = 3 * (((cz + k + cells) % cells) * cells * cells + ((cy + j + cells) % cells) * cells + ((cx + i + cells) % cells));
              const dx = cx + i + points[at] - px;
              const dy = cy + j + points[at + 1] - py;
              const dz = cz + k + points[at + 2] - pz;
              least = Math.min(least, dx * dx + dy * dy + dz * dz);
            }
          }
        }
        out[o++] = 1 - Math.sqrt(least);
      }
    }
  }
  return out;
}

/** Stretches a noise over 0..1. */
function stretched(values: Float32Array): Float32Array {
  let [low, high] = [Infinity, -Infinity];
  for (const value of values) {
    low = Math.min(low, value);
    high = Math.max(high, value);
  }
  return values.map((value) => (value - low) / (high - low));
}

let noise: THREE.Data3DTexture | null = null;
/** The clouds' noise, made with the first air shown: red the broad heaps, green the fine ones. */
export function cloudVolume(): THREE.Data3DTexture {
  if (noise) return noise;
  const [broad, middle, fine] = [heaps(4, 71), heaps(8, 72), heaps(16, 73)];
  const large = stretched(broad.map((value, i) => 0.6 * value + 0.27 * middle[i] + 0.13 * fine[i]));
  const small = stretched(middle.map((value, i) => 0.62 * value + 0.38 * fine[i]));
  const data = new Uint8Array(large.length * 2);
  large.forEach((value, i) => {
    data[2 * i] = Math.round(255 * value);
    data[2 * i + 1] = Math.round(255 * small[i]);
  });
  noise = new THREE.Data3DTexture(data, NOISE, NOISE, NOISE);
  noise.format = THREE.RGFormat;
  noise.minFilter = noise.magFilter = THREE.LinearFilter;
  noise.wrapS = noise.wrapT = noise.wrapR = THREE.RepeatWrapping;
  noise.unpackAlignment = 1;
  noise.needsUpdate = true;
  return noise;
}

/** The line of sight through each pixel; for a sea's picture that of the eye mirrored in its surface. */
const vertex = /* glsl */ `
  uniform vec3 eye;
  uniform float mirror;
  uniform float surface;
  varying vec3 vRay;
  varying vec3 vFrom;
  #include <fog_pars_vertex>
  void main() {
    vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
    vRay = transpose(mat3(viewMatrix)) * (far.xyz / far.w);
    vFrom = eye;
    if (mirror > 0.5) {
      vRay.y = -vRay.y;
      vFrom.y = 2.0 * surface - eye.y;
    }
    vec4 mvPosition = vec4(0.0, 0.0, -1.0, 1.0);
    gl_Position = vec4(position.xy, 0.0, 1.0);
    #include <fog_vertex>
  }
`;
const fragment = /* glsl */ `
  precision highp sampler3D;
  uniform sampler3D volume;
  uniform vec4 heads[${HEADS}];
  uniform vec3 glow;
  uniform vec2 wind;
  uniform float level;
  uniform float flooring;
  uniform float shut;
  uniform int towerSteps;
  uniform int floorSteps;
  varying vec3 vRay;
  varying vec3 vFrom;
  #include <fog_pars_fragment>

  float remap(float value, float low) { return clamp((value - low) / (1.0 - low), 0.0, 1.0); }

  // how thick a tower is at a point: at is from the middle of its belly, in its own size
  float tower(vec3 at, vec3 place, float seed, bool fine) {
    vec3 q = at / vec3(${HEAD_WIDE.toFixed(1)}, ${HEAD_HIGH.toFixed(1)}, ${HEAD_WIDE.toFixed(1)});
    if (q.y < 0.0 || q.y > 1.08) return 0.0;
    // it leans with the wind, broad at its foot, narrower in its tower, spread out in its anvil
    q.x -= 0.28 * q.y * q.y;
    float reach = mix(0.9, 0.68, smoothstep(0.02, 0.55, q.y)) + 0.42 * smoothstep(0.66, 0.95, q.y);
    vec3 where = place + seed * 79190.0;
    // no two stand alike: whole towers bulge out of it and gaps run into it
    float body = (1.0 - length(q.xz * vec2(1.0, 1.2)) / reach + 1.1 * (texture(volume, where / 130000.0).r - 0.55) + 0.75 * (texture(volume, where / 37000.0 + 0.61).r - 0.5)) * 1.7;
    body = min(body, (1.08 - q.y) * 5.0);
    if (body <= 0.0) return 0.0;
    float shape = texture(volume, where / 58000.0).r;
    shape = 0.65 * shape + 0.35 * texture(volume, where / 21000.0 + 0.37).r;
    // the belly is flat and dark, its edge ragged
    float dense = remap(min(body, 1.0), 1.0 - shape) * smoothstep(0.0, 0.08, q.y + 0.16 * (shape - 0.6));
    if (fine && dense > 0.0) {
      float frayed = texture(volume, where / 9000.0).g;
      dense = remap(dense, 0.42 * (q.y < 0.25 ? frayed : 1.0 - frayed) * (1.0 - dense));
    }
    return dense;
  }

  // how thick the floor is at a point
  float billow(vec3 p, float t, bool fine) {
    float high = (p.y - level) / ${FLOOR_THICK.toFixed(1)} + 1.0;
    if (high < 0.0) return 1.0;
    vec3 where = vec3(p.x - wind.x, p.y * 1.6, p.z - wind.y);
    // broad swells and hollows, heaped with towers
    float swell = texture(volume, vec3(where.xz / 190000.0, 0.3)).r;
    float shape = 0.62 * texture(volume, where / 52000.0).r + 0.38 * mix(texture(volume, where / 19000.0 + 0.21).r, 0.5, smoothstep(90000.0, 220000.0, t));
    float dense = remap(clamp((0.42 + 1.0 * swell - high) * 2.0, 0.0, 1.0), 1.0 - shape);
    if (fine && dense > 0.0) dense = remap(dense, 0.4 * (1.0 - smoothstep(30000.0, 110000.0, t)) * (1.0 - texture(volume, where / 8000.0).g) * (1.0 - dense));
    // closed underneath: between the billows one looks into dark hollows, never through
    return max(dense, (1.0 - smoothstep(0.12, 0.4, high + 0.3 * (shape - 0.5))));
  }

  // the light at a point of a cloud: from above and from the low sun through "over" of cloud, from all round the deeper haze, and a strike's from within
  vec3 lit(vec3 p, float over, float high, float dense, float toSun) {
    #ifdef USE_FOG
      // light that was scattered often goes farther through a cloud than light that comes straight
      float through = 0.72 * exp(-1.6 * over) + 0.22 * exp(-0.5 * over) + 0.06 * exp(-0.12 * over);
      vec3 pale = mix(glow, vec3(dot(glow, vec3(0.3, 0.5, 0.2))), 0.45);
      // a cloud is of its air's own stuff: whatever lights it comes back in the air's color
      vec3 own = hazeDeck / max(max(hazeDeck.r, hazeDeck.g), max(hazeDeck.b, 0.0001));
      pale *= mix(vec3(1.0), own, 0.8);
      vec3 light = (hazeDeck * (0.6 + 1.3 * toSun) + pale * 3.4) * through * (0.12 + 0.88 * smoothstep(0.1, 0.85, high));
      light += hazeDeep * (0.12 + 0.3 * high) + hazeDeck * 0.04 * high;
      // the bellies take what the bright deck or the lit sea under them throws back, their heaps and hollows told apart by it
      light += hazeDeck * 0.13 * (1.0 - smoothstep(0.0, 0.6, high)) * exp(-0.9 * dense);
      // thin edges hold less light than the heaps behind them
      light *= 0.55 + 0.45 * smoothstep(0.0, 0.35, dense);
      vec3 off = p - hazeFlash.xyz;
      off.y *= 0.8;
      float away = length(off);
      light += vec3(${FLASH_COLOR.r.toFixed(3)}, ${FLASH_COLOR.g.toFixed(3)}, ${FLASH_COLOR.b.toFixed(3)}) * mix(vec3(1.0), own, 0.7 * smoothstep(1500.0, 9000.0, away)) * hazeFlash.w * (26.0 * exp(-away / 3600.0) + 1.8 * exp(-away / 13000.0)) * (1.15 - 0.6 * dense);
      return light;
    #else
      return vec3(0.02);
    #endif
  }

  void main() {
    vec3 ray = normalize(vRay);
    // four neighbors step in turn, and are laid over the scene together (see laid): a finer step without a grain
    vec2 pair = mod(floor(gl_FragCoord.xy), 2.0);
    float jitter = 0.125 + 0.25 * mod(3.0 * pair.x + 2.0 * pair.y - 4.0 * pair.x * pair.y + 4.0, 4.0);
    vec3 sum = vec3(0.0);
    float clear = 1.0;
    float where = 0.0;
    float weight = 0.0;
    vec3 sunward = vec3(0.0, 1.0, 0.0);
    #ifdef USE_FOG
      sunward = normalize(vec3(hazeSun.x, 0.9, hazeSun.z));
    #endif
    float toSun = pow(0.5 + 0.5 * dot(ray, normalize(vec3(sunward.x, 0.15, sunward.z))), 4.0);
    // the towers, the nearest first
    for (int k = 0; k < ${HEADS}; k++) {
      if (clear < 0.03) break;
      float size = heads[k].w;
      vec3 from = (vFrom - heads[k].xyz) / size;
      vec3 low = (vec3(${(-1.3 * HEAD_WIDE).toFixed(1)}, 0.0, ${(-1.3 * HEAD_WIDE).toFixed(1)}) - from) / ray;
      vec3 high = (vec3(${(1.5 * HEAD_WIDE).toFixed(1)}, ${(1.08 * HEAD_HIGH).toFixed(1)}, ${(1.3 * HEAD_WIDE).toFixed(1)}) - from) / ray;
      vec3 enter = min(low, high);
      vec3 leave = max(low, high);
      float start = max(max(enter.x, enter.y), max(enter.z, 0.0));
      float stop = min(leave.x, min(leave.y, leave.z));
      if (stop <= start) continue;
      float pace = 1.6 * (stop - start) / float(towerSteps);
      float t = start + pace * jitter;
      bool inside = false;
      for (int i = 0; i < towerSteps && t < stop; i++) {
        vec3 at = from + ray * t;
        // seen from over a closed deck, a tower's foot is lost in it
        float dense = tower(at, at, heads[k].w, true) * smoothstep(3000.0, 15000.0, t * size) * smoothstep(shut - 2500.0, shut + 3500.0, vFrom.y + ray.y * t * size);
        if (dense > 0.002 && !inside) {
          // back to where the cloud begins, and on in shorter steps
          inside = true;
          t -= 0.5 * pace;
          continue;
        }
        inside = dense > 0.002;
        float stride = inside ? 0.45 * pace : pace;
        if (inside) {
          float over = tower(at + sunward * 1800.0, at + sunward * 1800.0, heads[k].w, false) * 2.6 + tower(at + sunward * 6500.0, at + sunward * 6500.0, heads[k].w, false) * 5.0;
          float held = 1.0 - exp(-dense * stride * 0.0022);
          sum += clear * held * lit(vFrom + ray * t * size, over, at.y / ${HEAD_HIGH.toFixed(1)}, dense, toSun);
          where += clear * held * t * size;
          weight += clear * held;
          clear *= 1.0 - held;
          if (clear < 0.03) break;
        }
        t += stride;
      }
    }
    // the floor, in steps that grow with the way
    float down = (level + ${(0.3 * FLOOR_THICK).toFixed(1)} - vFrom.y) / min(ray.y, -0.0001);
    if (flooring > 0.0 && ray.y < -0.004 && clear > 0.03 && down < 420000.0) {
      float t = max(down, 0.0);
      float pace = max(420.0, 0.012 * t);
      t += pace * jitter;
      float show = flooring * (1.0 - smoothstep(220000.0, 420000.0, down));
      for (int i = 0; i < floorSteps; i++) {
        vec3 p = vFrom + ray * t;
        float dense = billow(p, t, true);
        if (dense > 0.002) {
          float over = billow(p + sunward * 1300.0, t, false) * 1.8 + billow(p + sunward * 4200.0, t, false) * 2.6;
          float held = (1.0 - exp(-dense * pace * 0.0014)) * show;
          sum += clear * held * lit(p, over, clamp((p.y - level) / ${FLOOR_THICK.toFixed(1)} + 0.75, 0.0, 1.0) * 0.6, dense, toSun);
          where += clear * held * t;
          weight += clear * held;
          clear *= 1.0 - held;
          if (clear < 0.03) break;
        }
        t += pace;
        pace *= 1.03;
      }
      // whatever the steps left open is the dark between the billows
      float rest = clear * show;
      sum += rest * lit(vFrom + ray * t, 9.0, 0.0, 1.0, toSun);
      where += rest * t;
      weight += rest;
      clear -= rest;
    }
    #ifdef USE_FOG
      if (weight > 0.0) {
        vec4 hazed = hazeAlong(vFrom, vFrom + ray * where / weight);
        // the haze takes less of them than of a ship: they are the sky's own (see VEIL_THROUGH in world/veils)
        float kept = pow(hazed.a, 0.35);
        sum = sum * kept + hazed.rgb * weight * (1.0 - kept) / max(1.0 - hazed.a, 0.001);
      }
    #endif
    // what the clouds add, and how much they let through of what lies behind them
    gl_FragColor = vec4(sum, clear);
  }
`;
/** Lays the clouds' picture over the scene, each pixel from the few around it, so the steps leave no grain. */
const laid = {
  vertex: /* glsl */ `
    uniform mat4 drawn;
    varying vec3 vIn;
    void main() {
      // where this line of sight lay in the picture when it was drawn (see draw)
      vec4 far = inverse(projectionMatrix) * vec4(position.xy, 1.0, 1.0);
      vIn = (drawn * vec4(transpose(mat3(viewMatrix)) * (far.xyz / far.w), 0.0)).xyw;
      vec4 before = projectionMatrix * vec4(0.0, 0.0, ${(-BEFORE).toFixed(1)}, 1.0);
      gl_Position = vec4(position.xy, before.z / before.w, 1.0);
    }
  `,
  fragment: /* glsl */ `
    uniform sampler2D clouds;
    varying vec3 vIn;
    void main() {
      vec2 vUv = 0.5 + 0.5 * vIn.xy / vIn.z;
      vec2 texel = 0.5 / vec2(textureSize(clouds, 0));
      gl_FragColor = 0.25 * (texture2D(clouds, vUv + texel) + texture2D(clouds, vUv + texel * vec2(-1.0, 1.0)) + texture2D(clouds, vUv + texel * vec2(-1.0, -1.0)) + texture2D(clouds, vUv + texel * vec2(1.0, -1.0)));
    }
  `,
};

const mod = (a: number, n: number) => ((a % n) + n) % n;
const turned = new THREE.Matrix4();
const clearColor = new THREE.Color();

/** Whether the view was cut to another since: turned by more than any ship turns in a frame (some 8°). */
const cutAway = ({ elements: a }: THREE.Matrix4, { elements: b }: THREE.Matrix4) => a[3] * b[3] + a[7] * b[7] + a[11] * b[11] < 0.99;

export class StormClouds {
  /** The clouds as laid over the scene, and as a sea shows them (see mirrorVeils in world/veils). */
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  readonly image: THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;
  /** Each tower's place: the middle of its belly. */
  readonly at = Array.from({ length: HEADS }, () => new THREE.Vector3());
  /** The towers as they are drawn, the nearest first: place and size. */
  private readonly near = Array.from({ length: HEADS }, () => new THREE.Vector4());
  private readonly seeds: { x: number; z: number; high: number; size: number }[] = [];
  private readonly inner = new THREE.Scene();
  private readonly uniforms;
  private target: THREE.WebGLRenderTarget | null = null;
  private detail: (typeof DETAIL)[number] = DETAIL[0];
  /** Frames since the picture was drawn, and the turn and the lens it was drawn with. */
  private since = Infinity;
  private readonly drawn = new THREE.Matrix4();
  private deck = 0;
  private readonly center = new THREE.Vector3();
  private radius = 0;
  private belly: readonly [number, number] = BELLY;
  private floored = false;
  private closed = false;
  private readonly motion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1;

  /** `glow`: the light of the curtains over them (see Veils.light); `surface`: the height of the sea that shows their image. */
  constructor(glow = new THREE.Color(0, 0, 0), surface: THREE.IUniform<number> = { value: 0 }) {
    const r = new Randomizer(40771);
    for (let k = 0; k < HEADS; k++) {
      // spread over the box as sunflower seeds are
      const out = 0.14 + 0.32 * Math.sqrt((k + 0.5) / HEADS);
      this.seeds.push({ x: 0.5 + out * cos(k * 2.4 + 1), z: 0.5 + out * sin(k * 2.4 + 1), high: r.nextFloat(), size: r.range(0.75, 1.2) });
    }
    this.uniforms = {
      volume: { value: null as THREE.Data3DTexture | null },
      heads: { value: this.near },
      eye: { value: new THREE.Vector3() },
      glow: { value: glow },
      wind: { value: new THREE.Vector2() },
      level: { value: 0 },
      flooring: { value: 0 },
      shut: { value: OPEN },
      towerSteps: { value: DETAIL[0].tower },
      floorSteps: { value: DETAIL[0].floor },
      surface,
    };
    const plane = new THREE.BufferGeometry();
    plane.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 3, -1, 0, -1, 3, 0], 3));
    const over = { transparent: true, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.SrcAlphaFactor, blendSrcAlpha: THREE.ZeroFactor, blendDstAlpha: THREE.OneFactor } as const;
    const marched = (mirror: number) => {
      const made = new THREE.ShaderMaterial({ vertexShader: vertex, fragmentShader: fragment, depthTest: false, fog: true, ...over, ...(mirror ? {} : { blendDstAlpha: THREE.SrcAlphaFactor }) });
      made.uniforms = { ...this.uniforms, mirror: { value: mirror } };
      made.onBeforeCompile = (shader) => hazeUniforms(shader, made);
      const mesh = new THREE.Mesh(plane, made);
      mesh.frustumCulled = false;
      return mesh;
    };
    const clouds = marched(0);
    clouds.renderOrder = 2;
    this.inner.add(clouds);
    this.image = marched(1);
    this.mesh = new THREE.Mesh(plane, new THREE.ShaderMaterial({ uniforms: { clouds: { value: null }, drawn: { value: this.drawn } }, vertexShader: laid.vertex, fragmentShader: laid.fragment, ...over }));
    this.mesh.frustumCulled = false;
    // over the curtains of light, which they stand dark against, and under the bolts
    this.mesh.renderOrder = this.image.renderOrder = 1.5;
    this.mesh.visible = this.image.visible = false;
  }

  /** Puts something soft and far behind the clouds into their picture (the curtains of light): blended by adding, its alpha left alone. */
  behind(...objects: THREE.Object3D[]) {
    this.inner.add(...objects);
  }

  /** Draws the clouds into their own picture, before the scene that lays it over itself; `wide` and `high`: that scene's (px). */
  draw(renderer: THREE.WebGLRenderer, scene: THREE.Scene, camera: THREE.PerspectiveCamera, wide: number, high: number) {
    if (!this.mesh.visible) return;
    const { share, every } = this.detail;
    [wide, high] = [Math.max(1, Math.ceil(wide * share)), Math.max(1, Math.ceil(high * share))];
    this.target ??= new THREE.WebGLRenderTarget(wide, high, { type: THREE.HalfFloatType, depthBuffer: false });
    const resized = this.target.width !== wide || this.target.height !== high;
    if (resized) this.target.setSize(wide, high);
    turned.copy(camera.matrixWorldInverse).setPosition(0, 0, 0).premultiply(camera.projectionMatrix);
    if (++this.since < every && !resized && !cutAway(turned, this.drawn)) return;
    this.since = 0;
    this.drawn.copy(turned);
    this.inner.fog = scene.fog;
    const before = renderer.getRenderTarget();
    const shadows = renderer.shadowMap.autoUpdate;
    const alpha = renderer.getClearAlpha();
    renderer.getClearColor(clearColor);
    renderer.shadowMap.autoUpdate = false;
    renderer.setClearColor(0x000000, 1);
    renderer.setRenderTarget(this.target);
    renderer.clear();
    renderer.render(this.inner, camera);
    renderer.setRenderTarget(before);
    renderer.setClearColor(clearColor, alpha);
    renderer.shadowMap.autoUpdate = shadows;
    this.mesh.material.uniforms.clouds.value = this.target.texture;
  }

  /** The clouds of an arena's air, or none; `sea`: whether a sea lies under it, and so no floor of cloud; `closed`: whether its deck hides what lies under it from an eye over it. */
  setAir(air: Air | null, sea: boolean, closed = false) {
    this.mesh.visible = this.image.visible = air !== null;
    if (!air) return;
    this.uniforms.volume.value = cloudVolume();
    this.deck = air.center.y + air.radius;
    this.center.copy(air.center);
    this.radius = air.radius;
    this.belly = sea ? BELLY_OVER_SEA : BELLY;
    this.floored = !sea;
    this.closed = closed;
  }

  /** Coarser and in fewer steps on the picture's cheaper tiers. */
  setDetail(tier: number) {
    const detail = DETAIL[tier];
    this.detail = detail;
    this.since = Infinity;
    this.uniforms.towerSteps.value = detail.tower;
    this.uniforms.floorSteps.value = detail.floor;
  }

  /** Where they hang at field time `time` round `eye`. */
  place(time: number, eye: THREE.Vector3) {
    const drift = time * this.motion * HEAD_DRIFT;
    this.seeds.forEach(({ x, z, high, size }, k) => {
      const wrap = (seed: number, wind: number, middle: number) => middle + mod(seed * HEADS_BOX + wind - middle, HEADS_BOX) - HEADS_BOX / 2;
      const [ax, az] = [wrap(x, drift, eye.x), wrap(z, drift * 0.4, eye.z)];
      // they follow the planet's curve, as the deck does
      const out = this.radius + this.belly[0] + (this.belly[1] - this.belly[0]) * high;
      const [dx, dz] = [ax - this.center.x, az - this.center.z];
      const at = this.at[k].set(ax, this.center.y + Math.sqrt(Math.max(out * out - dx * dx - dz * dz, 0)), az);
      this.near[k].set(at.x, at.y, at.z, size);
    });
    const far = (head: THREE.Vector4) => (head.x - eye.x) * (head.x - eye.x) + (head.z - eye.z) * (head.z - eye.z);
    this.near.sort((a, b) => far(a) - far(b));
    const { uniforms } = this;
    uniforms.eye.value.copy(eye);
    uniforms.wind.value.set(drift, drift * 0.4);
    const deep = this.deck - eye.y;
    const k = FLOORS.findIndex((under) => deep < under - FLOOR_FADE / 4);
    uniforms.level.value = this.deck - (FLOORS[k] ?? 0);
    const coming = k > 0 ? (deep - FLOORS[k - 1] + FLOOR_FADE / 4) / FLOOR_FADE : 1;
    const going = k < 0 ? 0 : (FLOORS[k] - FLOOR_FADE / 4 - deep) / FLOOR_FADE;
    // from over a closed deck neither the floor nor the towers' feet are seen: they come as the eye goes down through it
    const under = this.closed ? deep / DIVE_FADE : 1;
    uniforms.shut.value = under < 0 ? this.deck : OPEN;
    uniforms.flooring.value = this.floored ? THREE.MathUtils.clamp(Math.min(coming, going, under), 0, 1) : 0;
  }
}
