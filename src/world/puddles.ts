import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { cos, sin } from '../detmath';
import { paneGlass } from '../view/glass';
import { StrayLOD } from './groundlod';
import { Noise } from './noise';
import { indexed } from './plates';

/**
 * What has leaked out of something and lies where it ran: a flat film with a ragged shore, a
 * drop or two beside it, mirroring what stands over it, almost black seen from above and a
 * mirror seen along the ground. What it is made of has to last where it lies: a room with air
 * holds any liquid; in vacuum water boils and freezes at once, so there it lies as a glaze of
 * ice, and only oil made for vacuum, which hardly evaporates, stays a liquid. One draw call for
 * all of one liquid, a second for the stains round oil. Looks only.
 */

/** One puddle: its middle and about how wide it lies, half across (units). */
export interface Puddle {
  x: number;
  z: number;
  radius: number;
}

/** The most a light glints in what stands in a room (linear): a gleam along its shore, never a blinding line. */
const ROOM_GLINT = 0.35;
/**
 * The most a puddle under the sky throws back of its place (linear): an arena's mirror is drawn once, from its
 * middle and with the sun in it, and a puddle in a hill's shadow sees neither. The sun's own glint comes apart
 * from it and knows the shadows.
 */
const PLACE_MIRRORED = 0.025;
/** What a puddle is: `oil` black, in a stain that has soaked in round it; `glaze` ice, frozen as it ran out; `water` clear and dirty; `coolant` a thin blue-green. */
export type Liquid = 'oil' | 'glaze' | 'water' | 'coolant';
const LOOKS: Readonly<Record<Liquid, { color: number; opacity: number; roughness: number; reflection: number; glint?: number; mirrored?: number }>> = {
  oil: { color: 0x060504, opacity: 0.94, roughness: 0.05, reflection: 1.5, mirrored: PLACE_MIRRORED },
  glaze: { color: 0x5f7c8c, opacity: 0.5, roughness: 0.07, reflection: 1.6, mirrored: PLACE_MIRRORED },
  water: { color: 0x11130f, opacity: 0.4, roughness: 0.03, reflection: 1.5, glint: ROOM_GLINT },
  coolant: { color: 0x0e3a36, opacity: 0.5, roughness: 0.03, reflection: 1.5, glint: ROOM_GLINT },
};

/** Spokes round a puddle, and its rings as shares of its reach: level out to its last few hands, there curling down to its shore. */
const SPOKES = 44;
const RINGS = [0, 0.5, 0.93, 1] as const;
/** The same for one far off, and for a drop beside a puddle; how far a far one's shore strays (a share of its radius). */
const FAR_SPOKES = 12;
const FAR_RINGS = [0, 0.93, 1] as const;
const FAR_STRAY = 0.1;
const shore = new Noise(4711);

/** How far a puddle reaches at the angle `a`, a share of its radius: bays and tongues, never round. */
const reachAt = (a: number, x: number, z: number) => 0.78 + 0.62 * shore.fractal(1.1 * cos(a) + x * 0.37, z * 0.41, 1.1 * sin(a), 3);

/** A film over a puddle, `wide` times as far as its liquid and lying `lift` over the ground (units), its corners' `alpha` by how far out their ring lies, `fine` or as it is drawn far off. */
function shape({ x, z, radius }: Puddle, height: (x: number, z: number) => number, lift: number, wide: number, alpha: (ring: number) => number, curl: number, fine: boolean): THREE.BufferGeometry {
  const rings: readonly number[] = fine ? RINGS : FAR_RINGS;
  const spokes = fine ? SPOKES : FAR_SPOKES;
  const count = 1 + (rings.length - 1) * spokes;
  const positions = new Float32Array(count * 3);
  const normals = new Float32Array(count * 3);
  const colors = new Float32Array(count * 4);
  const index: number[] = [];
  const set = (k: number, dx: number, dz: number, out: number, ring: number) => {
    positions.set([x + dx, height(x + dx, z + dz) + lift, z + dz], k * 3);
    // the shore's face leans outwards: the skin of a liquid curls down to what it lies on
    const lean = ring === rings.length - 1 ? curl : 0;
    const away = out || 1;
    const long = Math.sqrt(1 + lean * lean);
    normals.set([(dx / away) * (lean / long), 1 / long, (dz / away) * (lean / long)], k * 3);
    colors.set([1, 1, 1, alpha(rings[ring])], k * 4);
  };
  set(0, 0, 0, 0, 0);
  for (let ring = 1; ring < rings.length; ring++) {
    for (let s = 0; s < spokes; s++) {
      const a = (s / spokes) * Math.PI * 2;
      const out = radius * wide * rings[ring] * reachAt(a, x, z);
      set(1 + (ring - 1) * spokes + s, cos(a) * out, sin(a) * out, out, ring);
      const next = (s + 1) % spokes;
      const [b, c] = [1 + (ring - 1) * spokes + s, 1 + (ring - 1) * spokes + next];
      if (ring === 1) index.push(0, c, b);
      else index.push(b - spokes, c, b, b - spokes, c - spokes, c);
    }
  }
  return indexed(positions, normals, index).setAttribute('color', new THREE.BufferAttribute(colors, 4));
}

/** How a stain round oil and a liquid's film fade towards their shore, by how far out a ring lies (0 to 1). */
const stained = (out: number) => (out >= 1 ? 0 : out > 0.9 ? 0.35 : 0.9);
const filmed = (out: number) => (out >= 1 ? 0.8 : 1);

/** Each liquid's film and oil's stain, one material for all puddles of it. */
const films = new Map<Liquid | 'stain', THREE.Material>();
function materialOf(liquid: Liquid | 'stain'): THREE.Material {
  let material = films.get(liquid);
  if (!material) {
    material = liquid === 'stain' ? new THREE.MeshStandardMaterial({ color: 0x0b0907, roughness: 0.85, metalness: 0, vertexColors: true, transparent: true, depthWrite: false }) : paneGlass({ ...LOOKS[liquid], vertexColors: true });
    Object.assign(material, { polygonOffset: true, polygonOffsetFactor: -3, polygonOffsetUnits: -6 });
    // shared by every ground: none of them makes it its own (see world/lineae, iceGround)
    material.userData.litter = true;
    films.set(liquid, material);
  }
  return material;
}

/** The puddles `list` of `liquid` on the ground `height` gives, `lift` over it (units), `fine` with the drops beside them or as they are drawn far off. */
export function puddles(list: readonly Puddle[], liquid: Liquid, height: (x: number, z: number) => number, lift: number, fine = true): THREE.Group {
  const group = new THREE.Group();
  if (!list.length) return group;
  const drops = fine ? list.flatMap((one) => [1.9, 4.1].map((a) => ({ x: one.x + cos(a + one.x) * one.radius * 1.35, z: one.z + sin(a + one.x) * one.radius * 1.35, radius: one.radius * (a > 3 ? 0.13 : 0.22) }))) : [];
  const add = (film: Liquid | 'stain', lift: number, wide: number, alpha: (out: number) => number, curl: number, order: number) => {
    const parts = [...list.map((one) => shape(one, height, lift, wide, alpha, curl, fine)), ...drops.map((one) => shape(one, height, lift, wide, alpha, curl, false))];
    const mesh = new THREE.Mesh(mergeGeometries(parts), materialOf(film));
    mesh.userData.shadowless = true;
    mesh.receiveShadow = true;
    mesh.renderOrder = order;
    group.add(mesh);
  };
  if (liquid === 'oil') add('stain', lift, 1.7, stained, 0, 1);
  // indoors a lamp or a low sun would draw a steep shore as a white outline
  add(liquid, lift * 1.5, 1, filmed, LOOKS[liquid].glint ? 0.08 : 0.5, 2);
  return group;
}

/** Puddles strewn over a wide ground of half width `reach`, in `chunks` by `chunks` chunks: each drawn in full near by, coarser from afar, not at all once none of it would show. */
export function puddleField(list: readonly Puddle[], liquid: Liquid, height: (x: number, z: number) => number, lift: number, reach: number, chunks: number): THREE.Group {
  const cells = new Map<number, Puddle[]>();
  const cell = (at: number) => Math.min(chunks - 1, Math.max(0, Math.floor(((at + reach) / (2 * reach)) * chunks)));
  for (const one of list) {
    const key = cell(one.x) * chunks + cell(one.z);
    cells.set(key, [...(cells.get(key) ?? []), one]);
  }
  const field = new THREE.Group();
  for (const near of cells.values()) {
    const lod = new StrayLOD();
    const largest = Math.max(...near.map(({ radius }) => radius));
    [puddles(near, liquid, height, lift), puddles(near, liquid, height, lift, false), new THREE.Group()].forEach((level, k) => lod.addLevel(level, k));
    lod.errors.push(0, largest * FAR_STRAY, largest * 2);
    lod.box.setFromObject(lod.levels[0].object);
    field.add(lod);
  }
  return field;
}
