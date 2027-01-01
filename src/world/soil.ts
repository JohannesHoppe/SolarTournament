import * as THREE from 'three';
import { cos, exp, sin } from '../detmath';
import { Randomizer } from '../random';

/**
 * The small relief of a world's ground, what the light of a low sun draws on it, of three kinds: the
 * dust of the old rocky bodies (small craters with raised rims, stones, soft swells) and the
 * young ice of the active moons (cracks between plates pushed up against each other, blocks,
 * hardly a crater) and the sand of the worlds that bury or stop what falls on them (Titan under its
 * thick air, Io under its volcanoes: ripples laid by the wind, no crater); and of a fourth, the
 * bare rock of a steep face (beds, buttresses, joints), whose tile stands upright; as a tile of slopes (how steep the ground rises
 * along x and z) and hollows, baked once from a fixed seed and laid on at four scales that
 * never line up. A ground's shader (see groundMaterial in world/boneyard, horizonMesh in
 * world/horizon) leans its normal by the slopes and darkens the hollows, where less of the sky's
 * light falls; a texture's mipmaps average the slopes to a flat ground far away, so nothing
 * glitters there. Looks only: the collisions take the ground's relief itself.
 */

/** Edge of the tile (texels). */
export const SOIL_SIZE = 1024;
const SOIL_SEED = 258431;
/** The steepest slope the tile holds (rise over run), at its bytes' ends. */
export const SOIL_STEEPEST = 1.2;

/** What a ground's small relief is made of: a rocky body's dust, an active moon's young ice, wind-laid sand, or the bare rock of a steep face. */
export type SoilKind = 'dust' | 'ice' | 'sand' | 'rock';

/** Smooth noise in [-1, 1] of `cells` cells over a tile, wrapping at its edges, from the seeded values `r` gives. */
function wrappedNoise(r: Randomizer, cells: number): (x: number, y: number) => number {
  const values = Float32Array.from({ length: cells * cells }, () => r.range(-1, 1));
  return (x, y) => {
    const xi = Math.floor(x * cells);
    const yi = Math.floor(y * cells);
    const [fx, fy] = [x * cells - xi, y * cells - yi];
    const [u, v] = [fx * fx * (3 - 2 * fx), fy * fy * (3 - 2 * fy)];
    const at = (i: number, j: number) => values[(j % cells) * cells + (i % cells)];
    return (at(xi, yi) * (1 - u) + at(xi + 1, yi) * u) * (1 - v) + (at(xi, yi + 1) * (1 - u) + at(xi + 1, yi + 1) * u) * v;
  };
}

/** The ice's plates over a tile: PLATES middles from the seed; a point's nearest two tell how far it lies from a crack. */
const PLATES = 90;
const PLATE_CELLS = 5;
function icePlates(r: Randomizer, size: number, heights: Float32Array) {
  const plates = Array.from({ length: PLATES }, () => [r.range(0, 1), r.range(0, 1), r.range(-1, 1)] as const);
  const [bend, bend2, open] = [wrappedNoise(r, 9), wrappedNoise(r, 9), wrappedNoise(r, 6)];
  const apart = (d: number) => d - Math.round(d);
  // the plates by the cell of a coarse grid their middle lies in: a point's nearest two are looked for in its cell and those round it
  const cells = Array.from({ length: PLATE_CELLS * PLATE_CELLS }, () => [] as (typeof plates)[number][]);
  const cellOf = (at: number) => ((Math.floor(at * PLATE_CELLS) % PLATE_CELLS) + PLATE_CELLS) % PLATE_CELLS;
  for (const plate of plates) cells[cellOf(plate[1]) * PLATE_CELLS + cellOf(plate[0])].push(plate);
  const round = cells.map((_, k) => {
    const [cx, cy] = [k % PLATE_CELLS, Math.floor(k / PLATE_CELLS)];
    return [-1, 0, 1].flatMap((dy) => [-1, 0, 1].flatMap((dx) => cells[((cy + dy + PLATE_CELLS) % PLATE_CELLS) * PLATE_CELLS + ((cx + dx + PLATE_CELLS) % PLATE_CELLS)]));
  });
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      // the cracks wander, and most of them lie closed under the frost
      const [pu, pv] = [u + 0.05 * bend(u, v), v + 0.05 * bend2(u, v)];
      const shown = Math.max(0, Math.min(1, open(u, v) * 2.4 - 0.35));
      let near = 9;
      let next = 9;
      let lift = 0;
      for (const [a, b, up] of round[cellOf(pv) * PLATE_CELLS + cellOf(pu)]) {
        const [dx, dy] = [apart(pu - a), apart(pv - b)];
        const d = dx * dx + dy * dy;
        if (d < near) [next, near, lift] = [near, d, up];
        else if (d < next) next = d;
      }
      const edge = (Math.sqrt(next) - Math.sqrt(near)) * size;
      // a crack with its lips pushed up on both sides, the plate itself a little higher or lower
      const k = size / 1024;
      heights[y * size + x] += k * (shown * (-5 * exp(-(edge * edge) / (10 * k * k)) + 2.6 * exp(-((edge / k - 8) * (edge / k - 8)) / 50)) + 1.6 * lift * Math.min(1, edge / (40 * k)));
    }
  }
}

/** The wind's ripples over a tile: crests across the wind, wandering and forking, a gentle side to the wind and a steep one behind, fading out in places. */
function sandRipples(r: Randomizer, size: number, heights: Float32Array) {
  const [bend, bend2, blown] = [wrappedNoise(r, 5), wrappedNoise(r, 17), wrappedNoise(r, 4)];
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      const at = 26 * u + 7 * v + 1.3 * bend(u, v) + 0.35 * bend2(u, v);
      const along = at - Math.floor(at);
      const crest = along < 0.72 ? along / 0.72 : (1 - along) / 0.28;
      heights[y * size + x] += size * 0.0042 * (crest * crest * (3 - 2 * crest) - 0.5) * Math.max(0.12, Math.min(1, 0.6 + 1.1 * blown(u, v)));
    }
  }
}

/** The beds a rock face's tile holds, from its foot to its top. */
const BEDS = 13;
/** How far a height lies over a bed's line, both as shares of a tile that wraps at its top. */
const aboveLine = (at: number, line: number) => (((at - line) % 1) + 1) % 1;
/** The bed a height (0 to 1) lies in: the one whose foot (`lines`, any of which may lie under the tile's edge) it stands over the least, round the wrap. */
export function bedAt(at: number, lines: readonly number[]): number {
  let bed = 0;
  for (let i = 1; i < lines.length; i++) if (aboveLine(at, lines[i]) < aboveLine(at, lines[bed])) bed = i;
  return bed;
}
/**
 * A face of rock over a tile, x along the wall and y up it: beds of uneven thickness standing out
 * or drawn back, each a ledge over the next, their lines sagging a little along the wall; joints
 * down through each bed at places of its own, wider where the rock is weak; buttresses and
 * clefts between them running up through all the beds.
 */
function rockFace(r: Randomizer, size: number, heights: Float32Array) {
  const [sag, bend, weak, worn] = [wrappedNoise(r, 4), wrappedNoise(r, 23), wrappedNoise(r, 7), wrappedNoise(r, 11)];
  const lines = Array.from({ length: BEDS }, (_, k) => (k + r.range(-0.36, 0.36)) / BEDS);
  const beds = lines.map(() => ({ out: r.range(-1, 1), joints: Array.from({ length: Math.floor(r.range(5, 14)) }, () => [r.range(0, 1), r.range(1.2, 4), r.range(0.2, 1), r.range(-0.03, 0.03)] as const) }));
  const ribs = Array.from({ length: 9 }, () => [r.range(0, 1), r.range(0.03, 0.09), r.range(0.4, 1), r.range(0, 1)] as const);
  const k = size / 1024;
  const ease = (t: number) => { const c = Math.max(0, Math.min(1, t)); return c * c * (3 - 2 * c); };
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const [u, v] = [x / size, y / size];
      const up = v + 0.02 * sag(u, v) + 0.004 * bend(u, v) + 2;
      const at = up - Math.floor(up);
      // the bed this height lies in, and how far over its foot
      const bed = bedAt(at, lines);
      const over = aboveLine(at, lines[bed]) * size;
      const [here, below] = [beds[bed].out, beds[(bed + BEDS - 1) % BEDS].out];
      let high = 9 * (below + (here - below) * ease(over / (7 * k)));
      // the foot of a bed eaten back under it
      high -= 2.6 * exp(-(over * over) / (18 * k * k));
      const soft = Math.max(0, 0.55 + 0.9 * weak(u, v));
      for (const [middle, wide, deep, lean] of beds[bed].joints) {
        const d = u + 0.005 * bend(v, u) + (lean * over) / (size / BEDS) - middle;
        const off = (d - Math.round(d)) * size;
        if (Math.abs(off) < 4 * wide * k) high -= 7 * deep * soft * ease(over / (9 * k)) * exp(-(off * off) / (wide * wide * k * k));
      }
      for (const [middle, wide, deep, shift] of ribs) {
        // each wanders on its own way up, and comes and goes from bed to bed
        const d = u + 0.05 * sag((v + shift) % 1, middle) + 0.012 * bend(v, middle) - middle;
        const off = (d - Math.round(d)) / wide;
        if (Math.abs(off) < 2.5) high += 15 * deep * (0.75 + 0.75 * worn(middle, (v + shift) % 1)) * exp(-off * off);
      }
      heights[y * size + x] += k * high;
    }
  }
}

/** Craters a tile of each kind holds, by its edge in texels. */
const CRATERS: Record<SoilKind, number> = { dust: 0.42, ice: 0.03, sand: 0, rock: 0 };

/** A tile's heights (in texels), wrapping at its edges. */
export function soilHeights(kind: SoilKind = 'dust', size = SOIL_SIZE): Float32Array {
  const heights = new Float32Array(size * size);
  const r = new Randomizer(SOIL_SEED);
  const at = (x: number, y: number) => (((y % size) + size) % size) * size + (((x % size) + size) % size);
  /** Adds `shape` of the distance (in radii) round (x, y), out to `reach` radii. */
  const stamp = (x: number, y: number, radius: number, reach: number, shape: (d: number) => number) => {
    const out = Math.ceil(radius * reach);
    for (let dy = -out; dy <= out; dy++) {
      for (let dx = -out; dx <= out; dx++) {
        const d = Math.sqrt(dx * dx + dy * dy) / radius;
        if (d < reach) heights[at(Math.floor(x) + dx, Math.floor(y) + dy)] += shape(d);
      }
    }
  };
  // soft swells: waves of whole periods over the tile, so they wrap
  if (kind !== 'rock') for (let k = 0; k < 14; k++) {
    const [u, v] = [Math.floor(r.range(-7, 8)), Math.floor(r.range(-7, 8))];
    const phase = r.range(0, Math.PI * 2);
    const high = (size * 0.012) / (1 + Math.abs(u) + Math.abs(v));
    const wave = Float32Array.from({ length: size }, (_, i) => high * sin((i / size) * Math.PI * 2 + phase));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] += wave[(((u * x + v * y) % size) + size) % size];
  }
  // rough at every scale down to a few texels, so nothing looks smoothed over
  for (const [cells, high] of [[32, 3.2], [71, 1.7], [149, 0.95], [307, 0.5]] as const) {
    const noise = wrappedNoise(r, Math.round((cells * size) / 1024));
    for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) heights[y * size + x] += ((high * size) / 1024) * noise(x / size, y / size);
  }
  if (kind === 'ice') icePlates(r, size, heights);
  if (kind === 'sand') sandRipples(r, size, heights);
  if (kind === 'rock') {
    rockFace(r, size, heights);
    return heights;
  }
  // craters: many small, few large, from fresh and deep to worn nearly flat
  for (let k = 0; k < size * CRATERS[kind]; k++) {
    const u = r.nextFloat();
    const radius = size * (0.003 + 0.055 * u * u * u * u * u * u);
    const deep = radius * r.range(0.05, 0.36);
    stamp(r.range(0, size), r.range(0, size), radius, 2, (d) => (d < 1 ? deep * (d * d - 1) + deep * 0.3 * d * d * d * d : deep * 0.3 * exp(-((d - 1) * (d - 1)) / 0.09)));
  }
  // stones: lone ones and handfuls, half sunk in the ground
  for (let k = 0; k < size * 0.3; k++) {
    const x = r.range(0, size);
    const y = r.range(0, size);
    for (let n = 1 + Math.floor(5 * r.nextFloat() * r.nextFloat()); n > 0; n--) {
      const radius = size * (0.0012 + 0.004 * r.nextFloat() * r.nextFloat());
      const angle = r.range(0, Math.PI * 2);
      const off = n > 1 ? r.range(0, size * 0.025) : 0;
      stamp(x + cos(angle) * off, y + sin(angle) * off, radius, 1, (d) => radius * 0.75 * Math.sqrt(1 - d * d));
    }
  }
  return heights;
}

/** The tile of `kind` as the GPU reads it (RGBA): the slopes along x and y (red, green; a half is level, the ends SOIL_STEEPEST), and how open a point lies to the sky (blue; a half on level ground, less in a hollow, more on a rim). */
export function soilTile(kind: SoilKind = 'dust', size = SOIL_SIZE): Uint8Array {
  const heights = soilHeights(kind, size);
  const data = new Uint8Array(size * size * 4);
  const wrap = (k: number) => (k + size) % size;
  const byte = (value: number) => Math.max(0, Math.min(255, Math.round(value * 127 + 128)));
  // a hollow is a point under the mean of those round it, near and farther out
  const rings = [3, 9].map((out) => [[out, 0], [-out, 0], [0, out], [0, -out], [out, out], [-out, out], [out, -out], [-out, -out]].map(([x, y]) => [x, y, out] as const)).flat();
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const k = (y * size + x) * 4;
      const here = heights[y * size + x];
      let open = 0;
      for (const [dx, dy, out] of rings) open += (here - heights[wrap(y + dy) * size + wrap(x + dx)]) / out;
      data[k] = byte((heights[y * size + wrap(x + 1)] - heights[y * size + wrap(x - 1)]) / 2 / SOIL_STEEPEST);
      data[k + 1] = byte((heights[wrap(y + 1) * size + x] - heights[wrap(y - 1) * size + x]) / 2 / SOIL_STEEPEST);
      data[k + 2] = byte((open / rings.length) * 3);
      data[k + 3] = 255;
    }
  }
  return data;
}

/** Bakes the tile of `kind` in a background worker (up to seconds on a phone) and hands it to `done`; where workers are missing or fail, here and now. */
function bakeSoil(kind: SoilKind, done: (tile: Uint8Array) => void) {
  let worker: Worker;
  try {
    worker = new Worker(new URL('./soil.worker.ts', import.meta.url), { type: 'module' });
  } catch {
    done(soilTile(kind));
    return;
  }
  let finished = false;
  const finish = (tile: Uint8Array) => {
    if (finished) return;
    finished = true;
    worker.terminate();
    done(tile);
  };
  worker.onmessage = (event: MessageEvent<Uint8Array>) => finish(event.data);
  worker.onerror = worker.onmessageerror = () => finish(soilTile(kind));
  worker.postMessage(kind);
}

const tiles = new Map<SoilKind, THREE.DataTexture>();
/** The tile of `kind` as a texture, made once: level ground until its bake is done. */
export function soilTexture(kind: SoilKind = 'dust'): THREE.DataTexture {
  const made = tiles.get(kind);
  if (made) return made;
  const level = new Uint8Array(SOIL_SIZE * SOIL_SIZE * 4).fill(128);
  const tile = new THREE.DataTexture(level, SOIL_SIZE, SOIL_SIZE);
  tiles.set(kind, tile);
  tile.wrapS = tile.wrapT = THREE.RepeatWrapping;
  tile.magFilter = THREE.LinearFilter;
  tile.minFilter = THREE.LinearMipmapLinearFilter;
  tile.generateMipmaps = true;
  tile.anisotropy = 8;
  tile.needsUpdate = true;
  bakeSoil(kind, (baked) => {
    level.set(baked);
    tile.needsUpdate = true;
  });
  return tile;
}

/** The scales the tile is laid on at (units a tile: 23 m, 190 m, 1.5 km, 9 km), each turned against the others, and how strong its slopes show. */
const LAYERS = [
  { tile: 460, turn: 0.4, strength: 0.45 },
  { tile: 3800, turn: 1.9, strength: 0.5 },
  { tile: 30000, turn: 3.3, strength: 0.36 },
  { tile: 180000, turn: 5.1, strength: 0.2 },
] as const;
/** How dark a hollow is and how light a rim, at the tile's ends. */
const HOLLOW = 0.9;

/** Declared before main() of a ground's fragment shader. */
export const SOIL_UNIFORMS = 'uniform sampler2D soilMap;\n';
/** From which share of a tile a pixel spans a layer fades, and at which it is gone (a tile some 80 px wide, and 28): smaller, its repeats would stand in rows over the far ground as a grid. */
const LAYER_FADES = [0.012, 0.036] as const;
/** The same along the line of sight, where a flat ground is seen foreshortened: a layer fades from a tile some 7 px deep and is gone at 2.5, whose rows would weave a grid towards the horizon. */
const ROW_FADES = [0.15, 0.4] as const;
/** Reads the soil at `at` (a vec2, the ground's x and z in units), into soilSlope (rise over run along x and z) and soilOpen (what light the hollows keep, about 1). */
export const soilRead = (at: string) => `
  vec2 soilSlope = vec2(0.0);
  float soilOpen = 0.0;
  // what a pixel spans of the ground across the line of sight, and along it, where a flat ground is seen foreshortened
  vec2 soilSpans = vec2( length( dFdx( ${at} ) ), length( dFdy( ${at} ) ) );
  float soilPixel = min( soilSpans.x, soilSpans.y );
  float soilRow = max( soilSpans.x, soilSpans.y );
${LAYERS.map(({ tile: span, turn, strength }) => {
  const [c, s] = [cos(turn).toFixed(5), sin(turn).toFixed(5)];
  // the tile turned by `turn`: its slopes turned back into the ground's x and z
  return `  {
    vec2 g = ${at};
    vec3 soil = texture2D( soilMap, vec2( ${c} * g.x - ${s} * g.y, ${s} * g.x + ${c} * g.y ) / ${span.toFixed(1)} ).rgb * 2.0 - 1.004;
    soil *= 1.0 - smoothstep( ${LAYER_FADES[0]}, ${LAYER_FADES[1]}, soilPixel / ${span.toFixed(1)} );
    soil *= 1.0 - smoothstep( ${ROW_FADES[0]}, ${ROW_FADES[1]}, soilRow / ${span.toFixed(1)} );
    soilSlope += ${strength.toFixed(2)} * vec2( ${c} * soil.x + ${s} * soil.y, ${c} * soil.y - ${s} * soil.x );
    soilOpen += soil.z;
  }`;
}).join('\n')}
  soilSlope *= ${SOIL_STEEPEST.toFixed(2)};
  soilOpen = clamp( 1.0 + ${HOLLOW.toFixed(2)} * soilOpen, 0.45, 1.35 );`;
/** The sky's light on the ground shaped by the soil, after three.js has summed it: brighter on slopes that face the bright land to one side, darker in the hollows, so the relief shows in a shadow too. */
export const SOIL_SHADE = `
  reflectedLight.indirectDiffuse *= soilOpen * clamp( 1.0 + 1.6 * dot( soilSlope, vec2( 0.6, 0.8 ) ), 0.3, 1.9 );`;
/** Leans the normal by the soil's slopes, after three.js has read the maps' normals: on ground, none on a steep face, whose layers lie on it from the side. */
export const SOIL_NORMAL = `
  {
    float soilUp = smoothstep( 0.45, 0.75, inverseTransformDirection( normal, viewMatrix ).y );
    normal = normalize( normal - soilUp * ( viewMatrix * vec4( soilSlope.x, 0.0, soilSlope.y, 0.0 ) ).xyz );
  }`;

/** How far a shadow's edge strays on the ground's small relief (units for a slope of 1, 3 m). */
const RAGGED = 60;
/**
 * A ground's shadows on its small relief: the grid that throws them has straight edges as long as
 * its cells, and a low sun lays each out as a ruler's line. The place a pixel asks the shadow map
 * for is moved along the ground's own face by the soil's slopes there, so an edge runs over
 * hummocks and stones; along the face, never off it, so nothing shades itself. Takes a fragment
 * shader and gives it back; three.js's lights are laid out here, since it reads the shadow inside
 * them.
 */
export function raggedShadows(fragment: string): string {
  const call = 'directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ]';
  const lights = THREE.ShaderChunk.lights_fragment_begin;
  if (!lights.includes(call)) throw new Error("three.js's lights read a directional shadow otherwise");
  return fragment
    .replace('void main() {', `#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
uniform mat4 directionalShadowMatrix[ NUM_DIR_LIGHT_SHADOWS ];
#endif
void main() {`)
    .replace('#include <lights_fragment_begin>', `
  vec3 raggedUp = inverseTransformDirection( normalize( vNormal ), viewMatrix );
  vec2 raggedBy = soilSlope * ${RAGGED.toFixed(1)} * smoothstep( 0.45, 0.75, raggedUp.y );
  vec4 ragged = vec4( raggedBy.x, - dot( raggedUp.xz, raggedBy ) / max( raggedUp.y, 0.45 ), raggedBy.y, 0.0 );
${lights.replace(call, `${call} + directionalShadowMatrix[ i ] * ragged`)}`);
}

/** The scales the rock's tile is laid on a steep face at (units a tile: 60 m, 340 m, 1.7 km), and how strong its slopes show. */
const ROCK_LAYERS = [
  { tile: 1200, strength: 0.55 },
  { tile: 6800, strength: 0.75 },
  { tile: 34000, strength: 0.5 },
] as const;
/**
 * The rock's tile once more, small, for whoever stands before the face (units a tile, 7 m), how
 * strong its slopes and hollows show, and what a pixel spans of the face (units) where it begins
 * to fade and where it is gone: farther off it is neither seen nor read.
 */
const ROCK_NEAR = { tile: 140, strength: 0.5, open: 0.7, fades: [0.12, 0.45] } as const;
/** From which lean on a face is rock: none of it where its normal stands this high (37° steep), all of it from the second on (51°). */
const ROCK_FROM = [0.8, 0.63] as const;
/** How strongly a steep face of ice shows its beds beside one of rock: bright and glossy, it would break up into blotches in the sun. */
export const ICE_BOLD = 0.4;
/** Declared before main() of the fragment shader of a ground with steep faces. */
export const ROCK_UNIFORMS = 'uniform sampler2D rockMap;\nuniform mat3 normalMatrix;\n';
/**
 * A steep face made bare rock (see rockFace), after the soil is read: the tile stands upright on it
 * (its beds level, `at` the point and `up` its normal, both in the ground's own frame), read
 * along whichever of x and z it looks along less, both mixed at a corner. Gives `crag`, how much
 * of the face is rock, and `cragLean`, what leans its normal; `soilOpen` and `soilSlope` become
 * the rock's, close by with the tile's small relief once more (ROCK_NEAR), and the ground's color `plain` (its layers' mean) with dust on the ledges. `bold` scales how strongly the rock shows (see ICE_BOLD).
 */
export const rockRead = (at: string, up: string, plain: string, bold = 1) => `
  float crag = smoothstep( ${ROCK_FROM[0].toFixed(2)}, ${ROCK_FROM[1].toFixed(2)}, ${up}.y );
  vec3 cragLean = vec3( 0.0 );
  vec3 cragX = dFdx( ${at} ), cragY = dFdy( ${at} );
  if ( crag > 0.0 ) {
    vec2 cragSide = ${up}.xz * ${up}.xz;
    cragSide *= cragSide;
    cragSide /= cragSide.x + cragSide.y + 1e-6;
    float cragOpen = 0.0;
    vec3 rock;
${ROCK_LAYERS.map(({ tile: span, strength }, k) =>
  (['zy', 'xy'] as const).map((axes, side) => `    if ( cragSide.${'xy'[side]} > 0.04 ) {
      rock = textureGrad( rockMap, ${at}.${axes} / ${span.toFixed(1)} + ${(0.37 * k + 0.19 * side).toFixed(2)}, cragX.${axes} / ${span.toFixed(1)}, cragY.${axes} / ${span.toFixed(1)} ).rgb * 2.0 - 1.004;
      cragLean.${axes} += cragSide.${'xy'[side]} * ${(strength * SOIL_STEEPEST).toFixed(3)} * rock.xy;
      cragOpen += cragSide.${'xy'[side]} * rock.z;
    }`).join('\n'),
).join('\n')}
    cragLean *= ${bold.toFixed(2)};
    cragOpen *= ${bold.toFixed(2)};
    float cragNear = 1.0 - smoothstep( ${ROCK_NEAR.fades[0]}, ${ROCK_NEAR.fades[1]}, min( length( cragX ), length( cragY ) ) );
    if ( cragNear > 0.0 ) {
${(['zy', 'xy'] as const).map((axes, side) => `      if ( cragSide.${'xy'[side]} > 0.04 ) {
        rock = cragNear * ( textureGrad( rockMap, ${at}.${axes} / ${ROCK_NEAR.tile.toFixed(1)}, cragX.${axes} / ${ROCK_NEAR.tile.toFixed(1)}, cragY.${axes} / ${ROCK_NEAR.tile.toFixed(1)} ).rgb * 2.0 - 1.004 );
        cragLean.${axes} += cragSide.${'xy'[side]} * ${(ROCK_NEAR.strength * SOIL_STEEPEST).toFixed(3)} * rock.xy;
        cragOpen += cragSide.${'xy'[side]} * ${ROCK_NEAR.open.toFixed(2)} * rock.z;
      }`).join('\n')}
    }
    float cragLedge = smoothstep( 0.35, 0.8, normalize( ${up} - cragLean ).y );
    diffuseColor.rgb = mix( diffuseColor.rgb, ${plain} * mix( 1.12, 0.8, cragLedge ), crag );
    soilOpen = mix( soilOpen, clamp( 1.0 + 0.8 * cragOpen, 0.3, 1.45 ), crag );
    soilSlope = mix( soilSlope, cragLean.xz, crag );
  }`;
/** Leans a steep face's normal by its rock, after the soil has leaned it. */
export const ROCK_NORMAL = `
  normal = normalize( normal - crag * ( normalMatrix * cragLean ) );`;
