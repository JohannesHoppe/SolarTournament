import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import { Noise } from './noise';
import { boxUv, hazardSurface, industrialSurface, shine, signTexture, STATION_TILE, surfaced } from '../view/surfaces';
import { litWindows, type Pane } from '../view/windows';
import { groundMaterial, landTone, macroUv, patchedPlating, vertexTones, withCollider } from './boneyard';
import { banks, bankStray, FOOT_DETAILS, footings } from './footing';
import { gridFrom, StrayLOD } from './groundlod';
import { behindAll, horizonMesh } from './horizon';
import { CEREALIA, CLIFF_X, DOMES, type HabitatDome, MARKET_HALF, MARKET_PLAN, planHeight, saltAt, STEPS, STEP_DEPTH, stepFace, stepTop, SURFACE_REACH, surfaceHeight, TERRACE, TERRACE_EDGE, TERRACE_HALF } from './ceres';

/**
 * How Occator on Ceres looks (where things are in world/ceres): the market terrace and the steps
 * of the crater's wall as one ground, the capital in them (the habitat domes, the mouths of the
 * old mine galleries in the steps' faces with the market's among them, lit windows cut into the
 * rock, the Rockborn's neon), and beyond it the crater's dark floor running out to the bright
 * salt of Cerealia Facula, the far rim, and the Ministry's launch ring hanging over the crater.
 */


/** The near ground's reach (units, 9 km) and its cells (75 m). */
const NEAR_REACH = 180000;
/** Where the land beyond the near ground begins (units, 6 km out), under the near ground's rim all round. */
const LAND_FIRST = 120000;
const CELL = 1500;
/** The ground's dust and photograph laid along x and up a face alike, so a step's face is never stretched: one tile every TILE units. */
const TILE = 400;

/** The place's own axes into the world's (see world/ceres, onPlace): u along x to world z, w along z to world -x. */
const PLACE_TURN = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);
/** Half extents in the world as the place's own (u, y, w). */
const planHalf = (half: THREE.Vector3) => new THREE.Vector3(half.z, half.y, half.x);
/** A group built along the place's own axes, turned into the world, with its collider (`half` in the world). */
function placed(group: THREE.Group, half: THREE.Vector3): THREE.Group {
  group.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.geometry.applyMatrix4(PLACE_TURN);
    // a window's pane keeps the way it faces beside its corners (see view/windows)
    object.geometry.getAttribute('facing')?.applyMatrix4(PLACE_TURN);
  });
  return withCollider(group, half);
}

/** How far beside the boxes (units, 2 km) the ground eases from their heights into the surface's. */
const EASE = 40000;

/**
 * The ground's height at the place's (u, w) on the stretch `stretch` (0 the terrace, k the wall's k-th step):
 * as its box stands while within the boxes' width, easing beside them into the surface the
 * scenery draws; the terrace's edge and what lies past the last step are the surface's.
 */
function groundHeight(stretch: number, x: number, z: number): number {
  const surface = planHeight(x, z);
  const box = stretch === 0 ? (x < TERRACE_EDGE ? surface : TERRACE) : x < stepFace(STEPS) + STEP_DEPTH ? stepTop(stretch) : surface;
  const t = Math.min(1, Math.max(0, (Math.abs(z) - TERRACE_HALF.z) / EASE));
  return box + (surface - box) * t * t * (3 - 2 * t);
}

/** A step's face as rock: how deep its hollows go behind its box's face (units, 10 m), how far apart its corners stand (units along it, rows up it), how thick its beds are (units, 45 m), how much darker its deepest hollow is. */
const FACE_DEEP = 200;
const FACE_CELL = 320;
const FACE_ROWS = 20;
const HOLLOW = 0.85;
/** The scree at a face's foot: how far out it lies and how high it leans on the wall at the most (units, 40 m and 6 m; looks only, like a building's bank of dust). */
const SCREE_OUT = 800;
const SCREE_HIGH = 120;
const BED = 900;
const rock = new Noise(3207);
const smooth = (from: number, to: number, value: number) => {
  const t = Math.min(1, Math.max(0, (value - from) / (to - from)));
  return t * t * (3 - 2 * t);
};
/**
 * How far step k's face lies behind its box's face at (z, y): buttresses and bays, clefts up the
 * wall, beds of hard and soft ice and rock across them; flush along the lip, round the market's portal and where the
 * wall eases into the surface beside the boxes.
 */
function faceRecess(k: number, y: number, z: number): number {
  const bays = 0.5 + 1.3 * rock.fractal(z / 3200, k * 7.3, y / 7000, 3);
  const bed = y / BED + 0.7 * rock.sample(z / 16000, k * 3.1, 0.5);
  const soft = smooth(0.35, 0.6, Math.abs((bed - Math.floor(bed)) * 2 - 1));
  // clefts running up the wall, a little crooked
  const cleft = 1 - smooth(0.02, 0.14, Math.abs(rock.sample(z / 1700 + 0.5 * rock.sample(y / 2200, k * 5.7, z / 9000), k * 11.9, y / 14000)));
  const portal = k === 1 ? smooth(1, 2, Math.max(Math.abs(z - MARKET_PLAN.z) / (MARKET_HALF.x + 500), Math.abs(y - MARKET_PLAN.y) / (MARKET_HALF.y + 500))) : 1;
  return FACE_DEEP * Math.min(1, Math.max(0, 0.45 * bays + 0.3 * soft + 0.7 * cleft)) * portal * (1 - smooth(stepTop(k) - 700, stepTop(k) - 100, y)) * (1 - smooth(TERRACE_HALF.z - 4000, TERRACE_HALF.z, Math.abs(z)));
}
/** The shallowest the face lies over a patch `w` by `h` (half sizes) round (z, y): where something built onto it sits. */
function shallowest(k: number, y: number, z: number, w: number, h: number): number {
  let least = FACE_DEEP;
  for (const a of [-1, 0, 1]) for (const b of [-1, 0, 1]) least = Math.min(least, faceRecess(k, y + b * h, z + a * w));
  return least;
}

/** The stretches of ground between the faces, along u: the terrace and the land before it, each step, the last reaching out past the crest. */
const stretches = () => Array.from({ length: STEPS + 1 }, (_, k) => [k === 0 ? -NEAR_REACH : stepFace(k), k === STEPS ? NEAR_REACH : stepFace(k + 1)] as const);

/** A grid of xs by zs, each corner where `place(i, j)` puts it (with its texture coordinates); wound to face up when its rows climb along x, towards -x when they climb along y. */
function sheet(xs: number[], zs: number[], place: (i: number, j: number) => [number, number, number, number, number]): THREE.BufferGeometry {
  const positions = new Float32Array(xs.length * zs.length * 3);
  const uvs = new Float32Array(xs.length * zs.length * 2);
  zs.forEach((_, j) => xs.forEach((_, i) => {
    const [x, y, z, u, v] = place(i, j);
    positions.set([x, y, z], (j * xs.length + i) * 3);
    uvs.set([u, v], (j * xs.length + i) * 2);
  }));
  const index: number[] = [];
  for (let j = 0; j < zs.length - 1; j++) {
    for (let i = 0; i < xs.length - 1; i++) {
      const a = j * xs.length + i;
      const b = a + xs.length;
      index.push(a, b, a + 1, a + 1, b, b + 1);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geometry.setAttribute('uv', new THREE.BufferAttribute(uvs, 2));
  geometry.setIndex(index);
  geometry.computeVertexNormals();
  return geometry.toNonIndexed();
}

/** What the terrace and each step carry of the town, for one draw a material: the domes standing on it. */
const DISTRICTS = [TERRACE, ...Array.from({ length: STEPS }, (_, k) => stepTop(k + 1))].map((level) => DOMES.filter((dome) => dome.at.y === level)).filter((domes) => domes.length);

/** The dust banked up against every dome's wall (3 m high on average). */
const DOME_BANK = { high: 60 };

/** The feet's one material, seen from below: their sheets are mirrored (see districtFeet). */
let feetMaterial: THREE.Material | undefined;

/**
 * Where a district meets its ground (see world/footing), in the place's axes from `center`: every
 * dome's shade with the pools of the lamps round its foot, on the terrace the market's light too,
 * falling out of its mouth; and the bank of the terrace's dust round every dome, in the ground's
 * own `material`; both in `detail` (see FOOT_DETAILS).
 */
function districtFeet(district: readonly HabitatDome[], center: THREE.Vector3, material: THREE.Material, detail: number): THREE.Group {
  const level = (y: number) => gridFrom({ x: NEAR_REACH, z: NEAR_REACH }, () => y, NEAR_REACH);
  // laid out along w and u, as the ground's dust is, so the relief in the light is the ground's own
  const light = new THREE.Color(60, 38, 11);
  const domes = district.map(({ at, radius }) => ({
    prints: [[at.z, at.x, radius] as const],
    lamps: Array.from({ length: 16 }, (_, k) => {
      const a = (k / 16) * Math.PI * 2;
      return { at: new THREE.Vector3(at.z + radius * 1.02 * sin(a), at.y + 160, at.x + radius * 1.02 * cos(a)), light };
    }),
    grid: level(at.y),
    bank: DOME_BANK,
  }));
  const market = {
    prints: [[-MARKET_HALF.x * 2, CLIFF_X, MARKET_HALF.x * 2, CLIFF_X + 60] as const],
    lamps: [-1, 0, 1].map((side) => ({ at: new THREE.Vector3(MARKET_PLAN.z + side * MARKET_HALF.x * 0.8, MARKET_PLAN.y - MARKET_HALF.y, CLIFF_X - 200), light: new THREE.Color(900, 640, 330) })),
    grid: level(TERRACE),
  };
  const feet = footings(district[0].at.y === TERRACE ? [...domes, market] : domes, detail);
  // w and u swapped into u and w: a mirror, so the faces that look up are the back ones
  const swap = new THREE.Matrix4().set(0, 0, 1, -center.x, 0, 1, 0, -center.y, 1, 0, 0, -center.z, 0, 0, 0, 1);
  feet.geometry.applyMatrix4(swap);
  feetMaterial ??= Object.assign(feet.material as THREE.Material, { side: THREE.BackSide });
  feet.material = feetMaterial;
  // the terrace's dust banked up against the domes, its faces turned back round after the mirror
  const bank = mergeGeometries(domes.map(({ prints, bank, grid }) => banks([{ prints, bank, lamps: [], x: 0, z: 0, rise: 0, turn: new THREE.Quaternion() }], grid, detail)!)).applyMatrix4(swap);
  const [index, at] = [bank.getIndex()!, bank.getAttribute('position')];
  for (let i = 0; i < index.count; i += 3) {
    const first = index.getX(i);
    index.setX(i, index.getX(i + 1)).setX(i + 1, first);
  }
  const uv = new Float32Array(at.count * 2);
  for (let i = 0; i < at.count; i++) uv.set([(at.getZ(i) + center.z) / TILE, (at.getX(i) + center.x) / TILE], i * 2);
  bank.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
  const banked = new THREE.Mesh(macroUv(bank, 0.5, TILE), material);
  banked.receiveShadow = banked.castShadow = true;
  return new THREE.Group().add(banked, feet);
}

/**
 * The feet of a district's domes in levels of detail by how far their banks stray (see
 * world/groundlod): near by every heap of dust, from afar a few corners a dome, since the domes
 * stand up to kilometers off the field.
 */
function districtLevels(district: readonly HabitatDome[], center: THREE.Vector3, material: THREE.Material): StrayLOD {
  const lod = new StrayLOD();
  FOOT_DETAILS.forEach((_, detail) => {
    lod.addLevel(districtFeet(district, center, material, detail), detail);
    lod.errors.push(detail === 0 ? 0 : Math.max(lod.errors[detail - 1], ...district.map(({ at, radius }) => bankStray([at.z, at.x, radius], DOME_BANK, detail))));
  });
  return lod;
}

/**
 * The terrace and the wall's steps as one ground, in the terrace box's frame (its half extents
 * `half` in the world), built along the place's axes: each stretch between two faces a sheet of world/ceres's heights on a grid of 75 m, and
 * each step's face a wall of its own between the stretches below and above it (so its rock is
 * lit as a wall, never smeared into the ground), easing beside the boxes into the surface the
 * scenery draws; its dust and photograph laid along the ground and up the faces alike, in the
 * tone of the land beyond (ceresTone), so the two meet without a seam.
 */
export function occatorGround(half: THREE.Vector3): THREE.Group {
  const center = new THREE.Vector3((TERRACE_EDGE + CLIFF_X) / 2, TERRACE - TERRACE_HALF.y, 0);
  const zs: number[] = [];
  for (let z = -NEAR_REACH; z <= NEAR_REACH; z += CELL) zs.push(z);
  const parts: THREE.BufferGeometry[] = [];
  stretches().forEach(([x0, x1], k) => {
    const xs: number[] = [];
    for (let x = x0; x < x1; x += CELL) xs.push(x);
    xs.push(x1);
    parts.push(sheet(xs, zs, (i, j) => {
      const y = groundHeight(k, xs[i], zs[j]);
      return [xs[i] - center.x, y - center.y, zs[j] - center.z, zs[j] / TILE, xs[i] / TILE];
    }));
    // the face rising to this stretch from the one below, facing the field
    if (k > 0) {
      const along = [...zs.filter((z) => z < -TERRACE_HALF.z), ...Array.from({ length: (2 * TERRACE_HALF.z) / FACE_CELL + 1 }, (_, j) => -TERRACE_HALF.z + j * FACE_CELL), ...zs.filter((z) => z > TERRACE_HALF.z)];
      const feet = along.map((z) => groundHeight(k - 1, x0, z));
      const lips = along.map((z) => groundHeight(k, x0, z));
      parts.push(sheet(Array.from({ length: FACE_ROWS + 1 }, (_, i) => i / FACE_ROWS), along, (i, j) => {
        const z = along[j];
        const y = feet[j] + (i / FACE_ROWS) * (lips[j] - feet[j]);
        // the photograph drawn out along the wall, so its craters read as the wall's beds
        return [x0 + (i === 0 ? 0 : faceRecess(k, y, z)) - center.x, y - center.y, z - center.z, z / (TILE * 5), y / TILE];
      }));
      // the scree fallen from it, in heaps under the clefts, thinning out to nothing
      const inside = along.filter((z) => Math.abs(z) <= TERRACE_HALF.z);
      const level = inside.map((z) => groundHeight(k - 1, x0 - 1, z));
      const heaps = inside.map((z) => Math.min(1, Math.max(0, 0.45 + 1.4 * rock.fractal(z / 2400, k * 17.3, 0.7, 3))) * (1 - smooth(TERRACE_HALF.z - 4000, TERRACE_HALF.z, Math.abs(z))));
      parts.push(sheet(Array.from({ length: 6 }, (_, i) => 1 - i / 5), inside, (i, j) => {
        const z = inside[j];
        const heap = heaps[j];
        const up = i / 5;
        const x = x0 + FACE_DEEP - (1 - up) * (FACE_DEEP + 100 + SCREE_OUT * heap);
        const y = level[j] - 8 + (SCREE_HIGH * heap + 12) * up * up * (1 + 0.5 * rock.sample(z / 500, k, i));
        return [x - center.x, y - center.y, z - center.z, z / TILE, x / TILE];
      }));
    }
  });
  const geometry = macroUv(mergeGeometries(parts), 0.5, TILE);
  const material = groundMaterial(0xffffff, 0.02);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.receiveShadow = true;
  mesh.castShadow = true;
  const feet = DISTRICTS.map((district) => districtLevels(district, center, material));
  const group = placed(new THREE.Group().add(mesh, ...feet), half);
  // turned into the world's axes: x = -(w - center.z), z = u - center.x; in the land's tone, its
  // shadows fading out over the band where the land beyond lies under its rim
  const rim = new THREE.Box2(new THREE.Vector2(center.z - NEAR_REACH, -NEAR_REACH - center.x), new THREE.Vector2(center.z + NEAR_REACH, NEAR_REACH - center.x));
  const inWorld = (x: number, z: number): [number, number] => [x - center.z, z + center.x];
  landTone(geometry, material, ceresTone, rim, NEAR_REACH - LAND_FIRST, inWorld);
  for (const lod of feet) {
    for (const { object } of lod.levels) vertexTones((object.children[0] as THREE.Mesh).geometry, ceresTone, inWorld);
    lod.box.setFromObject(lod.levels[0].object);
  }
  // less of the sky's light in the faces' hollows
  const [at, tone] = [geometry.getAttribute('position'), geometry.getAttribute('color')];
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getZ(i) + center.x, at.getY(i) + center.y];
    const k = Math.floor((x - CLIFF_X) / STEP_DEPTH) + 1;
    if (k < 1 || k > STEPS || x - stepFace(k) > FACE_DEEP + 1 || y > stepTop(k) - 1 || y < stepTop(k - 1) + 1) continue;
    const share = 1 - HOLLOW * Math.min(1, Math.max(0, x - stepFace(k)) / FACE_DEEP);
    tone.setXYZ(i, tone.getX(i) * share, tone.getY(i) * share, tone.getZ(i) * share);
  }
  // the domes on it, in the world's axes as the ground is
  for (const district of DISTRICTS) group.add(town(district, center));
  return group;
}

/** The way the steps' faces look, in their own frame: out over the crater. */
const OUT = new THREE.Vector3(-1, 0, 0);

/** The town's materials: the lit shafts, the lamps, the domes' galleries. */
function townLooks() {
  const cold = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.85, 1).multiplyScalar(1.2), toneMapped: false });
  const lamp = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.62, 0.15).multiplyScalar(3), toneMapped: false });
  const beacon = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.12, 0.08).multiplyScalar(3), toneMapped: false });
  const gallery = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(3104), 1), color: 0x565b62 });
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1) });
  return { cold, lamp, beacon, gallery, hazard };
}
type TownLooks = ReturnType<typeof townLooks>;
let looks: TownLooks | null = null;

/** The Rockborn's paints of their domes: patched plating in their own colors, stencils of the capital. */
const DOME_PAINTS = [
  { seed: 3101, tint: 0xc9b9a0, texts: ['OCCATOR', 'RING 4', 'AIRLOCK', 'HAB 12', 'CERES FREE'], even: 0.6 },
  { seed: 3102, tint: 0xa9b8b0, texts: ['HAB 7', 'ROCKBORN', 'O2', 'NO WALL', 'MARKET'], even: 0.6 },
  { seed: 3103, tint: 0xc7a184, texts: ['HAB 31', 'CLINIC', 'WATER', 'DOCK 2'], even: 0.6 },
];

/** Neon of the capital: what is written along the steps' faces (text, color, on which step, how wide in units: the market's 280 m over its mouth, the others up to 700 m, as high as a step's face allows). */
const NEON: readonly { text: string; color: string; step: number; z: number; width: number }[] = [
  { text: 'MARKET · NAVY SURPLUS', color: '#ff9d00', step: 1, z: 0, width: 5600 },
  { text: 'NO WALL IN SPACE', color: '#ff3cac', step: 2, z: -12000, width: 14000 },
  { text: 'ROCKBORN', color: '#4d91ff', step: 3, z: 16000, width: 11000 },
  { text: 'OCCATOR', color: '#ff9d00', step: 4, z: -24000, width: 12000 },
];

/** A quarter turn about y: a plane facing +z turned to face -u, towards the field from a step's face. */
const FACING_FIELD = new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1);

/**
 * What a step's face carries, in its box's frame (`world` its half extents in the world; built
 * along the place's axes, the face at -u):
 * the mouths of the old mine galleries (dark, lit inside, lamps over them), rows of windows cut
 * into the rock, the capital's neon; on the first step the market's mouth over the terrace.
 */
export function occatorStep(step: number, world: THREE.Vector3): THREE.Group {
  looks ??= townLooks();
  const half = planHalf(world);
  const group = new THREE.Group();
  const r = new Randomizer(3200 + step);
  const face = -half.x;
  /** Where the rock stands at (y, z) in the box's frame, over a patch of half sizes w and h. */
  const on = (y: number, z: number, w: number, h: number) => face + shallowest(step, y + stepTop(step) - half.y, z, w, h);
  // the box's own frame: its middle stands half its height over the terrace's base
  const yOf = (y: number) => y - (stepTop(step) - half.y);
  const top = yOf(stepTop(step));
  const foot = top - (stepTop(step) - (step === 1 ? TERRACE : stepTop(step - 1)));
  const panes: Pane[] = [];
  const tunnels: Pane[] = [];
  const cold: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const frames: THREE.BufferGeometry[] = [];
  const sills: THREE.BufferGeometry[] = [];
  /**
   * A gallery's mouth: the gallery running back into the rock between its rings of lamps (see
   * view/windows), lamps over it; the market's (`portal`)
   * framed in plating proud of the rock with a sill in hazard paint.
   */
  const mouth = (z: number, y: number, w: number, h: number, portal = false) => {
    tunnels.push({ at: new THREE.Vector3(on(y, z, w, h) - 30, y, z), half: [w, h], facing: OUT, lit: true, tunnel: true });
    for (const side of [-1, 1]) lamps.push(new THREE.BoxGeometry(40, 40, 40).translate(on(y, z, w, h) - 30, y + h + 60, z + side * w * 0.8));
    if (!portal) return;
    const t = 220;
    frames.push(
      new THREE.BoxGeometry(160, t, w * 2 + t * 2).translate(face - 80, y + h + t / 2, z),
      new THREE.BoxGeometry(160, t, w * 2 + t * 2).translate(face - 80, y - h - t / 2, z),
      ...[-1, 1].map((side) => new THREE.BoxGeometry(160, h * 2, t).translate(face - 80, y, z + side * (w + t / 2))),
    );
    sills.push(new THREE.BoxGeometry(170, 50, w * 2 + t * 2).translate(face - 80, y - h - 25, z));
    // the dock's lamps along the sill, leading in
    for (let k = -4; k <= 4; k++) lamps.push(new THREE.BoxGeometry(30, 30, 30).translate(face - 170, y - h + 20, z + (k / 4) * w * 0.9));
  };
  if (step === 1) mouth(MARKET_PLAN.z, yOf(MARKET_PLAN.y), MARKET_HALF.x, MARKET_HALF.y, true);
  for (let k = 0; k < 5; k++) {
    const z = r.range(-1, 1) * (half.z - 3000);
    if (step === 1 && Math.abs(z - MARKET_PLAN.z) < 6000) continue;
    mouth(z, foot + r.range(600, 1400), r.range(300, 700), r.range(250, 450));
  }
  // dwellings cut into the rock, a room behind each window (see view/windows): clusters of small windows, warm and now and then cold, some dark,
  // here and there a lift's shaft lit from inside running up between their bands
  const bands = 7;
  const bandHeight = (top - foot - 900) / bands;
  for (let band = 0; band < bands; band++) {
    const y0 = foot + 500 + band * bandHeight;
    for (let z = -half.z + 800; z < half.z - 1200; z += r.range(700, 2600)) {
      if (r.nextFloat() < 0.3) continue;
      const cols = 1 + Math.floor(r.nextFloat() * 5);
      const rows = 1 + Math.floor(r.nextFloat() * 3);
      const w = r.range(60, 110);
      const h = r.range(50, 80);
      const gap = r.range(40, 70);
      const chill = r.nextFloat() < 0.2;
      const y = y0 + r.range(0, Math.max(0, bandHeight - rows * (h + gap)));
      const [wide, tall] = [(cols * (w + gap)) / 2, (rows * (h + gap)) / 2];
      const out = on(y + tall, z + wide, wide, tall);
      for (let c = 0; c < cols; c++) {
        for (let row = 0; row < rows; row++) {
          panes.push({ at: new THREE.Vector3(out - 14, y + row * (h + gap), z + c * (w + gap)), half: [w / 2, h / 2], facing: OUT, lit: r.nextFloat() >= 0.25, cold: chill });
        }
      }
    }
  }
  for (let k = 0; k < 4; k++) {
    const z = r.range(-1, 1) * (half.z - 2000);
    const from = foot + r.range(300, 1500);
    const length = r.range(1200, top - from - 300);
    cold.push(new THREE.BoxGeometry(12, length, 26).translate(on(from + length / 2, z, 20, length / 2) - 8, from + length / 2, z));
  }
  // the step's lip, lined with work lamps every 35 m so each step's edge reads from afar
  for (let z = -half.z + 300; z < half.z; z += 700) lamps.push(new THREE.BoxGeometry(30, 24, 30).translate(face - 20, top - 40, z));
  const add = (list: THREE.BufferGeometry[], material: THREE.Material) => {
    if (list.length) group.add(new THREE.Mesh(mergeGeometries(list.map((g) => g.toNonIndexed())), material));
  };
  group.add(litWindows(panes, 3.2), litWindows(tunnels));
  add(cold, looks.cold);
  add(lamps, looks.lamp);
  if (frames.length) {
    const paint = DOME_PAINTS[1];
    group.add(new THREE.Mesh(macroUv(boxUv(mergeGeometries(frames.map((g) => g.toNonIndexed())), STATION_TILE), 0.2), patchedPlating(`occator-dome-1`, paint)));
    group.add(new THREE.Mesh(boxUv(mergeGeometries(sills.map((g) => g.toNonIndexed())), 200), looks.hazard));
  }
  // the capital's neon on this step's face (each sign flat: either face, never both, so one pass)
  for (const sign of NEON.filter((n) => n.step === step)) {
    const plane = new THREE.PlaneGeometry(sign.width, sign.width / 4).applyMatrix4(FACING_FIELD).translate(face - 30, top - (top - foot) * 0.3, sign.z);
    group.add(new THREE.Mesh(plane, new THREE.MeshBasicMaterial({ map: signTexture(sign.text, sign.color), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true })));
  }
  return placed(group, world);
}

/**
 * The habitat domes of a district (see DISTRICTS), in the ground's frame (`center` its middle in
 * the place's axes), one draw call a material for all of them: each a half sphere of patched
 * plating in a Rockborn paint, a gallery of lit windows round it, lamps round its foot, an antenna
 * with its beacon on top. What a ship meets is each dome's own box, a piece of the field.
 */
function town(district: readonly HabitatDome[], center: THREE.Vector3): THREE.Group {
  looks ??= townLooks();
  const group = new THREE.Group();
  const shells: THREE.BufferGeometry[][] = DOME_PAINTS.map(() => []);
  const bands: THREE.BufferGeometry[] = [];
  const panes: Pane[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  const beacons: THREE.BufferGeometry[] = [];
  const [out, up] = [sin(Math.PI * 0.34), cos(Math.PI * 0.34)];
  for (const dome of district) {
    const index = DOMES.indexOf(dome);
    const { radius } = dome;
    const foot = dome.at.clone().sub(center).applyMatrix4(PLACE_TURN);
    const stand = <T extends THREE.BufferGeometry>(geometry: T): T => geometry.translate(foot.x, foot.y, foot.z);
    const shell = new THREE.SphereGeometry(radius, 40, 16, 0, Math.PI * 2, 0, Math.PI / 2);
    const uv = shell.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * 2 * Math.PI * radius) / 400, (uv.getY(i) * Math.PI * radius * 0.5) / 400);
    const mast = new THREE.CylinderGeometry(10, 14, 400, 6).translate(0, radius + 200, 0);
    shells[index % DOME_PAINTS.length].push(...[shell, mast].map((geometry) => stand(macroUv(geometry, index * 0.37))));
    // the gallery round the dome: a band of dark steel, a little proud of the shell, and the windows in it, a room behind each
    bands.push(stand(new THREE.SphereGeometry(radius * 1.004, 40, 2, 0, Math.PI * 2, Math.PI * 0.3, Math.PI * 0.08)));
    const r = new Randomizer(3300 + index);
    const count = Math.floor((2 * Math.PI * radius * out) / 260);
    for (let k = 0; k < count; k++) {
      const a = (k / count) * Math.PI * 2;
      const facing = new THREE.Vector3(out * cos(a), up, out * sin(a));
      panes.push({ at: facing.clone().multiplyScalar(radius * 1.004 + 14).add(foot), half: [95, radius * 0.085], facing, lit: r.nextFloat() < 0.6, cold: r.nextFloat() < 0.15 });
    }
    for (let k = 0; k < 16; k++) {
      const a = (k / 16) * Math.PI * 2;
      lamps.push(stand(new THREE.BoxGeometry(30, 30, 30).translate(radius * 1.02 * cos(a), 20, radius * 1.02 * sin(a))));
    }
    beacons.push(stand(new THREE.BoxGeometry(40, 40, 40).translate(0, radius + 420, 0)));
  }
  shells.forEach((parts, k) => {
    if (parts.length) group.add(new THREE.Mesh(mergeGeometries(parts), patchedPlating(`occator-dome-${k}`, DOME_PAINTS[k])));
  });
  return group.add(new THREE.Mesh(mergeGeometries(bands), looks.gallery), litWindows(panes, 1), new THREE.Mesh(mergeGeometries(lamps), looks.lamp), new THREE.Mesh(mergeGeometries(beacons), looks.beacon));
}

/** Ceres's colors: dark grey dust, a little blue, in broad patches; the salt of the faculae bright, nearly white. */
const DUST = new THREE.Color(0.075, 0.078, 0.085);
const DARKER = new THREE.Color(0.055, 0.057, 0.062);
const SALT = new THREE.Color(0.55, 0.54, 0.5);
const tone = new Noise(3004);
/** Ceres's ground at the world's (x, z): the land beyond's paint, which the near ground takes too (see landTone in world/boneyard). */
function ceresTone(x: number, z: number, color: THREE.Color) {
  const patch = 0.5 + 0.5 * tone.fractal(x / 300000, 0.5, z / 300000, 4);
  color.copy(DUST).lerp(DARKER, patch * 0.8).lerp(SALT, saltAt(x, z));
}

/**
 * Ceres beyond the near ground, drawn behind everything (whatever flies is drawn over it): the
 * crater's floor and far rim and the land beyond (see surfaceHeight) from 6 km out, the
 * faculae's salt bright on the dark floor; and the Ministry's launch ring hanging over the
 * crater. Scenery only.
 */
export function ceres(): THREE.Group {
  const surface = horizonMesh({
    rings: 180,
    spokes: 360,
    first: LAND_FIRST,
    reach: SURFACE_REACH,
    height: surfaceHeight,
    paint: ceresTone,
  });
  return new THREE.Group().add(surface, launchRing());
}

/** The Ministry's launch ring over Occator (units): 25 km over the crater's middle, 6 km across, its opening turned towards the town. */
const RING_AT = new THREE.Vector3(CEREALIA.x, 500000, CEREALIA.z);
const RING_RADIUS = 60000;

/**
 * The launch ring: a torus of the Ministry's polished armor, its coils lit in a row of blue
 * lamps round it, a beacon blinking red at its top; scenery only, drawn behind all that flies.
 */
function launchRing(): THREE.Group {
  const group = new THREE.Group();
  const armor = behindAll(new THREE.MeshStandardMaterial({ color: 0xd8dde4, roughness: 0.25, metalness: 0.9, envMap: shine(), envMapIntensity: 1.5, transparent: true, depthWrite: false }));
  const torus = new THREE.Mesh(new THREE.TorusGeometry(RING_RADIUS, 3000, 16, 96), armor);
  const lamps: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 48; k++) {
    const a = (k / 48) * Math.PI * 2;
    lamps.push(new THREE.BoxGeometry(1400, 1400, 1400).translate((RING_RADIUS - 3000) * cos(a), (RING_RADIUS - 3000) * sin(a), 0));
  }
  const lit = new THREE.Mesh(mergeGeometries(lamps.map((g) => g.toNonIndexed())), behindAll(new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 0.55, 1).multiplyScalar(2.5), toneMapped: false, transparent: true, depthWrite: false })));
  for (const mesh of [torus, lit]) {
    mesh.renderOrder = -1;
    mesh.frustumCulled = false;
    mesh.userData.shadowless = true;
  }
  group.add(torus, lit);
  group.position.copy(RING_AT);
  // its opening (the torus's axis, z) turned towards the town
  group.quaternion.setFromUnitVectors(new THREE.Vector3(0, 0, 1), RING_AT.clone().negate().normalize());
  return group;
}
