import * as THREE from 'three';
import { cos, exp, hypot, log, sin } from '../detmath';
import type { Placement, Relief } from './asteroids';
import { distanceHigh, distanceLow, type Ceiling } from './ceiling';
import { Randomizer } from '../random';
import { hazeUniforms } from '../view/haze';
import { SOIL_SHADE, SOIL_NORMAL, SOIL_UNIFORMS, type SoilKind, soilRead, soilTexture } from './soil';

/**
 * The land around a place of the campaign beyond its own near ground (Vesta's basin, Ceres's
 * crater), drawn behind everything that flies: a grid of rings and spokes round the
 * field, its rings farther apart the farther out, at the heights and in the colors the place
 * gives, lit by the sun; scenery only.
 */

/** Drawn behind all that flies (clip depth, a share of the way to the far plane), in front of the stars, which it hides. */
const BEHIND_ALL = 0.99999;

/** A material drawn behind all that flies (see BEHIND_ALL), whatever its distance. */
export function behindAll<M extends THREE.Material>(material: M, soil?: SoilKind): M {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    if (soil) {
      shader.uniforms.soilMap = { value: soilTexture(soil) };
      shader.vertexShader = shader.vertexShader.replace('void main() {', 'varying vec2 vLandAt;\nvoid main() {\n  vLandAt = position.xz;');
      shader.fragmentShader = shader.fragmentShader
        .replace('void main() {', `varying vec2 vLandAt;\n${SOIL_UNIFORMS}void main() {`)
        .replace('#include <color_fragment>', `#include <color_fragment>${soilRead('vLandAt')}\n  diffuseColor.rgb *= soilOpen;`)
        .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>${SOIL_NORMAL}`)
        .replace('#include <lights_fragment_end>', `#include <lights_fragment_end>${SOIL_SHADE}`);
    }
    shader.vertexShader = shader.vertexShader.replace('#include <project_vertex>', `#include <project_vertex>\n  gl_Position.z = gl_Position.w * ${BEHIND_ALL};`);
  };
  if (soil) material.customProgramCacheKey = () => 'land';
  return material;
}

/**
 * Clip depths of a body beyond the land (BEYOND_FROM and on, by BEYOND_SPAN): behind what is drawn
 * behind all (the land beyond a place's ground hides it), in front of the sky at infinity (see
 * atInfinity in world/starmap), which it hides.
 */
const BEYOND_FROM = 0.999992;
const BEYOND_SPAN = 0.000007;
/** Where a ring lies that crosses before its ball (see beyondAll): far enough before the bodies that rounding never mixes the two, still behind a place's farthest rock. */
const BEFORE_BALL = 0.99998;

/**
 * A material of a body beyond the land (a giant planet and its ring over a moon), drawn behind
 * all with the land in front of it, its own parts still in their order: its depth from `near` to
 * `far` (units from the camera) spread over BEYOND_SPAN, so a ring's far side goes behind its
 * planet and its near side across it. A see-through part must be drawn before the land, which
 * writes no depth (a lower renderOrder).
 *
 * A thin ring that crosses close before its planet is given the `ball` it goes round: the few steps
 * of depth between the two would tear it into blocks, so its far side is left out behind the ball by
 * the line of sight, and all that is left lies before it.
 */
export function beyondAll<M extends THREE.Material>(material: M, near: number, far: number, ball?: { at: THREE.Vector3; radius: number }): M {
  material.onBeforeCompile = (shader) => {
    hazeUniforms(shader, material);
    shader.uniforms.beyond = { value: new THREE.Vector2(near, far) };
    const depth = `gl_Position.z = gl_Position.w * (${ball ? BEFORE_BALL : BEYOND_FROM} + ${BEYOND_SPAN} * ${ball ? '0.0' : 'clamp((gl_Position.w - beyond.x) / (beyond.y - beyond.x), 0.0, 1.0)'});\n`;
    const text = 'uniform vec2 beyond;\n' + shader.vertexShader;
    const at = text.includes('#include <logdepthbuf_vertex>') ? text.indexOf('#include <logdepthbuf_vertex>') : text.lastIndexOf('}');
    shader.vertexShader = text.slice(0, at) + depth + text.slice(at);
    if (!ball) return;
    shader.uniforms.ball = { value: new THREE.Vector4(ball.at.x, ball.at.y, ball.at.z, ball.radius) };
    shader.vertexShader = 'varying vec3 vBeyond;\n' + shader.vertexShader.replace('#include <begin_vertex>', '#include <begin_vertex>\nvBeyond = (modelMatrix * vec4(position, 1.0)).xyz;');
    shader.fragmentShader = 'uniform vec4 ball;\nvarying vec3 vBeyond;\n' + shader.fragmentShader.replace('void main() {', `void main() {
      vec3 way = (vBeyond - cameraPosition) / ball.w;
      vec3 off = (cameraPosition - ball.xyz) / ball.w;
      float along = dot(way, way);
      float half_ = dot(off, way);
      float within = half_ * half_ - along * (dot(off, off) - 1.0);
      if (within > 0.0 && -half_ - sqrt(within) < along) discard;`);
  };
  return material;
}

/**
 * A cratered plain's craters (the Moon's, Mercury's): `count` bowls seeded from `seed` over a
 * square `reach` on each side of the field's middle, `from` to `to` in radius (units), none within
 * `clear` of the middle; what they add to the ground's height at (x, z): each a bowl a fifth of
 * its radius deep, a rim `rim` of its radius high round it, fading out to 1.6 radii. Its
 * `ceiling` is the most they add over a rectangle (see world/ceiling): a crater's profile rises
 * with the distance from its middle up to its rim and falls beyond, so each gives its most at the
 * rectangle's distance nearest its rim.
 */
export function craterField(seed: number, count: number, reach: number, from: number, to: number, clear: number, rim: number): ((x: number, z: number) => number) & { ceiling: Ceiling } {
  const r = new Randomizer(seed);
  const craters = Array.from({ length: count }, () => ({ x: r.range(-reach, reach), z: r.range(-reach, reach), radius: r.range(from, to) })).filter((c) => Math.sqrt(c.x * c.x + c.z * c.z) > clear + c.radius);
  const profile = (radius: number, d: number) => (d > 1.6 ? 0 : d < 1 ? radius * 0.2 * (d * d - 1) + radius * rim * d * d : radius * rim * (1 - (d - 1) / 0.6) * (1 - (d - 1) / 0.6));
  const field = (x: number, z: number) => {
    let height = 0;
    for (const crater of craters) {
      const dx = x - crater.x;
      const dz = z - crater.z;
      const d = Math.sqrt(dx * dx + dz * dz) / crater.radius;
      if (d > 1.6) continue;
      height += profile(crater.radius, d);
    }
    return height;
  };
  const ceiling: Ceiling = (x0, z0, x1, z1) => {
    let height = 0;
    for (const crater of craters) {
      const near = distanceLow(x0, z0, x1, z1, crater.x, crater.z) / crater.radius;
      const far = distanceHigh(x0, z0, x1, z1, crater.x, crater.z) / crater.radius;
      height += profile(crater.radius, Math.min(far, Math.max(near, 1)));
    }
    return height;
  };
  return Object.assign(field, { ceiling });
}

/** The highest `surface` gets over the square of `half` (sampled every 50 m), for a ground box's top. */
export function reliefTop(surface: (x: number, z: number) => number, half: THREE.Vector3): number {
  let top = -Infinity;
  for (let x = -half.x; x <= half.x; x += 1000) for (let z = -half.z; z <= half.z; z += 1000) top = Math.max(top, surface(x, z));
  return top;
}

/**
 * A moon's ground as a piece of the field: a box of half extents `half` whose top is the ground
 * `surface` gives (its `relief`, see Relief), the box's top at `top` (units, over the highest the
 * ground gets there); `placement` sets it as the piece of kind 'rack' of type `type` in the
 * yards' set. A `ceiling` of the surface (see world/ceiling) lets rays over it skip the samples
 * high above it.
 */
export function reliefPiece(surface: (x: number, z: number) => number, half: THREE.Vector3, top: number, ceiling?: Ceiling): { relief: Relief; placement: (type: number) => Placement } {
  const middle = top - half.y;
  const relief: Relief = (x, z) => surface(x, z) - middle;
  if (ceiling) relief.ceiling = (x0, z0, x1, z1) => ceiling(x0, z0, x1, z1) - middle;
  return {
    relief,
    placement: (type) => ({ kind: 'rack', type, scale: 1, position: new THREE.Vector3(0, middle, 0), orientation: new THREE.Quaternion(), solid: true, ground: true }),
  };
}

export interface Horizon {
  /** Rings from `first` out to `reach` (units), and spokes round them. */
  rings: number;
  spokes: number;
  first: number;
  reach: number;
  /** The land's height at (x, z), and its color there (written into `color`). */
  height(x: number, z: number): number;
  paint(x: number, z: number, color: THREE.Color): void;
  /** What the land's small relief is made of (see world/soil), as the ground's before it. */
  soil?: SoilKind;
}

/** Where a moon's land beyond its place's ground begins: this share of the ground's half width, so the two overlap all round the ground's rim. */
export const LAND_FROM = 0.85;

/**
 * A moon beyond its place's field ground (Phobos, Callisto, Europa, Io, Ganymede): its land from
 * LAND_FROM of the ground's half width `half` out to its horizon at `reach` (units), on 140 rings and
 * 360 spokes, at the moon's `height`, in the colors `paint` gives; a group
 * the rest of its scenery is added to.
 */
export function moonBeyond(half: number, reach: number, height: Horizon['height'], paint: Horizon['paint'], soil?: SoilKind): THREE.Group {
  return new THREE.Group().add(horizonMesh({ rings: 140, spokes: 360, first: half * LAND_FROM, reach, height, paint, soil }));
}

/**
 * The land is drawn in BANDS of rings, a draw call each, the inner one before the outer; of each
 * band only the SECTORS of spokes in the camera's view are drawn (see Band).
 */
const SECTORS = 24;
const BANDS = 2;

const toClip = new THREE.Matrix4();
const view = new THREE.Frustum();
/** The planes of the view's four sides: the land is drawn whatever its distance (see behindAll). */
const SIDES = [0, 1, 2, 3];

/**
 * A band of the land: its faces sector by sector, twice over in the index, so the sectors in view,
 * which follow one another round the field, are one stretch of it whatever sector they begin at.
 */
class Band extends THREE.Mesh {
  private readonly seen: boolean[] = new Array<boolean>(SECTORS).fill(true);

  /** `corners`: SECTORS times the corners of a body that holds the sector (see sectorCorners); `starts`: where each sector's faces begin in the index, and the index's half. */
  constructor(geometry: THREE.BufferGeometry, material: THREE.Material, private readonly corners: THREE.Vector3[][], private readonly starts: number[]) {
    super(geometry, material);
    this.frustumCulled = false;
  }

  /** Whether a sector may be in view: not all of it beyond one side of it. */
  private inView(sector: number): boolean {
    return SIDES.every((side) => this.corners[sector].some((corner) => view.planes[side].distanceToPoint(corner) >= 0));
  }

  override onBeforeRender = (_: THREE.WebGLRenderer, __: THREE.Scene, camera: THREE.Camera) => this.look(camera);

  /** Draws the sectors in view alone: all but the longest run of those out of it. */
  look(camera: THREE.Camera) {
    view.setFromProjectionMatrix(toClip.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse).multiply(this.matrixWorld));
    const { seen, starts } = this;
    for (let sector = 0; sector < SECTORS; sector++) seen[sector] = this.inView(sector);
    let [longest, end, run] = [0, 0, 0];
    for (let k = 0; k < 2 * SECTORS && run < SECTORS; k++) {
      run = seen[k % SECTORS] ? 0 : run + 1;
      if (run > longest) [longest, end] = [run, k + 1];
    }
    const first = end % SECTORS;
    const last = first + SECTORS - longest;
    const at = (sector: number) => starts[sector % SECTORS] + (sector >= SECTORS ? starts[SECTORS] : 0);
    this.geometry.setDrawRange(at(first), at(last) - at(first));
  }
}

/** The corners of a wedge that holds the land between two spokes' angles and from `inner` to `outer` off the middle, from `low` to `high`. */
function sectorCorners(from: number, to: number, inner: number, outer: number, low: number, high: number): THREE.Vector3[] {
  // the outer side stands off by what the arc bulges over its chord
  const reach = outer / cos((to - from) / 2);
  return [from, to].flatMap((angle) => [inner, reach].flatMap((out) => [low, high].map((y) => new THREE.Vector3(cos(angle) * out, y, sin(angle) * out))));
}

/** The land of `horizon` in its bands (see BANDS), drawn behind everything with what is see-through, after the sky. */
export function horizonMesh(horizon: Horizon): THREE.Group {
  const { rings, spokes } = horizon;
  const positions = new Float32Array((rings + 1) * spokes * 3);
  const colors = new Float32Array((rings + 1) * spokes * 3);
  const color = new THREE.Color();
  for (let ring = 0; ring <= rings; ring++) {
    // geometric spacing, the rings farther apart the farther out
    const out = horizon.first * exp((ring / rings) * log(horizon.reach / horizon.first));
    for (let spoke = 0; spoke < spokes; spoke++) {
      const angle = (spoke / spokes) * Math.PI * 2;
      const x = cos(angle) * out;
      const z = sin(angle) * out;
      const k = (ring * spokes + spoke) * 3;
      positions.set([x, horizon.height(x, z), z], k);
      horizon.paint(x, z, color);
      color.toArray(colors, k);
    }
  }
  // wound so each face looks up, away from the body
  const quads = (index: number[], ring: number, spoke: number) => {
    const a = ring * spokes + spoke;
    const b = ring * spokes + ((spoke + 1) % spokes);
    index.push(a, b, a + spokes, b, b + spokes, a + spokes);
  };
  const whole: number[] = [];
  for (let ring = 0; ring < rings; ring++) for (let spoke = 0; spoke < spokes; spoke++) quads(whole, ring, spoke);
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
  geometry.setIndex(whole);
  geometry.computeVertexNormals();
  const material = behindAll(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.95, metalness: 0, transparent: true, depthWrite: false }), horizon.soil ?? 'dust');
  const group = new THREE.Group();
  const spokeAt = (sector: number) => Math.round((sector * spokes) / SECTORS);
  const outAt = (ring: number) => hypot(positions[ring * spokes * 3], positions[ring * spokes * 3 + 2]);
  for (let band = 0; band < BANDS; band++) {
    const [ringFrom, ringTo] = [Math.round((band * rings) / BANDS), Math.round(((band + 1) * rings) / BANDS)];
    const index: number[] = [];
    const starts = [0];
    const corners: THREE.Vector3[][] = [];
    for (let sector = 0; sector < SECTORS; sector++) {
      let [low, high] = [Infinity, -Infinity];
      for (let ring = ringFrom; ring < ringTo; ring++) for (let spoke = spokeAt(sector); spoke < spokeAt(sector + 1); spoke++) quads(index, ring, spoke);
      for (let i = starts[sector]; i < index.length; i++) {
        low = Math.min(low, positions[index[i] * 3 + 1]);
        high = Math.max(high, positions[index[i] * 3 + 1]);
      }
      starts.push(index.length);
      const turn = (Math.PI * 2) / spokes;
      corners.push(sectorCorners(spokeAt(sector) * turn, spokeAt(sector + 1) * turn, outAt(ringFrom), outAt(ringTo), low, high));
    }
    const piece = new THREE.BufferGeometry();
    for (const name of ['position', 'color', 'normal']) piece.setAttribute(name, geometry.getAttribute(name));
    piece.setIndex(index.concat(index));
    const surface = new Band(piece, material, corners, starts);
    // the outer band after the inner one, as one mesh draws its rings
    surface.renderOrder = -2 + band * 0.1;
    surface.userData.shadowless = true;
    group.add(surface);
  }
  return group;
}
