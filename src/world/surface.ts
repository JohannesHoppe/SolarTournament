import * as THREE from 'three';

/**
 * The shape of a rock as its collisions see it: for every direction from the rock's center,
 * how far its surface reaches, measured from the mesh itself, so a ship touches the rock where
 * it sees the rock. The directions are the cells of a cube's six faces (CELLS × CELLS each);
 * a cell keeps the farthest vertex in it, and a lookup blends the four nearest cells of its
 * face. Only additions, multiplications and divisions find a cell, and the rock meshes are the
 * same on every browser, so every browser measures the same surface. With 48 cells a face, a
 * ship gets at most 2 % of a rock's radius into its visible surface, and touches it a little
 * early only above a crater (a cell keeps the crater's rim): 1 % of the radius in the median.
 */
const CELLS = 48;

const corner = new THREE.Vector3();
const toLocal = new THREE.Matrix4();

/** A direction's face of the cube (0..5) and its two coordinates on that face (-1..1), written into `out`. */
function cubeFace(x: number, y: number, z: number, out: { face: number; s: number; t: number }) {
  const ax = Math.abs(x);
  const ay = Math.abs(y);
  const az = Math.abs(z);
  if (ax >= ay && ax >= az) {
    out.face = x >= 0 ? 0 : 1;
    out.s = y / ax;
    out.t = z / ax;
  } else if (ay >= az) {
    out.face = y >= 0 ? 2 : 3;
    out.s = x / ay;
    out.t = z / ay;
  } else {
    out.face = z >= 0 ? 4 : 5;
    out.s = x / az;
    out.t = y / az;
  }
  return out;
}

const cell = (s: number) => Math.min(CELLS - 1, Math.max(0, Math.floor(((s + 1) / 2) * CELLS)));
const where = { face: 0, s: 0, t: 0 };

/**
 * Two directions across `direction` (itself a unit vector), for estimating by finite
 * differences how a surface indexed by direction (a measured Surface, or an analytic one, e.g.
 * a rock's noise function) slopes there: used for collision normals and for baking a rock's
 * normal map alike.
 */
export function tangentDirections(direction: THREE.Vector3, side: THREE.Vector3, across: THREE.Vector3) {
  side.set(Math.abs(direction.x) < 0.9 ? 1 : 0, Math.abs(direction.x) < 0.9 ? 0 : 1, 0).cross(direction).normalize();
  across.crossVectors(direction, side);
}

/** The four cells a lookup blends, and how much each weighs. */
const nearest = { cell: [0, 0, 0, 0], weight: [0, 0, 0, 0] };

/** What the cells hold in the direction (x, y, z): the four nearest of its face, blended (they stay in `nearest`). */
function blend(radii: Float32Array, x: number, y: number, z: number): number {
  cubeFace(x, y, z, where);
  const gx = ((where.s + 1) / 2) * CELLS - 0.5;
  const gy = ((where.t + 1) / 2) * CELLS - 0.5;
  const i0 = Math.min(CELLS - 1, Math.max(0, Math.floor(gx)));
  const j0 = Math.min(CELLS - 1, Math.max(0, Math.floor(gy)));
  const i1 = Math.min(CELLS - 1, i0 + 1);
  const j1 = Math.min(CELLS - 1, j0 + 1);
  const fx = Math.min(1, Math.max(0, gx - i0));
  const fy = Math.min(1, Math.max(0, gy - j0));
  const base = where.face * CELLS * CELLS;
  const { cell, weight } = nearest;
  cell[0] = base + j0 * CELLS + i0;
  cell[1] = base + j0 * CELLS + i1;
  cell[2] = base + j1 * CELLS + i0;
  cell[3] = base + j1 * CELLS + i1;
  weight[0] = (1 - fx) * (1 - fy);
  weight[1] = fx * (1 - fy);
  weight[2] = (1 - fx) * fy;
  weight[3] = fx * fy;
  return radii[cell[0]] * weight[0] + radii[cell[1]] * weight[1] + radii[cell[2]] * weight[2] + radii[cell[3]] * weight[3];
}

/** Keeps a point (relative to the center) in the cell of `radii` it lies in, if it reaches farther than what the cell holds. */
function keepFarthest(radii: Float32Array, x: number, y: number, z: number) {
  const length = Math.sqrt(x * x + y * y + z * z);
  if (length < 1e-6) return;
  cubeFace(x, y, z, where);
  const index = where.face * CELLS * CELLS + cell(where.t) * CELLS + cell(where.s);
  radii[index] = Math.max(radii[index], Math.ceil(length));
}

/** Calls `visit` for every cell of every face (face, row, column, its index in the cells) and its eight neighbours and itself (di, dj from -1 to 1), the cell first with `start`. */
function eachCellAround(start: (f: number, j: number, i: number, index: number) => boolean, visit: (f: number, j: number, i: number, index: number, dj: number, di: number) => void) {
  for (let f = 0; f < 6; f++) {
    for (let j = 0; j < CELLS; j++) {
      for (let i = 0; i < CELLS; i++) {
        const index = f * CELLS * CELLS + j * CELLS + i;
        if (!start(f, j, i, index)) continue;
        for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) visit(f, j, i, index, dj, di);
      }
    }
  }
}

/** A coarse mesh leaves cells without a vertex: they take the mean of their filled neighbours on the face. */
function fillGaps(radii: Float32Array) {
  for (let pass = 0; pass < CELLS && radii.includes(0); pass++) {
    const before = radii.slice();
    let sum = 0;
    let filled = 0;
    eachCellAround(
      (_f, _j, _i, index) => {
        // the cell's mean of the last one is taken before the next begins
        sum = 0;
        filled = 0;
        return !before[index];
      },
      (f, j, i, index, dj, di) => {
        const ni = i + di;
        const nj = j + dj;
        const r = ni >= 0 && ni < CELLS && nj >= 0 && nj < CELLS ? before[f * CELLS * CELLS + nj * CELLS + ni] : 0;
        if (r) {
          sum += r;
          filled++;
        }
        if (dj === 1 && di === 1 && filled) radii[index] = Math.ceil(sum / filled);
      },
    );
  }
}

/** How much of its distance a point may lie beyond what a lookup finds in its direction (see raise). */
const SHORT = 0.006;

/**
 * Between the crest of a sharp edge and its slopes a lookup blends the crest's cell with lower
 * ones and falls short of it: a point (relative to the center) that lies beyond the blend lifts
 * the cell that weighs most there until the blend reaches it, so nobody flies into an edge they see.
 */
function raise(radii: Float32Array, x: number, y: number, z: number) {
  const length = Math.sqrt(x * x + y * y + z * z);
  if (length < 1e-6) return;
  const missing = length * (1 - SHORT) - blend(radii, x, y, z);
  if (missing <= 0) return;
  let most = 0;
  for (let k = 1; k < 4; k++) if (nearest.weight[k] > nearest.weight[most]) most = k;
  radii[nearest.cell[most]] = Math.ceil(radii[nearest.cell[most]] + missing / nearest.weight[most]);
}

/** A surface's cells (see Surface) measured from points (xyz, a flat list) around `center`: what a worker hands over for Surface.from (a piece of a broken rock, see world/fracture). */
export function measureRadii(points: ArrayLike<number>, center: THREE.Vector3): Float32Array {
  const radii = new Float32Array(6 * CELLS * CELLS);
  for (let k = 0; k < points.length; k += 3) keepFarthest(radii, points[k] - center.x, points[k + 1] - center.y, points[k + 2] - center.z);
  fillGaps(radii);
  for (let k = 0; k < points.length; k += 3) raise(radii, points[k] - center.x, points[k + 1] - center.y, points[k + 2] - center.z);
  return radii;
}

const inside = new THREE.Vector3();
const along = new THREE.Vector3();

/**
 * Cuts a surface's cells measured around `center` (see measureRadii) back to where they leave
 * `within`, another surface around `withinCenter` in the same frame: a piece of a broken rock
 * reaches no farther than the rock did, in no direction, so a ship outside the rock is outside
 * every piece of it, to the 2 % of a radius a measured surface keeps to its mesh. Each cell's
 * point is held to it (to a unit, by halving) along its middle's direction and those a quarter
 * of a cell around it, and a little more (`margin`, units).
 */
export function clampRadii(radii: Float32Array, center: THREE.Vector3, within: Surface, withinCenter: THREE.Vector3, margin = 0) {
  const out = (r: number) => {
    inside.copy(center).addScaledVector(along, r).sub(withinCenter);
    return inside.length() > within.radius(inside) - margin;
  };
  /** Turns `along` to a face's point (cells across it, a cell's middle at a half). */
  const look = (f: number, x: number, y: number) => {
    const s = Math.max(-1, Math.min(1, (x / CELLS) * 2 - 1));
    const t = Math.max(-1, Math.min(1, (y / CELLS) * 2 - 1));
    const sign = f % 2 === 0 ? 1 : -1;
    if (f < 2) along.set(sign, s, t);
    else if (f < 4) along.set(s, sign, t);
    else along.set(s, t, sign);
    along.normalize();
  };
  /** The farthest inside along `along`, to a unit, from `high`, which lies outside. */
  const held = (high: number) => {
    let low = 0;
    while (high - low > 1) {
      const middle = (low + high) / 2;
      if (out(middle)) high = middle;
      else low = middle;
    }
    return low;
  };
  // over the cell's middle and a quarter of a cell around it, where it weighs most in a lookup's blend
  eachCellAround(
    () => true,
    (f, j, i, index, dj, di) => {
      look(f, i + 0.5 + di / 4, j + 0.5 + dj / 4);
      if (out(radii[index])) radii[index] = Math.floor(held(radii[index]));
    },
  );
  // between four cells a lookup blends their reaches as if the surface ran straight there, which a
  // flat face seen at a slant falls short of: the farthest of the four comes in until the blend lies inside too
  const four = [0, 0, 0, 0];
  const weight = [0, 0, 0, 0];
  for (let pass = 0; pass < BLEND_PASSES; pass++) {
    for (let f = 0; f < 6; f++) {
      for (let j = 0; j < CELLS - 1; j++) {
        for (let i = 0; i < CELLS - 1; i++) {
          const index = f * CELLS * CELLS + j * CELLS + i;
          four[0] = index;
          four[1] = index + 1;
          four[2] = index + CELLS;
          four[3] = index + CELLS + 1;
          for (let k = 1; k < BLENDS * BLENDS; k++) {
            const u = (k % BLENDS) / BLENDS;
            const v = Math.floor(k / BLENDS) / BLENDS;
            weight[0] = (1 - u) * (1 - v);
            weight[1] = u * (1 - v);
            weight[2] = (1 - u) * v;
            weight[3] = u * v;
            let blend = 0;
            let far = 0;
            for (let c = 0; c < 4; c++) {
              blend += radii[four[c]] * weight[c];
              if (radii[four[c]] * weight[c] > radii[four[far]] * weight[far]) far = c;
            }
            look(f, i + 0.5 + u, j + 0.5 + v);
            if (out(blend)) radii[four[far]] = Math.max(1, Math.floor(radii[four[far]] - (blend - held(blend)) / weight[far]));
          }
        }
      }
    }
  }
}

/** How often the blends between a piece's cells are held in (see clampRadii): a cell brought in shifts the blends round it), and at how many points from one cell to the next. */
const BLEND_PASSES = 2;
const BLENDS = 4;

export class Surface {
  /** How far the surface reaches in each cell (units, whole, in the rock's own unscaled coordinates). */
  private readonly radii: Float32Array;
  /** The farthest the surface reaches in any direction. */
  readonly reach: number;

  /** Measures the visible meshes of `root`, around `center` (in root's own coordinates without its scale); or takes cells measured already (see measureRadii). */
  constructor(root: THREE.Object3D | Float32Array, center = new THREE.Vector3()) {
    if (root instanceof Float32Array) this.radii = root;
    else {
      root.updateMatrixWorld(true);
      const inverseRoot = new THREE.Matrix4().copy(root.matrixWorld).invert();
      const points: number[] = [];
      root.traverse((o) => {
        if (!(o instanceof THREE.Mesh) || !o.visible) return;
        toLocal.multiplyMatrices(inverseRoot, o.matrixWorld);
        const position = o.geometry.getAttribute('position');
        for (let k = 0; k < position.count; k++) {
          corner.fromBufferAttribute(position, k).applyMatrix4(toLocal);
          points.push(corner.x, corner.y, corner.z);
        }
      });
      this.radii = measureRadii(points, center);
    }
    this.reach = this.radii.reduce((max, r) => Math.max(max, r), 0);
  }
  /** How far the surface reaches in the direction of a point (relative to the center, the rock's own coordinates). */
  radius(local: THREE.Vector3): number {
    return blend(this.radii, local.x, local.y, local.z);
  }
}
