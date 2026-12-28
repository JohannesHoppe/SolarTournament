import * as THREE from 'three';
import { Randomizer } from '../random';
import { Noise } from './noise';
import { cubeDirection, cubeTexel } from './celestial';
import { groundPhoto } from './groundphoto';
import { SOIL_STEEPEST, soilTexture } from './soil';
import { tangentDirections } from './surface';
import { impostorGeometry, impostorMaterial, impostorViews, IMPOSTOR_VIEWS, type ImpostorLook } from '../view/impostor';
import { hazeUniforms } from '../view/haze';
import { heldGlint } from '../view/skylight';
import { hypot, pow } from '../detmath';
import { mergeVertices } from '../detthree';

/** Fixed seed: every client builds the same rock shapes, so their measured surfaces match (see world/surface). */
const ROCK_SEED = 2584;
export const ROCK_COUNT = 16;
/** Edge subdivisions of the base icosahedron a rock's surface is measured from (20 · 33² ≈ 22 000 triangles): never drawn, built once per shape and kept only for Surface (see world/asteroids, world/surface), so collisions stay identical however light the drawn mesh is. */
export const DETAIL = 32;
/** Subdivisions of the mesh drawn up close (20 · 10² = 2000 triangles): the fine relief (crags, craters, grooves, cracks) lives in a baked relief map (see reliefMap), not in the mesh, so this stays low. */
export const NEAR_DETAIL = 9;
/** Subdivisions of the mesh drawn afar, where even the coarse shape barely shows (20 · 5² = 500 triangles). */
export const FAR_DETAIL = 4;
/** Subdivisions for a coarse field built quickly (e.g. in tests): 20 · 7² ≈ 1000 triangles each. */
export const DISTANT_DETAIL = 6;
/** Mean radius of a template in world units (40 to 55 m); the field scales it by 2.5 to 7. */
const MIN_RADIUS = 800;
const MAX_RADIUS = 1100;

interface Composition {
  /** The weathered surface's color (linear RGB). */
  color: [number, number, number];
  /** The tint of freshly exposed material (crater floors, young ejecta), multiplied onto the color where the surface is fresh: space weathering reddens and darkens a surface over time, so fresh rock shows paler and bluer. */
  fresh: [number, number, number];
  roughness: number;
  metalness: number;
}

/**
 * Carbon-rich, stony, iron-bearing and metallic rocks, as in the real asteroid belt, each throwing
 * back about the share of the light it does out there (5 to 20 %). A metallic one lies under the
 * dust of its own impacts: grey and dull, never bare metal, whose flat faces would mirror a low sun.
 */
const COMPOSITIONS: Composition[] = [
  { color: [0.09, 0.085, 0.08], fresh: [0.96, 1, 1.08], roughness: 0.95, metalness: 0 },
  { color: [0.2, 0.17, 0.14], fresh: [0.88, 0.98, 1.16], roughness: 0.92, metalness: 0 },
  { color: [0.21, 0.135, 0.095], fresh: [0.82, 0.98, 1.2], roughness: 0.9, metalness: 0.05 },
  { color: [0.165, 0.16, 0.16], fresh: [1.04, 1.02, 1], roughness: 0.86, metalness: 0.12 },
];

export { Noise };

export interface Crater {
  center: THREE.Vector3;
  /** Rim radius as chord length on the unit sphere. */
  width: number;
  depth: number;
}

/** Height of a bowl-shaped crater with a raised rim at a point of the unit sphere. */
function craterHeight(direction: THREE.Vector3, crater: Crater): number {
  const t = direction.distanceTo(crater.center) / crater.width;
  if (t >= 1.5) return 0;
  if (t < 1) return crater.depth * (t * t - 1) + crater.depth * 0.25 * t * t * t * t;
  const rim = (1.5 - t) / 0.5;
  return crater.depth * 0.25 * rim * rim;
}

/**
 * A face a rock or a chunk of ice broke along: whatever broke off something larger is bounded by
 * them, never round. The surface ends at the plane `cut` from the center along `normal`
 * (template units); a face that broke in two steps lies `ledge` deeper beyond a line across it
 * (`side`, `at`, shares of the mean semi-axis).
 */
export interface Facet {
  normal: THREE.Vector3;
  cut: number;
  side: THREE.Vector3;
  at: number;
  ledge: number;
  /** How dark or bright the face weathered (a factor on the shade). */
  tone: number;
}

/** How many faces a shape has, and how far from the center they lie (shares of the ellipsoid's reach along their normals): deep enough to meet in edges nearly everywhere, with a worn round between them here and there. */
const FACETS = [10, 14] as const;
const FACET_CUT = [0.62, 0.86] as const;
/** How much deeper a stepped face's second level lies (shares of the mean semi-axis), and how steeply it steps there. */
const LEDGE = [0.05, 0.13] as const;
const LEDGE_RUN = 0.05;
/** How rough a face is: broad waves (shares of its distance), and the sharper ridges on them. */
const FACE_WAVES = 0.05;
const FACE_RIDGES = 0.022;

/** Everything a rock shape is built from, drawn once from its seed (see rockRecipe) and shared by every detail level, the relief map and the impostor atlas alike. */
export interface RockRecipe {
  noiseSeed: number;
  composition: Composition;
  axes: THREE.Vector3;
  roughness: number;
  frequency: number;
  ridged: boolean;
  craters: Crater[];
  facets: Facet[];
  /** The ellipsoid's mean semi-axis (template units). */
  meanAxis: number;
}

/** The faces of a shape (see Facet), spread over all its sides: each the one of a few drawn that lies farthest from those before it. */
function rockFacets(index: number, axes: THREE.Vector3, meanAxis: number): Facet[] {
  const r = new Randomizer(ROCK_SEED * 4733 + index * 3571 + 9);
  const drawn = () => new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize();
  const facets: Facet[] = [];
  const count = FACETS[0] + (r.nextInt() % (FACETS[1] - FACETS[0] + 1));
  while (facets.length < count) {
    let normal = drawn();
    let apart = -1;
    for (let k = 0; k < 5; k++) {
      const candidate = drawn();
      let nearest = 2;
      for (const facet of facets) nearest = Math.min(nearest, 1 - candidate.dot(facet.normal));
      if (nearest <= apart) continue;
      apart = nearest;
      normal = candidate;
    }
    const reach = hypot(axes.x * normal.x, axes.y * normal.y, axes.z * normal.z);
    const side = drawn();
    side.addScaledVector(normal, -side.dot(normal)).normalize();
    const stepped = r.nextFloat() < 0.6;
    facets.push({ normal, cut: reach * r.range(...FACET_CUT), side, at: r.range(-0.3, 0.3), ledge: (stepped ? r.range(...LEDGE) : 0) * meanAxis, tone: r.range(0.82, 1.2) });
  }
  return facets;
}

const recipes = new Map<number, RockRecipe>();

/** The fixed recipe of a rock shape (its composition, proportions, roughness and craters), the same on every call and every browser. */
export function rockRecipe(index: number): RockRecipe {
  let recipe = recipes.get(index);
  if (recipe) return recipe;
  const r = new Randomizer(ROCK_SEED * 7919 + index * 104729);
  const noiseSeed = r.nextInt();
  const composition = COMPOSITIONS[r.nextInt() % COMPOSITIONS.length];

  const axes = new THREE.Vector3(1, r.range(0.6, 1), r.range(0.45, 0.85));
  if (r.nextFloat() < 0.35) axes.x *= r.range(1.3, 1.9);
  const radius = r.range(MIN_RADIUS, MAX_RADIUS);
  axes.multiplyScalar((3 * radius) / (axes.x + axes.y + axes.z));

  const roughness = r.range(0.1, 0.24);
  const frequency = r.range(1.1, 2.1);
  const ridged = r.nextFloat() < 0.4;
  const craters: Crater[] = [];
  const craterCount = 8 + (r.nextInt() % 22);
  for (let i = 0; i < craterCount; i++) {
    // many small craters, few large ones
    const size = r.nextFloat();
    const width = 0.06 + 0.42 * size * size * size;
    craters.push({ center: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), width, depth: width * r.range(0.18, 0.35) });
  }
  const meanAxis = (axes.x + axes.y + axes.z) / 3;
  recipe = { noiseSeed, composition, axes, roughness, frequency, ridged, craters, facets: rockFacets(index, axes, meanAxis), meanAxis };
  recipes.set(index, recipe);
  return recipe;
}

/**
 * The rock's relief and shading at a direction from its center (unit vector): how far the
 * surface reaches there, as a share added to 1 (so the point is `direction * axes * (1 + bump)`),
 * and `shade`, the patchy, grainy, crater-fresh tint (multiplied onto the composition's color).
 * The same formula a mesh's vertices, its relief map and its impostor are built from, so all
 * agree on the shape wherever they sample it; `crags` scales the small crags (the relief map
 * takes them softer, see MAP_CRAGS), 1 for the shape itself. `facet` is the broken face (see
 * Facet) the point lies on, -1 on what is left of the worn round between them, and `flat` whether
 * it lies on the face itself, not on the step between its two levels.
 */
export function surfaceSample(noise: Noise, recipe: RockRecipe, direction: THREE.Vector3, crags = 1): { bump: number; shade: number; facet: number; flat: boolean } {
  const x = direction.x * recipe.frequency, y = direction.y * recipe.frequency, z = direction.z * recipe.frequency;
  // large lumps, plus sharp crags and boulders on a smaller scale
  let height = recipe.roughness * noise.fractal(x, y, z, 5, recipe.ridged);
  height += crags * 0.04 * noise.fractal(x * 7 + 31, y * 7, z * 7, 3, true);
  // the faces it broke along: whatever reaches beyond one ends at it
  const ex = direction.x * recipe.axes.x, ey = direction.y * recipe.axes.y, ez = direction.z * recipe.axes.z;
  let facet = -1;
  let flat = true;
  let uneven = NaN;
  for (let k = 0; k < recipe.facets.length; k++) {
    const { normal, cut, side, at, ledge } = recipe.facets[k];
    const along = ex * normal.x + ey * normal.y + ez * normal.z;
    // facing away, or past the farthest the worn round reaches
    if (along <= 0 || cut / along - 1 > height + 0.2) continue;
    if (Number.isNaN(uneven)) uneven = FACE_WAVES * noise.fractal(x * 1.3 - 41, y * 1.3 + 7, z * 1.3, 2) + crags * FACE_RIDGES * noise.fractal(x * 5 + 3, y * 5 - 29, z * 5, 3, true);
    let level = 0;
    if (ledge) {
      // where the face steps down, along a line that wanders
      const across = (ex * side.x + ey * side.y + ez * side.z) / recipe.meanAxis + 0.35 * noise.sample(x * 1.7 + k * 11, y * 1.7, z * 1.7 - k * 5);
      const t = Math.min(1, Math.max(0, (across - at) / LEDGE_RUN + 0.5));
      level = t * t * (3 - 2 * t);
    }
    const end = ((cut - ledge * level) / along) * (1 + uneven) - 1;
    if (end >= height) continue;
    height = end;
    facet = k;
    flat = level === 0 || level === 1;
  }
  let crater = 0;
  for (const c of recipe.craters) crater += craterHeight(direction, c);
  height += crater;

  // patchy surface, fine grain, and fresh, brighter material inside craters
  const patch = 0.8 + 0.4 * noise.fractal(x * 2 + 17, y * 2, z * 2, 3);
  const grain = 0.95 + 0.1 * noise.sample(x * 40, y * 40 + 5, z * 40);
  const fresh = crater < 0 ? 1 - crater * 1.5 : 1;
  return { bump: height, shade: patch * grain * fresh * (facet < 0 ? 1 : recipe.facets[facet].tone), facet, flat };
}

const between = new THREE.Vector3();

/**
 * Moves a direction (unit vector) that lies within `reach` (rad) of an edge between two of a
 * shape's faces onto that edge, so a mesh of few vertices has its corners where the shape has
 * them, never a row of teeth across them.
 */
function ontoEdge(recipe: RockRecipe, direction: THREE.Vector3, reach: number) {
  const { axes, facets } = recipe;
  let first = -1, second = -1, most = 0, next = 0;
  for (let k = 0; k < facets.length; k++) {
    const { normal, cut } = facets[k];
    const inward = (direction.x * axes.x * normal.x + direction.y * axes.y * normal.y + direction.z * axes.z * normal.z) / cut;
    if (inward > most) {
      [second, next] = [first, most];
      [first, most] = [k, inward];
    } else if (inward > next) [second, next] = [k, inward];
  }
  if (second < 0) return;
  const [a, b] = [facets[first], facets[second]];
  between.copy(a.normal).divideScalar(a.cut).addScaledVector(b.normal, -1 / b.cut).multiply(axes).normalize();
  const off = direction.dot(between);
  if (Math.abs(off) < reach) direction.addScaledVector(between, -off).normalize();
}

/** The rock's actual surface point in the direction (unit vector) `direction`, written into `target`, and its shade there. */
function surfacePoint(noise: Noise, recipe: RockRecipe, direction: THREE.Vector3, target: THREE.Vector3): { point: THREE.Vector3; shade: number } {
  const { bump, shade } = surfaceSample(noise, recipe, direction);
  target.set(direction.x * recipe.axes.x * (1 + bump), direction.y * recipe.axes.y * (1 + bump), direction.z * recipe.axes.z * (1 + bump));
  return { point: target, shade };
}

/** A small crater of the relief map only (see Relief): rim radius as chord length on the unit sphere, and how fresh it is (0 old and weathered, 1 young, its floor and ejecta bright). */
interface Pit extends Crater {
  fresh: number;
}

/** A family of parallel grooves: troughs where the surface meets the planes `dot(point, normal) = (k + offset) · spacing`, `normal` across the rock's long axis, so the troughs run along it. In shares of the mean radius. */
interface Groove {
  normal: THREE.Vector3;
  spacing: number;
  offset: number;
  width: number;
  depth: number;
}

/**
 * The fine relief of a rock shape that only its maps show, never its meshes or its collisions
 * (see reliefSample): dense small craters, grooves along the long axis, fissures, boulders and
 * grain. Drawn from a seed of its own, so the shape's recipe (and with it every vertex) stays
 * as it is.
 */
interface Relief {
  pits: Pit[];
  /** The pits that reach into each cell of a grid over the unit cube (see pitCell), so a sample checks only the few near it. */
  pitGrid: Map<number, Pit[]>;
  grooves: Groove[];
  /** The rock's mean semi-axis, to measure grooves on the surface rather than by direction. */
  meanAxis: number;
  /** How deep the fissures cut (share of the radius), 0 for a rock without. */
  fissures: number;
  /** How many boulders lie about: the noise level above which a bump becomes one (higher: fewer). */
  boulders: number;
}

/** How much of the shape's small crags its relief map shows: half, so the craters, grooves and cracks on top read through them instead of drowning in rubble. The drawn meshes are too coarse to show the crags in their outline, so map and mesh still agree. */
const MAP_CRAGS = 0.5;

/** Cells per unit of the pit grid over [-1, 1]³ (see Relief.pitGrid). */
const PIT_GRID = 8;
/** The cell of the pit grid a direction (unit vector) lies in. */
export const pitCell = (x: number, y: number, z: number) => {
  const c = (v: number) => Math.min(2 * PIT_GRID - 1, Math.max(0, Math.floor((v + 1) * PIT_GRID)));
  return c(x) + 2 * PIT_GRID * (c(y) + 2 * PIT_GRID * c(z));
};

/** How far a direction (unit vector) lies from a pit's center, in its widths. */
export function pitDistance(d: THREE.Vector3, pit: Crater): number {
  const dx = d.x - pit.center.x, dy = d.y - pit.center.y, dz = d.z - pit.center.z;
  return Math.sqrt(dx * dx + dy * dy + dz * dz) / pit.width;
}

/** Pits (anything round at a direction, `width` across as a chord on the unit sphere) listed in every cell of the pit grid they reach into within `reach` of their width, so a sample checks only the few near it (see pitCell). */
export function pitGrid<T extends Crater>(pits: T[], reach: number): Map<number, T[]> {
  const grid = new Map<number, T[]>();
  for (const pit of pits) {
    const span = pit.width * reach;
    const lo = (v: number) => Math.max(0, Math.floor((v - span + 1) * PIT_GRID));
    const hi = (v: number) => Math.min(2 * PIT_GRID - 1, Math.floor((v + span + 1) * PIT_GRID));
    for (let z = lo(pit.center.z); z <= hi(pit.center.z); z++) {
      for (let y = lo(pit.center.y); y <= hi(pit.center.y); y++) {
        for (let x = lo(pit.center.x); x <= hi(pit.center.x); x++) {
          const key = x + 2 * PIT_GRID * (y + 2 * PIT_GRID * z);
          const list = grid.get(key);
          if (list) list.push(pit);
          else grid.set(key, [pit]);
        }
      }
    }
  }
  return grid;
}

const reliefs = new Map<number, Relief>();

/** The fixed fine relief of a rock shape (see Relief), the same on every call and every browser. */
function rockRelief(index: number): Relief {
  let relief = reliefs.get(index);
  if (relief) return relief;
  const recipe = rockRecipe(index);
  const r = new Randomizer(ROCK_SEED * 6007 + index * 7883 + 1);
  const pits: Pit[] = [];
  const pitCount = 340 + (r.nextInt() % 160);
  for (let i = 0; i < pitCount; i++) {
    // a power law: most pits a few cells of the map across, few much larger
    const size = r.nextFloat();
    const width = 0.02 + 0.15 * size * size * size;
    const fresh = r.nextFloat();
    pits.push({ center: new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1)).normalize(), width, depth: width * r.range(0.24, 0.36), fresh: fresh * fresh });
  }
  // grooves run along the longest axis, as on the elongated real asteroids (Phobos, Eros)
  const { axes } = recipe;
  const long = axes.x >= axes.y && axes.x >= axes.z ? new THREE.Vector3(1, 0, 0) : axes.y >= axes.z ? new THREE.Vector3(0, 1, 0) : new THREE.Vector3(0, 0, 1);
  const grooves: Groove[] = [];
  const families = r.nextFloat() < 0.35 ? 1 : 0;
  for (let i = 0; i < families; i++) {
    const normal = new THREE.Vector3(r.range(-1, 1), r.range(-1, 1), r.range(-1, 1));
    normal.addScaledVector(long, -normal.dot(long));
    if (normal.lengthSq() < 1e-4) normal.set(long.y, long.z, long.x);
    normal.normalize();
    grooves.push({ normal, spacing: r.range(0.13, 0.24), offset: r.nextFloat(), width: r.range(0.012, 0.02), depth: r.range(0.004, 0.008) });
  }
  const fissures = r.nextFloat() < 0.8 ? r.range(0.004, 0.009) : 0;
  const boulders = r.range(0.42, 0.6);
  relief = { pits, pitGrid: pitGrid(pits, 1.6), grooves, meanAxis: (axes.x + axes.y + axes.z) / 3, fissures, boulders };
  reliefs.set(index, relief);
  return relief;
}

/**
 * The rock's surface as its maps show it, at a direction (unit vector): the shape's own relief
 * and shade (see surfaceSample) with the fine relief on top (see Relief): dense small craters
 * with raised rims, their floors fresh and bright when young; grooves along the long axis and
 * fissures, both darker; boulders; regolith grain. Written into `out`.
 */
function reliefSample(noise: Noise, recipe: RockRecipe, relief: Relief, d: THREE.Vector3, out: { bump: number; shade: number }) {
  const base = surfaceSample(noise, recipe, d, MAP_CRAGS);
  let bump = base.bump, shade = base.shade;

  const pits = relief.pitGrid.get(pitCell(d.x, d.y, d.z));
  if (pits) {
    for (const pit of pits) {
      const t = pitDistance(d, pit);
      if (t >= 1.6) continue;
      if (t < 1) {
        // the bowl, its floor fresher the younger the pit
        bump += pit.depth * (t * t - 1) + pit.depth * 0.3 * t * t * t * t;
        shade *= 1 + (0.15 + 0.55 * pit.fresh) * (1 - t * t);
      } else {
        // the raised rim, and beyond it the ejecta: bright around a young pit, weathered dark around an old one
        const rim = (1.6 - t) / 0.6;
        bump += pit.depth * 0.3 * rim * rim;
        shade *= 1 + (pit.fresh * 0.35 - 0.1) * rim;
      }
    }
  }

  const px = (d.x * recipe.axes.x) / relief.meanAxis, py = (d.y * recipe.axes.y) / relief.meanAxis, pz = (d.z * recipe.axes.z) / relief.meanAxis;
  for (const groove of relief.grooves) {
    // a little warped and broken into segments, so they read as fractures, not as a ruler's lines
    const warp = 0.012 * noise.sample(px * 9 + 3.1, py * 9 - 7.7, pz * 9 + 5.3);
    const q = (px * groove.normal.x + py * groove.normal.y + pz * groove.normal.z + warp) / groove.spacing + groove.offset;
    const off = Math.abs(q - Math.round(q)) * groove.spacing;
    if (off >= groove.width) continue;
    const segment = Math.min(1, Math.max(0, (noise.sample(px * 3.3 - 13.1, py * 3.3 + 2.9, pz * 3.3 + 21.7) + 0.15) * 3));
    if (segment <= 0) continue;
    const k = 1 - off / groove.width;
    const trough = k * k * (3 - 2 * k) * segment;
    bump -= groove.depth * trough;
    shade *= 1 - 0.3 * trough;
  }

  if (relief.fissures > 0) {
    // the zero crossings of a noise make a network of thin cracks; a second noise lets them run out
    const n = noise.fractal(d.x * 7 + 71.3, d.y * 7 + 11.1, d.z * 7 - 37.7, 2);
    const a = Math.abs(n) / 0.035;
    if (a < 1) {
      const mask = Math.min(1, Math.max(0, noise.sample(d.x * 2.6 - 5.5, d.y * 2.6 + 9.9, d.z * 2.6 + 1.7) * 3 + 0.3));
      const crack = (1 - a) * (1 - a) * mask;
      bump -= relief.fissures * crack;
      shade *= 1 - 0.45 * crack;
    }
  }

  const boulder = noise.sample(d.x * 26 + 101.1, d.y * 26 - 55.5, d.z * 26 + 7.3) - relief.boulders;
  if (boulder > 0) {
    const k = boulder / (1 - relief.boulders);
    bump += 0.016 * k * k;
    shade *= 1 + 0.2 * k;
  }

  // regolith: a fine grain of dust and pebbles
  bump += 0.0015 * noise.sample(d.x * 30 - 19.9, d.y * 30 + 33.3, d.z * 30 + 61.1);
  out.bump = bump;
  out.shade = shade;
  return out;
}

const spheres = new Map<number, THREE.BufferGeometry>();

/** The unit sphere every rock (and the comet's nucleus, see world/nucleus) of a detail starts from, with shared vertices; built once per detail, as it takes most of a rock's time. */
export function sphere(detail: number): THREE.BufferGeometry {
  let geometry = spheres.get(detail);
  if (!geometry) {
    geometry = new THREE.IcosahedronGeometry(1, detail);
    geometry.deleteAttribute('normal');
    geometry.deleteAttribute('uv');
    geometry = mergeVertices(geometry);
    spheres.set(detail, geometry);
  }
  return geometry;
}

/** Edge length, in texels, of each of the 6 faces of a rock's relief map: about 0.7° a texel, 1.5 to 4 m on a rock of the field. */
export const RELIEF_RES = 128;
/** What a relief map holds at a direction: how far the surface reaches there (a share added to 1 on the shape's ellipsoid, see surfacePoint) and the value its alpha keeps (0..1). */
export interface ReliefTexel {
  bump: number;
  value: number;
}
/** A shape's surface as a relief map shows it: what it holds at a direction (unit vector), written into `out`. */
export type ReliefSampler = (direction: THREE.Vector3, out: ReliefTexel) => ReliefTexel;
/** The materials with a relief map of their own per shape: rock, ice (see world/ice) and the comet's nucleus (see world/nucleus). */
export type ReliefKind = 'rock' | 'ice' | 'nucleus';

/** The surface point a sampler gives at a direction, on the ellipsoid of `axes`, written into `target`. */
function reliefPoint(axes: THREE.Vector3, sample: ReliefSampler, direction: THREE.Vector3, target: THREE.Vector3, sampled: ReliefTexel): THREE.Vector3 {
  const { bump } = sample(direction, sampled);
  return target.set(direction.x * axes.x * (1 + bump), direction.y * axes.y * (1 + bump), direction.z * axes.z * (1 + bump));
}

/** A rock shape's surface as its relief map shows it (see reliefSample): its alpha holds half the shade. */
function rockSampler(index: number): ReliefSampler {
  const recipe = rockRecipe(index), relief = rockRelief(index), noise = new Noise(recipe.noiseSeed);
  const sampled = { bump: 0, shade: 1 };
  return (direction, out) => {
    reliefSample(noise, recipe, relief, direction, sampled);
    out.bump = sampled.bump;
    out.value = Math.min(1, sampled.shade / 2);
    return out;
  };
}

/**
 * A rock shape's relief map: a cube map in the rock's own frame, each texel holding the
 * surface's normal there (rgb, object space, encoded as 0.5 + 0.5 · n) and its shade (alpha,
 * half the multiplier of the composition's color, see reliefSample). A shader looks it up by the
 * direction from the rock's center (no UV unwrap: a rock is star-shaped around its center, so
 * every direction meets its surface once) and turns the normal into world space with the
 * object's normalMatrix, as it would a vertex normal. WebGL 2 filters a cube map across its
 * faces' edges and builds its mipmaps, so it shows no seam and no shimmer however small the rock.
 * The surface is sampled once per texel, with a texel's rim around each face, and the normal is
 * the cross product of the differences to the neighbouring texels. Baked once per shape and
 * shared by every mesh and LOD level of it; ice has maps of its own (see world/ice).
 */
export function reliefMap(index: number): THREE.CubeTexture {
  return cachedRelief('rock', index, bakeRelief);
}

const reliefMaps = new Map<string, THREE.CubeTexture>();

/** The relief map of a shape of a kind: baked by a worker already (see bakeReliefMaps), else by `bake` here and now. */
export function cachedRelief(kind: ReliefKind, index: number, bake: (index: number) => Uint8Array[]): THREE.CubeTexture {
  let map = reliefMaps.get(kind + index);
  if (map) return map;
  map = cubeMap(bake(index));
  reliefMaps.set(kind + index, map);
  return map;
}

/** The six faces of a rock shape's relief map (see reliefMap). */
export function bakeRelief(index: number): Uint8Array[] {
  return bakeCube(rockRecipe(index).axes, rockSampler(index));
}

/** The six faces of a relief map of a shape on the ellipsoid of `axes` (see reliefMap), each RELIEF_RES² texels of RGBA, rows from the face's t = −1 on, as WebGL takes a cube map's face. */
export function bakeCube(axes: THREE.Vector3, sample: ReliefSampler): Uint8Array[] {
  const R = RELIEF_RES, W = R + 2;
  const points = new Float32Array(W * W * 3);
  const shades = new Float32Array(W * W);
  const direction = new THREE.Vector3();
  const point = new THREE.Vector3();
  const sampled = { bump: 0, value: 0 };
  const du = new THREE.Vector3(), dv = new THREE.Vector3(), normal = new THREE.Vector3();
  const faces: Uint8Array[] = [];
  for (let face = 0; face < 6; face++) {
    for (let j = -1; j <= R; j++) {
      const t = (j + 0.5) / R;
      for (let i = -1; i <= R; i++) {
        const s = (i + 0.5) / R;
        cubeDirection(face, s, t, direction).normalize();
        reliefPoint(axes, sample, direction, point, sampled);
        const k = (j + 1) * W + i + 1;
        points[k * 3] = point.x;
        points[k * 3 + 1] = point.y;
        points[k * 3 + 2] = point.z;
        shades[k] = sampled.value;
      }
    }
    const data = new Uint8Array(R * R * 4);
    for (let j = 0; j < R; j++) {
      for (let i = 0; i < R; i++) {
        const k = (j + 1) * W + i + 1;
        const right = (k + 1) * 3, left = (k - 1) * 3, down = (k + W) * 3, up = (k - W) * 3;
        du.set(points[right] - points[left], points[right + 1] - points[left + 1], points[right + 2] - points[left + 2]);
        dv.set(points[down] - points[up], points[down + 1] - points[up + 1], points[down + 2] - points[up + 2]);
        normal.crossVectors(du, dv).normalize();
        // the cross product's sign depends on the face's handedness; the surface faces outward
        if (normal.x * points[k * 3] + normal.y * points[k * 3 + 1] + normal.z * points[k * 3 + 2] < 0) normal.negate();
        const o = (j * R + i) * 4;
        data[o] = Math.round((normal.x * 0.5 + 0.5) * 255);
        data[o + 1] = Math.round((normal.y * 0.5 + 0.5) * 255);
        data[o + 2] = Math.round((normal.z * 0.5 + 0.5) * 255);
        data[o + 3] = Math.round(Math.min(1, Math.max(0, shades[k])) * 255);
      }
    }
    faces.push(data);
  }
  return faces;
}

/** A relief map's faces (see bakeRelief) as a cube texture, mipmapped by WebGL. */
function cubeMap(faces: Uint8Array[]): THREE.CubeTexture {
  const map = new THREE.CubeTexture(faces.map((data) => new THREE.DataTexture(data, RELIEF_RES, RELIEF_RES, THREE.RGBAFormat)));
  map.format = THREE.RGBAFormat;
  map.type = THREE.UnsignedByteType;
  map.colorSpace = THREE.NoColorSpace;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.needsUpdate = true;
  return map;
}

/** A relief worker that has not finished within this long (ms) is given up. */
const RELIEF_TIMEOUT = 60000;

/** A relief map a worker bakes: its kind and its shape. */
export type ReliefJob = [ReliefKind, number];

/**
 * Bakes the relief maps of every rock shape, of every ice shape (see bakeRelief, world/ice) and
 * of the comet's nucleus (see world/nucleus) in background workers, a few shapes each, side by
 * side: the startup waits for the slowest worker instead of all 33 maps in a row, and the page
 * keeps loading meanwhile. Where workers are missing or fail, a map is baked here when it is
 * first asked for (see cachedRelief).
 */
export async function bakeReliefMaps(): Promise<void> {
  if (typeof Worker === 'undefined') return;
  const count = Math.max(1, Math.min(4, (navigator.hardwareConcurrency || 2) - 1));
  const jobs: ReliefJob[] = [...Array.from({ length: ROCK_COUNT }, (_, i): ReliefJob[] => [['rock', i], ['ice', i]]).flat(), ['nucleus', 0]];
  const shapes = (w: number) => jobs.filter((_, k) => k % count === w);
  const bake = (indices: ReliefJob[]) =>
    new Promise<void>((resolve) => {
      let worker: Worker;
      try {
        worker = new Worker(new URL('./relief.worker.ts', import.meta.url), { type: 'module' });
      } catch {
        resolve();
        return;
      }
      let left = indices.length;
      let finished = false;
      // a worker that goes silent (torn down without an error, a message that cannot be read)
      // is given up after RELIEF_TIMEOUT; what it did not bake is baked when first asked for
      const done = () => {
        if (finished) return;
        finished = true;
        clearTimeout(timer);
        worker.terminate();
        resolve();
      };
      const timer = setTimeout(done, RELIEF_TIMEOUT);
      worker.onmessage = (event: MessageEvent<{ kind: ReliefKind; index: number; faces: Uint8Array[] }>) => {
        const { kind, index, faces } = event.data;
        if (!reliefMaps.has(kind + index)) reliefMaps.set(kind + index, cubeMap(faces));
        if (--left === 0) done();
      };
      worker.onerror = done;
      worker.onmessageerror = done;
      worker.postMessage(indices);
    });
  await Promise.all(Array.from({ length: count }, (_, w) => bake(shapes(w))));
}

/** The surface normal of a rock shape as its relief map holds it (see reliefMap), from finite differences `step` (radians) to either side: what a test reads the baked map against. */
export function reliefNormal(index: number, direction: THREE.Vector3, step: number): THREE.Vector3 {
  return samplerNormal(rockRecipe(index).axes, rockSampler(index), direction, step);
}

/** The surface normal a sampler gives on the ellipsoid of `axes` (see bakeCube), from finite differences `step` (radians) to either side. */
export function samplerNormal(axes: THREE.Vector3, sample: ReliefSampler, direction: THREE.Vector3, step: number): THREE.Vector3 {
  const sampled = { bump: 0, value: 0 };
  const side = new THREE.Vector3(), across = new THREE.Vector3(), nearby = new THREE.Vector3();
  const p = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  tangentDirections(direction, side, across);
  [side, side.clone().negate(), across, across.clone().negate()].forEach((offset, i) => reliefPoint(axes, sample, nearby.copy(direction).addScaledVector(offset, step).normalize(), p[i], sampled));
  const normal = new THREE.Vector3().crossVectors(p[0].sub(p[1]), p[2].sub(p[3])).normalize();
  return normal.dot(direction) < 0 ? normal.negate() : normal;
}

/** The shade of a rock shape at a direction as its relief map holds it (see reliefSample): the multiplier of the composition's color. */
export function reliefShade(index: number, direction: THREE.Vector3): number {
  const recipe = rockRecipe(index);
  return reliefSample(new Noise(recipe.noiseSeed), recipe, rockRelief(index), direction, { bump: 0, shade: 1 }).shade;
}

/** Directions around a rock's own (unit vectors across it, see rockTone) over which its tone is averaged: a ring of about 15° and its middle. */
const TONE_RING: [number, number][] = [[1, 0], [0.7071, 0.7071], [0, 1], [-0.7071, 0.7071], [-1, 0], [-0.7071, -0.7071], [0, -1], [0.7071, -0.7071]];

/** The color a rock shape's surface takes at a shade (see reliefSample), written into `out` (linear RGB): its composition's color times the shade, tinted towards its fresh color where the shade is bright, as the shader does (see ROCK_RELIEF_COLOR). */
function tone(recipe: RockRecipe, shade: number, out: [number, number, number]): [number, number, number] {
  const freshness = Math.min(1, Math.max(0, (shade - 1) * 1.5));
  const { color, fresh } = recipe.composition;
  for (let c = 0; c < 3; c++) out[c] = color[c] * shade * (1 + (fresh[c] - 1) * freshness);
  return out;
}

/**
 * The color a drawn rock shows around a direction from its center (in its own frame), as its
 * relief map paints it: its composition's color times the mean shade there, the fresh tint
 * included. Null for a mesh that is no rock. For what is built onto a rock in its colors (the
 * Belt's mining, see world/mining).
 */
export function rockTone(mesh: THREE.Object3D, direction: THREE.Vector3): THREE.Color | null {
  const index = mesh.userData.rockShape;
  if (typeof index !== 'number') return null;
  const recipe = rockRecipe(index), relief = rockRelief(index), noise = new Noise(recipe.noiseSeed);
  const d = direction.clone().normalize(), side = new THREE.Vector3(), across = new THREE.Vector3(), at = new THREE.Vector3();
  const sampled = { bump: 0, shade: 1 };
  tangentDirections(d, side, across);
  let shade = reliefSample(noise, recipe, relief, d, sampled).shade;
  for (const [a, b] of TONE_RING) shade += reliefSample(noise, recipe, relief, at.copy(d).addScaledVector(side, a * 0.26).addScaledVector(across, b * 0.26).normalize(), sampled).shade;
  return new THREE.Color(...tone(recipe, shade / (TONE_RING.length + 1), [0, 0, 0]));
}

/** Edge length, in texels, of the detail map's tile (see detailMap). */
export const DETAIL_RES = 256;
/** How many units of a rock's own (unscaled) frame one tile of the detail map spans: 11 m on the template, 28 to 77 m on a rock of the field. */
const DETAIL_TILE = 220;
/** The view distances (world units) over which the detail map fades out: whole within 100 m, gone beyond 450 m, where the relief map alone holds enough. */
const DETAIL_NEAR = 2000;
const DETAIL_FAR = 9000;
let detailTexture: THREE.DataTexture | undefined;

/**
 * The detail every rock shares up close, as one tile that repeats seamlessly: a height field of
 * dense small craters with raised rims, boulders and regolith grain, made from seeded
 * randomness and integer hashing, stored as its slope (rg: the normal's tilt across the tile,
 * −∂h/∂u and −∂h/∂v, encoded as 0.5 + 0.5 · slope) and its shade (b: half the multiplier of the
 * color, fresh crater floors brighter, weathered rims darker). A rock lays it over its relief in
 * its own frame from three sides (see applyRockRelief), mipmapped so it calms into the mean
 * shade with distance instead of shimmering.
 */
export function detailMap(): THREE.DataTexture {
  if (detailTexture) return detailTexture;
  const R = DETAIL_RES;
  const height = new Float32Array(R * R);
  const shade = new Float32Array(R * R).fill(1);
  const valueNoise = tileNoise;
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const k = y * R + x;
      height[k] = 1.2 * valueNoise(x, y, 64, 11) + 0.6 * valueNoise(x, y, 128, 13) + 2.5 * valueNoise(x, y, 16, 17);
      // dust patches: wide, faint differences of tone
      shade[k] = 1 + 0.1 * valueNoise(x, y, 4, 19) + 0.06 * valueNoise(x, y, 32, 23);
    }
  }
  const r = new Randomizer(ROCK_SEED * 31 + 5);
  // craters: many small, few large; the tile repeats, so a crater wraps around its edges
  for (let n = 0; n < 260; n++) {
    const size = r.nextFloat();
    const radius = 2 + 22 * size * size * size;
    const cx = r.nextFloat() * R, cy = r.nextFloat() * R;
    const depth = radius * r.range(0.2, 0.35);
    const fresh = r.nextFloat() * r.nextFloat();
    stampTile(cx, cy, radius, 1.6, (k, t) => {
      if (t < 1) {
        height[k] += depth * (t * t - 1) + depth * 0.3 * t * t * t * t;
        shade[k] *= 1 + (0.1 + 0.4 * fresh) * (1 - t * t);
      } else {
        const rim = (1.6 - t) / 0.6;
        height[k] += depth * 0.3 * rim * rim;
        shade[k] *= 1 + (fresh * 0.3 - 0.08) * rim;
      }
    });
  }
  // boulders and pebbles: round lumps, a little brighter than the dust they lie in
  for (let n = 0; n < 320; n++) {
    const radius = 0.8 + 2.6 * r.nextFloat() * r.nextFloat();
    const cx = r.nextFloat() * R, cy = r.nextFloat() * R;
    stampTile(cx, cy, radius, 1, (k, t) => {
      height[k] += radius * 0.7 * Math.sqrt(1 - t * t);
      shade[k] *= 1.08;
    });
  }
  for (let k = 0; k < shade.length; k++) shade[k] /= 2;
  detailTexture = tileTexture(height, shade);
  return detailTexture;
}

/** Calls `stamp` for every texel of a detail tile within `reach` radii of a round mark at (cx, cy), the tile's edges wrapping round: `k` the texel's index, `t` its distance in radii. */
export function stampTile(cx: number, cy: number, radius: number, reach: number, stamp: (k: number, t: number) => void) {
  const span = Math.ceil(radius * reach);
  for (let y = Math.floor(cy) - span; y <= Math.floor(cy) + span; y++) {
    for (let x = Math.floor(cx) - span; x <= Math.floor(cx) + span; x++) {
      const t = hypot(x + 0.5 - cx, y + 0.5 - cy) / radius;
      if (t < reach) stamp(wrapTile(y) * DETAIL_RES + wrapTile(x), t);
    }
  }
}

/** A cell's place on a detail tile (see DETAIL_RES), its edges wrapping round. */
export const wrapTile = (v: number) => ((v % DETAIL_RES) + DETAIL_RES) % DETAIL_RES;

/** The value of a tile's lattice of `period` cells at a point of it, from an integer hash. */
function tileLattice(x: number, y: number, period: number, seed: number): number {
  let h = Math.imul(wrapTile(x) % period, 374761393) ^ Math.imul(wrapTile(y) % period, 668265263) ^ seed;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h & 0xffff) / 32767.5 - 1;
}

/** Smooth value noise in [-1, 1] over a detail tile, `cells` across it, repeating with the tile, at the tile's texel (x, y). */
export function tileNoise(x: number, y: number, cells: number, seed: number): number {
  const size = DETAIL_RES / cells;
  const gx = x / size, gy = y / size;
  const xi = Math.floor(gx), yi = Math.floor(gy);
  const fx = gx - xi, fy = gy - yi;
  const u = fx * fx * (3 - 2 * fx), v = fy * fy * (3 - 2 * fy);
  const a = tileLattice(xi, yi, cells, seed), b = tileLattice(xi + 1, yi, cells, seed);
  const c = tileLattice(xi, yi + 1, cells, seed), d = tileLattice(xi + 1, yi + 1, cells, seed);
  return a + (b - a) * u + (c - a) * v + (a - b - c + d) * u * v;
}

/**
 * A detail tile (DETAIL_RES² texels) as a texture that repeats, mipmapped: from its height field
 * the slope (rg: −∂h/∂u and −∂h/∂v, encoded as 0.5 + 0.5 · slope), and `third` (0..1) in b.
 */
export function tileTexture(height: Float32Array, third: Float32Array): THREE.DataTexture {
  const R = DETAIL_RES;
  const data = new Uint8Array(R * R * 4);
  const encode = (slope: number) => Math.round(Math.min(1, Math.max(0, 0.5 + 0.5 * slope)) * 255);
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const k = y * R + x, o = k * 4;
      data[o] = encode(-(height[y * R + wrapTile(x + 1)] - height[y * R + wrapTile(x - 1)]) / 2);
      data[o + 1] = encode(-(height[wrapTile(y + 1) * R + x] - height[wrapTile(y - 1) * R + x]) / 2);
      data[o + 2] = Math.round(Math.min(1, Math.max(0, third[k])) * 255);
      data[o + 3] = 255;
    }
  }
  const texture = new THREE.DataTexture(data, R, R, THREE.RGBAFormat);
  texture.colorSpace = THREE.NoColorSpace;
  texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
  texture.magFilter = THREE.LinearFilter;
  texture.minFilter = THREE.LinearMipmapLinearFilter;
  texture.generateMipmaps = true;
  texture.anisotropy = 4;
  texture.needsUpdate = true;
  return texture;
}

/** How many units of a shape's own (unscaled) frame one tile of the break map spans (see breakMap): 6 m on the template, 15 to 40 m on a rock of the field. */
const BREAK_TILE = 120;
let breakTexture: THREE.DataTexture | undefined;

/**
 * The fresh fracture face every piece of a broken rock or chunk of ice shares (see
 * world/fracture), one tile that repeats seamlessly, made like the detail map (see detailMap):
 * conchoidal ripples and sharp hackle ridges running across the break, and fine grain, as
 * slope (rg); and its crystals as shade (b, half the multiplier): grains of their own tone with
 * sharp edges, a few glinting brighter. Its mean b is 0.5 and its mean slope none, so far off,
 * mipmapped, it calms into the plain fresh color instead of shimmering.
 */
export function breakMap(): THREE.DataTexture {
  if (breakTexture) return breakTexture;
  const R = DETAIL_RES;
  const height = new Float32Array(R * R);
  const shade = new Float32Array(R * R);
  /** Grains on a jittered grid of GRAINS cells across the tile, each with its own tone: a cell's point and tone from an integer hash. */
  const GRAINS = 32;
  const grainHash = (x: number, y: number, seed: number) => (tileLattice(x, y, GRAINS, seed) + 1) / 2;
  const size = R / GRAINS;
  for (let y = 0; y < R; y++) {
    for (let x = 0; x < R; x++) {
      const k = y * R + x;
      height[k] = 3 * tileNoise(x, y, 4, 61) + 2.2 * Math.abs(tileNoise(x, y, 8, 67)) + 0.9 * tileNoise(x, y, 32, 71) + 0.45 * tileNoise(x, y, 128, 73);
      // the nearest grain's point among the cells around
      const gx = Math.floor(x / size), gy = Math.floor(y / size);
      let best = Infinity, tone = 0.5;
      for (let dy = -1; dy <= 1; dy++) {
        for (let dx = -1; dx <= 1; dx++) {
          const cx = gx + dx, cy = gy + dy;
          const px = (cx + grainHash(cx, cy, 79)) * size, py = (cy + grainHash(cx, cy, 83)) * size;
          const d = pow(px - x - 0.5, 2) + pow(py - y - 0.5, 2);
          if (d < best) {
            best = d;
            tone = grainHash(cx, cy, 89);
          }
        }
      }
      shade[k] = 1 + 0.22 * (tone - 0.5) + (tone > 0.95 ? 0.25 : 0) + 0.05 * tileNoise(x, y, 64, 97);
    }
  }
  let mean = 0;
  for (const s of shade) mean += s / shade.length;
  for (let k = 0; k < shade.length; k++) shade[k] = (shade[k] / mean) * 0.5;
  breakTexture = tileTexture(height, shade);
  return breakTexture;
}

/** What a material shading with a shape's relief map is given (see patchRelief). */
export interface ReliefPatch {
  /** Which program it compiles to: rock or ice, each with and without the detail tile. */
  kind: ReliefKind;
  map: THREE.CubeTexture;
  /** The shape's ellipsoid, which maps a point of the mesh to the direction the map is read in. */
  axes: THREE.Vector3;
  /** The tile laid over the relief up close (the meshes drawn near, never the far ones), or null. */
  detail: THREE.DataTexture | null;
  /** How strongly the tile tilts the normal up close. */
  strength: number;
  /** The material's own uniforms. */
  uniforms: Record<string, THREE.IUniform>;
  /** Textures of its own, asked for only when its program is made. */
  textures?: Record<string, THREE.IUniform>;
  /** The material's own declarations, after the shared ones (see RELIEF_PARS). */
  pars: string;
  /** What it works into the color right after three.js sets it, from `reliefTexel` (the map's texel), `reliefTile` (the tile's b, 0.5 without it) and `reliefNear` (how much of the tile shows); `reliefNormal` is the normal it shades with. */
  color: string;
  /** Any further change to the fragment shader. */
  fragment?: (source: string) => string;
  /** For the pieces of a broken shape (see world/fracture): their meshes carry `fracture`, 1 on a fresh fracture face, which shades with its own normal and the break tile (see breakMap) instead of the relief map; `reliefFracture` says how much of it a pixel is, `reliefBreak` the tile's b there (0.5 elsewhere). */
  piece?: boolean;
  /** How strongly the break tile tilts a fracture face's normal. */
  breakStrength?: number;
}

/**
 * Patches a material to shade with a shape's relief map instead of its low-poly mesh: the
 * normal and what the map's alpha holds come from a cube lookup by the direction from the
 * shape's own center, so the fine relief looks the same at any detail. Up close (`detail`), the
 * tile adds what is finer yet, projected along the shape's own three axes and blended by the
 * mesh's facing, fading out with distance.
 */
export function patchRelief(material: THREE.MeshStandardMaterial, patch: ReliefPatch) {
  // a define, not a uniform, so the near meshes' program and the far meshes' are cached apart
  if (patch.detail) material.defines = { ...material.defines, RELIEF_DETAIL: '' };
  if (patch.piece) material.defines = { ...material.defines, RELIEF_PIECE: '' };
  // rock and ice share this function, so its source cannot tell their programs apart
  const key = `relief-${patch.kind}${patch.piece ? '-piece' : ''}`;
  material.customProgramCacheKey = () => key;
  const fade = new THREE.Vector2(DETAIL_NEAR, DETAIL_FAR);
  material.onBeforeCompile = (shader) => {
    // the haze, as every material takes it (see view/haze)
    hazeUniforms(shader, material);
    Object.assign(shader.uniforms, patch.uniforms, patch.textures);
    shader.uniforms.reliefMap = { value: patch.map };
    shader.uniforms.reliefAxes = { value: patch.axes };
    shader.uniforms.reliefDetail = { value: patch.detail };
    shader.uniforms.reliefDetailStrength = { value: patch.strength };
    shader.uniforms.reliefDetailTile = { value: DETAIL_TILE };
    shader.uniforms.reliefDetailFade = { value: fade };
    shader.uniforms.reliefBreakMap = { value: patch.piece ? breakMap() : null };
    shader.uniforms.reliefBreakTile = { value: BREAK_TILE };
    shader.uniforms.reliefBreakStrength = { value: patch.breakStrength ?? 1 };
    // an instance's own turn (the belt draws its rocks instanced) is not in normalMatrix, so it
    // goes to the fragment as the three columns of instanceMatrix, the identity otherwise
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vRockPosition;\nvarying vec3 vRockFacing;\nvarying vec3 vRockTurnX;\nvarying vec3 vRockTurnY;\nvarying vec3 vRockTurnZ;\nvarying float vRockFracture;\n#ifdef RELIEF_PIECE\nattribute float fracture;\n#endif')
      .replace(
        '#include <begin_vertex>',
        '#include <begin_vertex>\n\tvRockPosition = position;\n\tvRockFacing = normal;\n#ifdef RELIEF_PIECE\n\tvRockFracture = fracture;\n#else\n\tvRockFracture = 0.0;\n#endif\n#ifdef USE_INSTANCING\n\tvRockTurnX = instanceMatrix[0].xyz;\n\tvRockTurnY = instanceMatrix[1].xyz;\n\tvRockTurnZ = instanceMatrix[2].xyz;\n#else\n\tvRockTurnX = vec3( 1.0, 0.0, 0.0 );\n\tvRockTurnY = vec3( 0.0, 1.0, 0.0 );\n\tvRockTurnZ = vec3( 0.0, 0.0, 1.0 );\n#endif',
      );
    let fragment = shader.fragmentShader
      .replace(
        '#include <common>',
        // normalMatrix has no fragment-side declaration unless a material's own normalMap is
        // in object space (ours never is: the shape's normal comes from the relief map instead),
        // so it is declared here; three.js sets it for every object regardless of a material's
        // own uniforms, by name, so no extra uniform value is needed on our side.
        `#include <common>\nuniform mat3 normalMatrix;\n${RELIEF_PARS}\n${patch.pars}`,
      )
      .replace('#include <color_fragment>', `#include <color_fragment>\n${RELIEF_READ}\n${patch.color}`)
      .replace('#include <normal_fragment_maps>', '#include <normal_fragment_maps>\n\tnormal = normalize( normalMatrix * ( mat3( vRockTurnX, vRockTurnY, vRockTurnZ ) * reliefNormal ) );');
    fragment = fragment.replace('#include <lights_fragment_begin>', bodyShaded());
    if (patch.fragment) fragment = patch.fragment(fragment);
    shader.fragmentShader = fragment;
  };
}

/**
 * three.js's lights with the sun kept off a side of the body that is turned away from it: a
 * relief's slope there may lean into the sun, but the body stands between them, and lit it would
 * stand as a bright fleck in the shade. Fades over the mesh's own terminator, where a crater's
 * rim still catches the light.
 */
function bodyShaded(): string {
  const call = 'getDirectionalLightInfo( directionalLight, directLight );';
  const lights = THREE.ShaderChunk.lights_fragment_begin;
  if (!lights.includes(call)) throw new Error("three.js's lights ask for the sun otherwise");
  return lights.replace(call, `${call}\n\t\tdirectLight.color *= smoothstep( -0.05, 0.12, dot( nonPerturbedNormal, directLight.direction ) );`);
}

const RELIEF_PARS = /* glsl */ `
uniform samplerCube reliefMap;
uniform vec3 reliefAxes;
uniform sampler2D reliefDetail;
uniform float reliefDetailStrength;
uniform float reliefDetailTile;
uniform vec2 reliefDetailFade;
varying vec3 vRockPosition;
varying vec3 vRockFacing;
varying vec3 vRockTurnX;
varying vec3 vRockTurnY;
varying vec3 vRockTurnZ;
varying float vRockFracture;
uniform sampler2D reliefBreakMap;
uniform float reliefBreakTile;
uniform float reliefBreakStrength;
`;

/** The relief map's texel and normal (kept for normal_fragment_maps), with the detail tile's tilt and its b up close. */
const RELIEF_READ = /* glsl */ `
	vec4 reliefTexel = textureCube( reliefMap, normalize( vRockPosition / reliefAxes ) );
	vec3 reliefNormal = normalize( reliefTexel.xyz * 2.0 - 1.0 );
	float reliefNear = 0.0;
	float reliefTile = 0.5;
	// the drawn face's own facing, from the point's change over the screen: the mesh's normals are rounded over its edges, and a narrow side weighed by them would be laid on along its length and smeared
	vec3 reliefFace = normalize( cross( dFdx( vRockPosition ), dFdy( vRockPosition ) ) + vec3( 1e-9 ) );
#ifdef RELIEF_DETAIL
	// sampled everywhere, never inside a branch, so the mipmaps' choice stays well defined; fading by distance
	reliefNear = 1.0 - smoothstep( reliefDetailFade.x, reliefDetailFade.y, length( vViewPosition ) );
	vec3 reliefWeights = pow( abs( reliefFace ), vec3( 4.0 ) );
	reliefWeights /= reliefWeights.x + reliefWeights.y + reliefWeights.z;
	vec3 reliefAt = vRockPosition / reliefDetailTile;
	vec4 reliefAlongX = texture2D( reliefDetail, reliefAt.yz );
	vec4 reliefAlongY = texture2D( reliefDetail, reliefAt.xz );
	vec4 reliefAlongZ = texture2D( reliefDetail, reliefAt.xy );
	vec3 reliefTilt = reliefWeights.x * vec3( 0.0, reliefAlongX.xy * 2.0 - 1.0 ) + reliefWeights.y * vec3( reliefAlongY.x * 2.0 - 1.0, 0.0, reliefAlongY.y * 2.0 - 1.0 ) + reliefWeights.z * vec3( reliefAlongZ.xy * 2.0 - 1.0, 0.0 );
	reliefNormal = normalize( reliefNormal + reliefTilt * reliefDetailStrength * reliefNear );
	reliefTile = reliefWeights.x * reliefAlongX.b + reliefWeights.y * reliefAlongY.b + reliefWeights.z * reliefAlongZ.b;
#endif
	float reliefFracture = vRockFracture;
	float reliefBreak = 0.5;
#ifdef RELIEF_PIECE
	{
		// a fracture face: its own facing, tilted by the break tile laid on from three sides; sampled everywhere, never in a branch, for the mipmaps
		vec3 breakFacing = normalize( vRockFacing );
		vec3 breakWeights = pow( abs( breakFacing ), vec3( 4.0 ) );
		breakWeights /= breakWeights.x + breakWeights.y + breakWeights.z;
		vec3 breakAt = vRockPosition / reliefBreakTile;
		vec4 breakAlongX = texture2D( reliefBreakMap, breakAt.yz );
		vec4 breakAlongY = texture2D( reliefBreakMap, breakAt.xz );
		vec4 breakAlongZ = texture2D( reliefBreakMap, breakAt.xy );
		vec3 breakTilt = breakWeights.x * vec3( 0.0, breakAlongX.xy * 2.0 - 1.0 ) + breakWeights.y * vec3( breakAlongY.x * 2.0 - 1.0, 0.0, breakAlongY.y * 2.0 - 1.0 ) + breakWeights.z * vec3( breakAlongZ.xy * 2.0 - 1.0, 0.0 );
		reliefNormal = normalize( mix( reliefNormal, normalize( breakFacing + breakTilt * reliefBreakStrength ), reliefFracture ) );
		reliefBreak = mix( 0.5, breakWeights.x * breakAlongX.b + breakWeights.y * breakAlongY.b + breakWeights.z * breakAlongZ.b, reliefFracture );
	}
#endif
`;

/**
 * Patches a rock's material to shade with its relief map (see reliefMap, patchRelief): the
 * normal and the shade come from the map, the worlds' ground lies over it (see rockLayers), fresh material takes the composition's fresh tint;
 * `closeUp` for the meshes drawn near, which lay the shared detail map (see detailMap) over it:
 * the smallest craters and boulders.
 */
export function applyRockRelief(material: THREE.MeshStandardMaterial, index: number, closeUp: boolean, piece = false) {
  const recipe = rockRecipe(index);
  patchRelief(material, {
    piece,
    kind: 'rock',
    map: reliefMap(index),
    axes: recipe.axes.clone(),
    detail: closeUp ? detailMap() : null,
    strength: ROCK_DETAIL,
    uniforms: rockUniforms(index),
    pars: `${ROCK_PARS}\n${LAYER_PARS}`,
    color: `${rockLayers(closeUp)}\n${ROCK_RELIEF_COLOR}\n\tdiffuseColor.rgb *= rockLayer;`,
    fragment: (source) => source.replace('#include <lights_fragment_end>', `#include <lights_fragment_end>\n${heldGlint(ROCK_GLINT)}`),
    textures: LAYER_UNIFORMS,
  });
}

/** What ROCK_RELIEF_COLOR declares besides what every relief map's material has: the tint of fresh material. */
const ROCK_PARS = 'uniform vec3 rockFresh;';

/** The uniforms ROCK_PARS declares, for a rock shape. */
function rockUniforms(index: number): Record<string, THREE.IUniform> {
  return { rockFresh: { value: new THREE.Vector3(...rockRecipe(index).composition.fresh) } };
}

/** The textures rockLayers lays on a mesh (a billboard, seen from afar, goes without), made only once a rock's program is, never where nothing is drawn. */
const LAYER_PARS = 'uniform sampler2D rockSoil;\nuniform sampler2D rockPhoto;';
const LAYER_UNIFORMS = {
  get rockSoil() {
    return { value: soilTexture('dust') };
  },
  get rockPhoto() {
    return { value: groundPhoto('1k') };
  },
};

/**
 * The scales the worlds' small relief (see world/soil: craters with raised rims, stones, soft
 * swells) is laid on a rock at, in units of its own unscaled frame (a rock of the field some 2,000
 * across and drawn 2.5 to 7 times as large), and how strong its slopes show: a rock is as old and
 * as battered as a moon's ground. The finer one only on the meshes drawn near.
 */
const SOIL_LAYERS = [
  { tile: 1500, strength: 0.95 },
  { tile: 430, strength: 0.55 },
] as const;
/** From which share of a tile a pixel spans a layer fades, and at which it is gone, so nothing glitters or stands in rows on a far rock. */
const SOIL_FADE = [0.012, 0.05] as const;
/** How wide the photograph of the Moon's surface lies on a rock (its own frame), its mean (linear), and how strongly its tones show. */
const PHOTO_TILE = 1900;
const PHOTO_MEAN = 0.15;
const PHOTO_CONTRAST = 0.7;
/** How dark a hollow of the soil is and how light a rim. */
const SOIL_HOLLOW = 0.35;

/** Lays the worlds' ground on a rock from three sides, weighed by the mesh's facing: leans `reliefNormal` by the soil's slopes and gives `rockLayer`, the tone of the hollows and of the photograph (about 1); none of it on a piece's fresh fracture face. */
function rockLayers(closeUp: boolean): string {
  const sides = [['x', 'yz', 'vec3( 0.0, at.x, at.y )'], ['y', 'xz', 'vec3( at.x, 0.0, at.y )'], ['z', 'xy', 'vec3( at.x, at.y, 0.0 )']] as const;
  const layers = SOIL_LAYERS.slice(0, closeUp ? 2 : 1);
  return /* glsl */ `
	float rockLayer = 1.0;
	{
		vec3 rockSides = pow( abs( reliefFace ), vec3( 6.0 ) );
		rockSides /= rockSides.x + rockSides.y + rockSides.z;
		vec3 rockX = dFdx( vRockPosition ), rockY = dFdy( vRockPosition );
		float rockPixel = max( length( rockX ), length( rockY ) );
		vec3 rockLean = vec3( 0.0 );
		float rockOpen = 0.0;
		float rockTone = 0.0;
${layers.map(({ tile }, k) => `		float rockShown${k} = 1.0 - smoothstep( ${SOIL_FADE[0]}, ${SOIL_FADE[1]}, rockPixel / ${tile.toFixed(1)} );`).join('\n')}
${sides.map(([side, axes, lean], s) => `		if ( rockSides.${side} > 0.03 ) {
			vec3 at;
${layers.map(({ tile, strength }, k) => `			at = textureGrad( rockSoil, vRockPosition.${axes} / ${tile.toFixed(1)} + ${(0.31 * k + 0.23 * s).toFixed(2)}, rockX.${axes} / ${tile.toFixed(1)}, rockY.${axes} / ${tile.toFixed(1)} ).rgb * 2.0 - 1.004;
			rockLean += rockSides.${side} * rockShown${k} * ${(strength * SOIL_STEEPEST).toFixed(3)} * ${lean};
			rockOpen += rockSides.${side} * rockShown${k} * at.z;`).join('\n')}
			rockTone += rockSides.${side} * textureGrad( rockPhoto, vRockPosition.${axes} / ${PHOTO_TILE.toFixed(1)} + ${(0.17 + 0.29 * s).toFixed(2)}, rockX.${axes} / ${PHOTO_TILE.toFixed(1)}, rockY.${axes} / ${PHOTO_TILE.toFixed(1)} ).g;
		}`).join('\n')}
		rockTone = pow( max( rockTone, 0.0 ) / ${PHOTO_MEAN.toFixed(3)}, ${PHOTO_CONTRAST.toFixed(2)} );
		float rockOld = 1.0 - reliefFracture;
		// a face seen edge-on from the rock's middle holds the relief map only drawn out along it: the mesh's own facing there, and the layers alone
		float rockSquare = max( smoothstep( 0.2, 0.55, abs( dot( reliefFace, normalize( vRockPosition ) ) ) ), reliefFracture );
		reliefNormal = normalize( mix( normalize( vRockFacing ), reliefNormal, rockSquare ) );
		reliefTexel.a = mix( 0.47, reliefTexel.a, rockSquare );
		reliefNormal = normalize( reliefNormal - rockOld * rockLean );
		rockLayer = mix( 1.0, clamp( rockTone, 0.35, 2.2 ) * clamp( 1.0 + ${SOIL_HOLLOW.toFixed(2)} * rockOpen, 0.4, 1.4 ), rockOld );
	}`;
}

/** How bright a fresh fracture face is against the weathered surface (the multiplier of the composition's color, before the break tile's grain): pale, unweathered rock, wholly in the fresh tint. */
const ROCK_BREAK = 1.45;

/**
 * What a billboard (see view/impostor) states before the meshes' color code, which reads it as
 * the relief's code states it for a piece (see RELIEF_READ): a whole shape, no fracture face.
 */
export const WHOLE_SHAPE = /* glsl */ `
	float reliefFracture = 0.0;
	float reliefBreak = 0.5;
`;

/** The relief's shade worked into the rock's color, the grain of the detail tile on it up close, fresh material tinted; on a piece's fracture face the fresh break's paler color and its grain instead. */
const ROCK_RELIEF_COLOR = /* glsl */ `
	float rockMultiplier = mix( reliefTexel.a * 2.0 * mix( 1.0, reliefTile * 2.0, reliefNear ), ${ROCK_BREAK.toFixed(2)} * reliefBreak * 2.0, reliefFracture );
	float rockFreshness = max( clamp( ( rockMultiplier - 1.0 ) * 1.5, 0.0, 1.0 ), reliefFracture );
	diffuseColor.rgb *= rockMultiplier * mix( vec3( 1.0 ), rockFresh, rockFreshness );
`;

/** The brightest the sun glints on rock (linear, a white wall in the sun about 1): dust scatters its light, so a face it only grazes stays rock and never flares up white. */
const ROCK_GLINT = 0.12;

/** How strongly the detail map tilts a rock's normal up close. */
const ROCK_DETAIL = 1;

/**
 * One rock: a squashed or stretched ellipsoid broken along a dozen faces (see Facet), roughened
 * by fractal noise and pocked with craters, in its composition's color, shaded by its relief map (see applyRockRelief)
 * regardless of `detail`; `closeUp` for the meshes drawn near, which take the detail map too.
 */
export function createRock(index: number, detail: number, closeUp: boolean): THREE.Mesh {
  const mesh = new THREE.Mesh(rockGeometry(index, detail, true), rockMaterial(index, closeUp, false));
  mesh.name = `rock-${index}`;
  // which shape it is, for what is built onto it in its colors (see rockTone)
  mesh.userData.rockShape = index;
  return mesh;
}

/** A rock shape's material in its composition's color, shaded by its relief map (see applyRockRelief); `piece` for the pieces of a broken rock (see world/fracture). */
function rockMaterial(index: number, closeUp: boolean, piece: boolean): THREE.MeshStandardMaterial {
  const material = new THREE.MeshStandardMaterial(rockSurface(index));
  applyRockRelief(material, index, closeUp, piece);
  return material;
}

const pieceMaterials = new Map<string, THREE.MeshStandardMaterial>();

/** The material of the pieces of a broken rock of a shape (see world/fracture), near with `closeUp`: one for all its pieces, made once. */
export function rockPieceMaterial(index: number, closeUp: boolean): THREE.MeshStandardMaterial {
  const key = `${index}:${closeUp}`;
  return pieceMaterials.get(key) ?? pieceMaterials.set(key, rockMaterial(index, closeUp, true)).get(key)!;
}

/**
 * A rock's shape at a detail: the sphere's vertices moved onto its surface, those near an edge onto it (see ontoEdge); with `drawn` also
 * its normals, which only a mesh that is drawn needs (its color and fine relief come from its
 * relief map, see applyRockRelief).
 */
export function rockGeometry(index: number, detail: number, drawn: boolean): THREE.BufferGeometry {
  const recipe = rockRecipe(index);
  const noise = new Noise(recipe.noiseSeed);
  const geometry = sphere(detail).clone();
  const position = geometry.attributes.position;
  const direction = new THREE.Vector3();
  const point = new THREE.Vector3();
  // a third of the way to the next vertex (an icosahedron's edge spans 1.107 rad): never two onto the same point
  const snap = (0.33 * 1.107) / (detail + 1);
  for (let i = 0; i < position.count; i++) {
    direction.fromBufferAttribute(position, i).normalize();
    ontoEdge(recipe, direction, snap);
    surfacePoint(noise, recipe, direction, point);
    position.setXYZ(i, point.x, point.y, point.z);
  }
  if (drawn) geometry.computeVertexNormals();
  geometry.computeBoundingBox();
  geometry.computeBoundingSphere();
  return geometry;
}

/**
 * The rock shapes of the asteroid field, identical on every client; with a lower detail,
 * the same shapes for rocks so far away that even their coarse silhouette barely shows.
 * `closeUp` for the meshes drawn near: they lay the detail map over their relief (see applyRockRelief).
 */
export function createRocks(detail = DETAIL, closeUp = false): THREE.Mesh[] {
  return Array.from({ length: ROCK_COUNT }, (_, i) => createRock(i, detail, closeUp));
}

/** Never drawn: the material of the shapes only the collisions measure. */
const UNDRAWN = new THREE.MeshBasicMaterial();

/**
 * The rock shapes as the collisions measure them (see world/surface): their vertices only, in
 * full detail by default, without colors, normals or a material of their own, as nobody draws them.
 */
export function createRockShapes(detail = DETAIL): THREE.Mesh[] {
  return Array.from({ length: ROCK_COUNT }, (_, i) => {
    const mesh = new THREE.Mesh(rockGeometry(i, detail, false), UNDRAWN);
    mesh.name = `rock-shape-${i}`;
    return mesh;
  });
}

/**
 * Edge length, in cells, of each view of a shape's billboard (see impostorShape): about a cell a
 * pixel where the belt's largest rocks show biggest as billboards (90 px across), its mipmaps
 * calming the smaller ones.
 */
export const IMPOSTOR_RES = 48;
/** Cells along an edge of each of the 6 faces of the table of a shape's bump that the billboard's rays are marched through (about 2.8° a cell). */
const BUMP_CELLS = 32;
/** The quad reaches this much beyond the farthest the table finds the surface: the surface may reach a little farther between its cells. */
const QUAD_MARGIN = 1.08;
/** Steps a ray takes through the sphere the shape fits in; then halvings to its first hit, and to where it passes the surface closest. */
const MARCH_STEPS = 12;
const MARCH_REFINE = 6;
/** How far a cell's alpha lies from 0.5 per cell of the view it lies inside (more) or outside (less) the silhouette: the edge's ramp spans four cells, so filtering finds it between them. */
export const EDGE_SLOPE = 0.25;

/** What a shape's billboards share whatever they are painted (see impostorShape): the quad, half its edge, the views. */
interface ImpostorShape {
  geometry: THREE.BufferGeometry;
  radius: number;
  atlas: THREE.DataArrayTexture;
}

const impostorShapes = new Map<number, ImpostorShape>();

/**
 * A shape's bump (see surfaceSample, the very one its meshes' vertices take) on a table of
 * BUMP_CELLS² cells on each face of a cube, read bilinearly between them by the direction
 * (x, y, z) on the shape's ellipsoid, any length; the farthest the table finds the surface
 * from the center (units), and its highest bump.
 */
function bumpTable(recipe: RockRecipe): { bump: (x: number, y: number, z: number) => number; reach: number; highest: number } {
  const N = BUMP_CELLS;
  const noise = new Noise(recipe.noiseSeed);
  const table = new Float32Array(6 * N * N);
  const d = new THREE.Vector3();
  let reach = 0, highest = -Infinity;
  for (let face = 0; face < 6; face++) {
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        cubeDirection(face, (i + 0.5) / N, (j + 0.5) / N, d).normalize();
        const bump = surfaceSample(noise, recipe, d).bump;
        table[(face * N + j) * N + i] = bump;
        reach = Math.max(reach, hypot(d.x * recipe.axes.x, d.y * recipe.axes.y, d.z * recipe.axes.z) * (1 + bump));
        highest = Math.max(highest, bump);
      }
    }
  }
  const at = { face: 0, s: 0, t: 0 };
  const probe = new THREE.Vector3();
  const bump = (x: number, y: number, z: number) => {
    cubeTexel(probe.set(x, y, z), at);
    let fx = at.s * N - 0.5, fy = at.t * N - 0.5;
    fx = fx < 0 ? 0 : fx > N - 1 ? N - 1 : fx;
    fy = fy < 0 ? 0 : fy > N - 1 ? N - 1 : fy;
    const i = fx >= N - 1 ? N - 2 : fx | 0, j = fy >= N - 1 ? N - 2 : fy | 0;
    const u = fx - i, v = fy - j, o = (at.face * N + j) * N + i;
    return (table[o] * (1 - u) + table[o + 1] * u) * (1 - v) + (table[o + N] * (1 - u) + table[o + N + 1] * u) * v;
  };
  return { bump, reach, highest };
}

/**
 * The views of a shape's billboards (see view/impostor), IMPOSTOR_VIEWS layers of IMPOSTOR_RES²
 * cells, mipmapped, and what else they share. Each cell's ray, from the view's direction
 * through the cell's center, is marched through the shape's bump (see bumpTable): where it first
 * meets the surface, the cell holds the direction its relief map is read in there (rgb, encoded
 * as 0.5 + 0.5 · d), and where it misses, the direction where it passes the surface closest, so
 * filtering across the silhouette blends neighbouring places of the surface. Its alpha says how
 * far (in cells, EDGE_SLOPE a cell) inside or outside the silhouette it lies, 0.5 on it, so the
 * silhouette is found between the cells however much the billboard is magnified. Baked once per
 * shape and shared by the billboards of rock and ice.
 */
function impostorShape(index: number): ImpostorShape {
  const known = impostorShapes.get(index);
  if (known) return known;
  const recipe = rockRecipe(index);
  const { axes } = recipe;
  const { bump, reach, highest } = bumpTable(recipe);
  const radius = reach * QUAD_MARGIN;
  const cell = (2 * radius) / IMPOSTOR_RES;
  const R = IMPOSTOR_RES;
  const data = new Uint8Array(IMPOSTOR_VIEWS * R * R * 4);
  // the shape lies within its ellipsoid grown by its highest bump (a little more, between the table's cells)
  const bound = (1 + Math.max(0, highest)) * 1.02;

  // the ray through a cell: its point across the view (l) and the view's direction (v); a point
  // `s` along it (from the plane through the center, towards the camera) lies outside the surface
  // by `outside(s)` on the shape's ellipsoid (negative inside), where `w` is that point divided by
  // the axes and `scale` the units one of those spans there
  let lx = 0, ly = 0, lz = 0, vx = 0, vy = 0, vz = 0, wx = 0, wy = 0, wz = 0, scale = 1;
  const outside = (s: number): number => {
    const px = lx + vx * s, py = ly + vy * s, pz = lz + vz * s;
    wx = px / axes.x;
    wy = py / axes.y;
    wz = pz / axes.z;
    const w = Math.sqrt(wx * wx + wy * wy + wz * wz);
    if (w < 1e-9) return -1;
    scale = Math.sqrt(px * px + py * py + pz * pz) / w;
    return w - 1 - bump(wx, wy, wz);
  };
  const encode = (o: number, alpha: number) => {
    const w = Math.sqrt(wx * wx + wy * wy + wz * wz) || 1;
    data[o] = Math.round((wx / w) * 127.5 + 127.5);
    data[o + 1] = Math.round((wy / w) * 127.5 + 127.5);
    data[o + 2] = Math.round((wz / w) * 127.5 + 127.5);
    data[o + 3] = alpha;
  };
  /** A cell's alpha from how far (in its own units on the ellipsoid) the ray passes outside the surface at most, negative where it goes in. */
  const edge = (gap: number) => Math.min(1, Math.max(0, 0.5 - (EDGE_SLOPE * gap * scale) / cell)) * 255;

  impostorViews().forEach(({ direction: view, right, up }, layer) => {
    vx = view.x;
    vy = view.y;
    vz = view.z;
    const bx = vx / axes.x, by = vy / axes.y, bz = vz / axes.z;
    const bb = bx * bx + by * by + bz * bz;
    for (let j = 0; j < R; j++) {
      const v = (((j + 0.5) / R) * 2 - 1) * radius;
      for (let i = 0; i < R; i++) {
        const u = (((i + 0.5) / R) * 2 - 1) * radius;
        lx = right.x * u + up.x * v;
        ly = right.y * u + up.y * v;
        lz = right.z * u + up.z * v;
        const o = ((layer * R + j) * R + i) * 4;
        // where the ray meets the bounding ellipsoid: on the ellipsoid's own scale it is a + b·s
        const ax = lx / axes.x, ay = ly / axes.y, az = lz / axes.z;
        const ab = ax * bx + ay * by + az * bz;
        const nearest = -ab / bb;
        const gap = nearest * nearest - (ax * ax + ay * ay + az * az - bound * bound) / bb;
        if (gap <= 0) {
          // it misses the shape: transparent, pointing where the ray passes the surface closest
          encode(o, Math.min(127, Math.round(edge(outside(nearest)))));
          continue;
        }
        // march through the bounding ellipsoid, from the camera's side to the far one
        const half = Math.sqrt(gap);
        const top = nearest + half;
        const step = (2 * half) / MARCH_STEPS;
        let closest = Infinity, closestK = 0, firstK = -1;
        for (let k = 0; k <= MARCH_STEPS; k++) {
          const f = outside(top - k * step);
          if (f < closest) {
            closest = f;
            closestK = k;
          }
          if (f < 0 && firstK < 0) firstK = k;
        }
        let closestS = top - closestK * step;
        if (firstK < 0) {
          // where it passes the surface closest, between the steps around the closest one (a golden section search)
          let lo = top - Math.min(MARCH_STEPS, closestK + 1) * step, hi = top - Math.max(0, closestK - 1) * step;
          for (let r = 0; r < MARCH_REFINE; r++) {
            const a = hi - (hi - lo) * 0.618, b = lo + (hi - lo) * 0.618;
            if (outside(a) < outside(b)) hi = b;
            else lo = a;
          }
          const f = outside((lo + hi) / 2);
          if (f < closest) {
            closest = f;
            closestS = (lo + hi) / 2;
          }
          if (closest >= 0) {
            outside(closestS);
            encode(o, Math.min(127, Math.round(edge(closest))));
            continue;
          }
          firstK = closestK;
        }
        outside(closestS);
        const alpha = Math.max(129, Math.round(edge(closest)));
        // the first hit: halvings between the last step outside and the first inside
        let outer = top - Math.max(0, firstK - 1) * step, inner = firstK === closestK ? closestS : top - firstK * step;
        for (let r = 0; r < MARCH_REFINE; r++) {
          const mid = (outer + inner) / 2;
          if (outside(mid) < 0) inner = mid;
          else outer = mid;
        }
        outside(inner);
        encode(o, alpha);
      }
    }
  });

  const atlas = new THREE.DataArrayTexture(data, R, R, IMPOSTOR_VIEWS);
  atlas.colorSpace = THREE.NoColorSpace;
  atlas.magFilter = THREE.LinearFilter;
  atlas.minFilter = THREE.LinearMipmapLinearFilter;
  atlas.generateMipmaps = true;
  atlas.needsUpdate = true;
  const shape = { geometry: impostorGeometry(radius), radius, atlas };
  impostorShapes.set(index, shape);
  return shape;
}

/**
 * Bakes the views of every shape's billboards (see impostorShape) ahead of their materials:
 * those read the relief maps, these do not, so they bake here while the workers bake the maps.
 */
export function bakeImpostors() {
  for (let i = 0; i < ROCK_COUNT; i++) impostorShape(i);
}

/** A billboard of a shape (see impostorShape), painted as `look` says (see view/impostor). */
export function shapeImpostor(index: number, look: ImpostorLook): THREE.Mesh {
  const { geometry, atlas, radius } = impostorShape(index);
  return new THREE.Mesh(geometry, impostorMaterial(atlas, radius, look));
}

/** What a rock shape's standard material is made of, its meshes' and its billboard's alike: its composition's color (linear), roughness and metalness. */
function rockSurface(index: number): { color: THREE.Color; roughness: number; metalness: number } {
  const { color, roughness, metalness } = rockRecipe(index).composition;
  return { color: new THREE.Color().setRGB(...color, THREE.LinearSRGBColorSpace), roughness, metalness };
}

const impostors = new Map<number, THREE.Mesh>();

/**
 * A billboard template for a rock shape (see view/impostor): its views, painted from its relief
 * map as its meshes paint it (ROCK_RELIEF_COLOR). Built once per shape and cloned (sharing
 * geometry and material) for every field rock and belt instance of it.
 */
function rockImpostor(index: number): THREE.Mesh {
  let impostor = impostors.get(index);
  if (impostor) return impostor;
  impostor = shapeImpostor(index, {
    ...rockSurface(index),
    relief: reliefMap(index),
    pars: ROCK_PARS,
    chunk: WHOLE_SHAPE + ROCK_RELIEF_COLOR,
    uniforms: rockUniforms(index),
  });
  impostor.name = `rock-impostor-${index}`;
  impostors.set(index, impostor);
  return impostor;
}

/** A billboard template for every rock shape (see rockImpostor), in shape order, reused by the field's rocks and the belt; after the relief maps are baked (see bakeReliefMaps). */
export function createImpostors(): THREE.Mesh[] {
  return Array.from({ length: ROCK_COUNT }, (_, i) => rockImpostor(i));
}

