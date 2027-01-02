import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withCollider } from './boneyard';
import { hazeBackdrop, hazeDeck, SUN_IN_AIR } from './kraken';
import { Noise } from './noise';
import { Randomizer } from '../random';
import { pixelTexture } from '../view/textures';
import { wrappedSign } from './fittings';
import { paneGlass } from '../view/glass';
import { litWindows, type Pane } from '../view/windows';
import { ARMOR_TILE, armorSurface, boxUv, GOLD_TILE, lacquer, LOGO_LIGHT, logoSign, shine, tiledUv, unindexed } from '../view/surfaces';
import { CentripetalCurve, mergeVertices, rotateX, rotateY, rotateZ } from '../detthree';
import type { VeilColors } from './veils';
import { brandFinish } from './yacht';
import { COLA_RED } from '../game/satire-ads';
import { cos, sin } from '../detmath';
import { BOTTLE_HEIGHT, DECK_RADIUS, HALLS, VENUS_AIR, VENUS_SUN } from './venus';

/**
 * How Highball over Venus looks (where things are in world/venus): Colateral Cola's floating city,
 * new as only what the rich own is: an airship as wide as a town, its hull hung in tiers like a
 * chandelier, storeys of lit cabins in lacquer as deep as old wine edged with bronze, under a round deck of dark stone inlaid with gold, propellers in ducts round it, the
 * brand's neon bent round its collar; a promenade of planted beds and pavilions; six vaults of
 * glass full of gardens in gold ribs; at its middle the hotel, a Colateral Cola bottle 400 m high,
 * its lit rooms behind fluted red glass, lamps climbing it like fizz: the brand's largest
 * advertisement. Under the city the top
 * of the acid clouds as a sheet at the deck, the yellow haze all around the eye under it.
 */

/** The brand's colors: Colateral Cola's red, the white, the gold trim. */
const RED = COLA_RED;
const WHITE = 0xf2efe8;
/** The city's lacquer: the brand's red as deep as old wine, nearly black in the shade, so it sits in the dusk of the clouds and its lamps and neon carry the color. */
const WINE = 0x33070d;
/** Its trim: a dark bronze gold. */
const BRONZE = 0xa8743a;
/** The plates' seed (see armorSurface). */
const PLATES = 21101;

let materials: { paint: (color: number) => THREE.MeshPhysicalMaterial; gold: THREE.MeshPhysicalMaterial; sign: THREE.MeshBasicMaterial } | null = null;
/** The city's materials, made once: polished plates in a color, the gold, the brand's neon sign. */
function cityMaterials() {
  if (materials) return materials;
  const { paint, gold } = brandFinish(PLATES);
  gold.color.set(BRONZE);
  const sign = new THREE.MeshBasicMaterial({ map: logoSign('cola'), color: new THREE.Color().setScalar(LOGO_LIGHT), toneMapped: false });
  return (materials = { paint, gold, sign });
}

/** The stone of the deck and its kerbs, made once: matt, so the sun's light and the shadows on it are what the eye sees, never a mirrored sky. */
let stoneKept: THREE.MeshStandardMaterial | null = null;
function stone(): THREE.MeshStandardMaterial {
  if (stoneKept) return stoneKept;
  const { map, normal } = armorSurface(PLATES);
  return (stoneKept = new THREE.MeshStandardMaterial({ color: 0xa8967c, map, normalMap: normal, roughness: 0.82, metalness: 0 }));
}

/** Gold lying flat, matt gold leaf, made once: polished, it would mirror the empty sky and read as brown paint. */
let leafKept: THREE.MeshStandardMaterial | null = null;
const flatGold = () => (leafKept ??= new THREE.MeshStandardMaterial({ color: BRONZE, roughness: 0.5, metalness: 0.15 }));

/** The deck's paving: a tile of slabs (units, 40 m across, a slab 5 m), each in a tone of its own, its joints dark, its veins faint. */
const PAVING_TILE = 800;
let slabs: THREE.CanvasTexture | null = null;
function paving(tone: number): THREE.MeshStandardMaterial {
  if (!slabs) {
    const veins = new Noise(21112);
    const random = new Randomizer(21113);
    const tones = Array.from({ length: 64 }, () => random.range(0.84, 1));
    slabs = pixelTexture(512, (x, y, rgb) => {
      const [u, w] = [x % 64, y % 64];
      const joint = u < 2 || w < 2 ? 0.62 : u < 3 || w < 3 ? 0.85 : 1;
      const vein = 1 - 0.1 * Math.max(0, 1 - 9 * Math.abs(veins.fractal(x / 40, 0.4, y / 40, 4)));
      rgb.fill(tones[(y >> 6) * 8 + (x >> 6)] * joint * vein);
    });
    slabs.anisotropy = 16;
  }
  return new THREE.MeshStandardMaterial({ color: tone, map: slabs, roughness: 0.7, metalness: 0 });
}

/** The promenade's planted beds round the deck: the ring they lie on, how many, a bed's half length and half width, its kerb's height (units, 1.5 m). */
const BEDS = { ring: 5150, count: 24, long: 430, wide: 130, kerb: 30 };
/** The pavilions on the promenade, one before each landing round: their ring and radius (units). */
const PAVILIONS = { ring: 6900, radius: 330 };
/** The promenade between the tower and the halls: beds in stone kerbs with a hedge and clipped trees, and round pavilions under awnings striped in the brand's red and white, on gold posts. `top` the deck's height. */
function promenade(top: number): THREE.Group {
  const { gold } = cityMaterials();
  const group = new THREE.Group();
  const kerbs: THREE.BufferGeometry[] = [];
  const hedges: THREE.BufferGeometry[] = [];
  const spots: THREE.Vector4[] = [];
  const r = new Randomizer(21104);
  for (let k = 0; k < BEDS.count; k++) {
    const angle = ((k + 0.5) / BEDS.count) * Math.PI * 2;
    const place = (part: THREE.BufferGeometry) => rotateY(part.translate(BEDS.ring, top, 0), angle);
    kerbs.push(place(boxUv(new THREE.BoxGeometry(BEDS.wide * 2, BEDS.kerb, BEDS.long * 2).translate(0, BEDS.kerb / 2, 0), ARMOR_TILE)));
    hedges.push(place(new THREE.BoxGeometry(BEDS.wide * 1.6, 34, BEDS.long * 1.88).translate(0, BEDS.kerb + 17, 0)));
    for (const z of [-0.66, -0.22, 0.22, 0.66]) {
      const spot = rotateY(new THREE.BufferGeometry().setFromPoints([new THREE.Vector3(BEDS.ring, 0, z * BEDS.long)]), angle).getAttribute('position');
      spots.push(new THREE.Vector4(spot.getX(0), 0, spot.getZ(0), r.range(0.8, 1.1)));
    }
  }
  group.add(new THREE.Mesh(mergeGeometries(kerbs), stone()), new THREE.Mesh(mergeGeometries(hedges), new THREE.MeshStandardMaterial({ color: 0x2c4a1c, roughness: 1 })));
  group.add(plantTrees(spots, top + BEDS.kerb, r));
  const red: THREE.BufferGeometry[] = [];
  const white: THREE.BufferGeometry[] = [];
  const posts: THREE.BufferGeometry[] = [];
  const GORES = 16;
  for (let k = 0; k < HALLS; k++) {
    const bearing = (k / HALLS) * Math.PI * 2;
    const [x, z] = [cos(bearing) * PAVILIONS.ring, sin(bearing) * PAVILIONS.ring];
    for (let n = 0; n < GORES; n++) {
      const from = (n / GORES) * Math.PI * 2;
      const gore = new THREE.LatheGeometry([new THREE.Vector2(PAVILIONS.radius, 132), new THREE.Vector2(PAVILIONS.radius, 160), new THREE.Vector2(PAVILIONS.radius * 0.45, 215), new THREE.Vector2(4, 290)], 3, from, (Math.PI * 2) / GORES);
      (n % 2 ? red : white).push(gore.translate(x, top, z));
      if (n % 2) posts.push(boxUv(new THREE.CylinderGeometry(7, 7, 160, 6).translate(x + sin(from) * (PAVILIONS.radius - 14), top + 80, z + cos(from) * (PAVILIONS.radius - 14)), GOLD_TILE));
    }
    posts.push(boxUv(new THREE.SphereGeometry(24, 12, 8).translate(x, top + 300, z), GOLD_TILE));
    // the bar under the awning
    white.push(new THREE.CylinderGeometry(110, 110, 26, 24).translate(x, top + 40, z));
    red.push(new THREE.CylinderGeometry(95, 95, 40, 24).translate(x, top + 20, z));
  }
  const cloth = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.85, side: THREE.DoubleSide });
  group.add(new THREE.Mesh(mergeGeometries(red), cloth(RED)), new THREE.Mesh(mergeGeometries(white), cloth(WHITE)), new THREE.Mesh(mergeGeometries(posts), gold));
  return group;
}

/**
 * The hull under the deck, in tiers like a chandelier's, each a wall of storeys and a slope in to
 * the next: where each wall stands (its radius) and from where to where under the deck's underside
 * (units), the last closing in the keel's lantern.
 */
const TIERS = [[10340, 0, 560], [8900, 800, 1300], [7000, 1560, 2020], [4900, 2260, 2660]] as const;
const KEEL = [[4900, 2660], [3300, 2880], [1500, 3010], [1100, 3040], [1100, 3300], [500, 3400], [1, 3400]] as const;
/** The widths of a storey's window and of its glass, and a storey's height in the hull (units, 5 m, 4 m and 7.5 m). */
const CABIN = { wide: 96, glass: [40, 36], high: 150 } as const;
/** A round wall at `radius` from `y0` up to `y1`: its windows, storey over storey, most of them lit, every eighth a pier. */
function cabins(radius: number, y0: number, y1: number, r: Randomizer): Pane[] {
  const panes: Pane[] = [];
  const rows = Math.floor((y1 - y0 - 60) / CABIN.high);
  const count = Math.floor((2 * Math.PI * radius) / CABIN.wide / 8) * 8;
  for (let row = 0; row < rows; row++) for (let k = 0; k < count; k++) {
    if (k % 8 === 0) continue;
    const angle = (k / count) * Math.PI * 2;
    const facing = new THREE.Vector3(cos(angle), 0, sin(angle));
    panes.push({ at: facing.clone().multiplyScalar(radius + 4).setY((y0 + y1) / 2 + (row - (rows - 1) / 2) * CABIN.high), half: CABIN.glass, facing, lit: r.nextFloat() < 0.9, cold: false });
  }
  return panes;
}
/** A round body through `points` (radius, height), every edge between two of them sharp. */
const crisp = (points: readonly (readonly [number, number])[], segments: number) => mergeGeometries(points.slice(1).map(([radius, y], k) => {
  const [from, at] = points[k];
  return tiledUv(new THREE.LatheGeometry([new THREE.Vector2(radius, y), new THREE.Vector2(from, at)], segments), 2 * Math.PI * Math.max(from, radius), Math.max(60, Math.abs(y - at), Math.abs(radius - from)), ARMOR_TILE);
}));

/**
 * The city's body in its deck's box's frame (`half` its half extents), looks for the whole round of
 * it: an airship as wide as a town. Its hull tiers of cabins in dark lacquer, a lantern at the keel, full of the
 * air that carries it; over it the collar with three storeys more and the brand's neon, ducted
 * propellers on arms that hold it against the wind; on the collar the round deck, a promenade
 * inlaid with gold rings and rays, its glass balustrade, lamps, and landing rounds for the guests.
 */
export function platform(half: THREE.Vector3): THREE.Group {
  const { paint, gold, sign } = cityMaterials();
  const group = new THREE.Group();
  const [top, under] = [half.y, -half.y];
  const ring = (radius: number, thick: number, y: number) => tiledUv(rotateX(new THREE.TorusGeometry(radius, thick, 8, 144), Math.PI / 2), 2 * Math.PI * radius, 2 * Math.PI * thick, GOLD_TILE).translate(0, y, 0);
  const trim: THREE.BufferGeometry[] = [ring(DECK_RADIUS + 10, 55, top - 10), ring(DECK_RADIUS + 10, 45, under + 40)];
  // the hull, tier under tier, an edge of gold on each, and the lantern at its keel
  const r = new Randomizer(21114);
  const outline: [number, number][] = [];
  const panes: Pane[] = [];
  for (const [radius, from, to] of TIERS) {
    outline.push([radius, under - from], [radius, under - to]);
    trim.push(ring(radius + 6, 26, under - from), ring(radius + 6, 34, under - to));
    panes.push(...cabins(radius, under - to, under - from, r));
    // piers between the windows, from edge to edge
    const count = Math.floor((2 * Math.PI * radius) / CABIN.wide / 8);
    for (let k = 0; k < count; k++) trim.push(boxUv(rotateY(new THREE.BoxGeometry(46, to - from, 40).translate(radius + 8, under - (from + to) / 2, 0), -(k / count) * Math.PI * 2), GOLD_TILE));
  }
  for (const [radius, deep] of KEEL.slice(1)) outline.push([radius, under - deep]);
  trim.push(ring(1110, 40, under - 3040), ring(1110, 40, under - 3300));
  group.add(new THREE.Mesh(crisp(outline, 96), paint(WINE)));
  // the collar: three storeys of cabins round the deck, the brand's neon bent over them on every side
  group.add(new THREE.Mesh(crisp([[DECK_RADIUS, top], [DECK_RADIUS, under], [TIERS[0][0], under]], 144), paint(WINE)));
  const boards = Array.from({ length: 4 }, (_, k) => wrappedSign(4400, 1000, DECK_RADIUS + 14, k + 0.5));
  group.add(new THREE.Mesh(mergeGeometries(boards), sign));
  const signs = boards.map((board) => {
    board.computeBoundingBox();
    const at = board.boundingBox!.getCenter(new THREE.Vector3()).setY(0);
    return at.normalize();
  });
  panes.push(...cabins(DECK_RADIUS, under + 160, top - 160, r).filter(({ facing }) => signs.every((at) => facing.dot(at) < cos(0.23))));
  group.add(litWindows(panes, 0.7));
  // the deck: paved in rings about the hotel, ivory within, honey round the halls, ivory along the rim
  for (const [inner, outer, tone] of [[0, 5600, 0x9c8a72], [5600, 9700, 0x6e5a45], [9700, DECK_RADIUS, 0x9c8a72]]) {
    const ringed = rotateX(new THREE.RingGeometry(Math.max(1, inner), outer, 144, 12), -Math.PI / 2).translate(0, top, 0);
    const uv = ringed.getAttribute('uv');
    const at = ringed.getAttribute('position');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / PAVING_TILE, at.getZ(i) / PAVING_TILE);
    group.add(new THREE.Mesh(ringed, paving(tone)));
  }
  group.add(promenade(top));
  const brass: THREE.BufferGeometry[] = [];
  const inlay = (inner: number, outer: number, y = top + 5) => boxUv(rotateX(new THREE.RingGeometry(inner, outer, 144), -Math.PI / 2).translate(0, y, 0), GOLD_TILE);
  brass.push(inlay(2300, 2420), inlay(5570, 5630), inlay(9660, 9740));
  for (let k = 0; k < 12; k++) brass.push(boxUv(rotateY(rotateX(new THREE.PlaneGeometry(7300, k % 2 ? 26 : 60), -Math.PI / 2).translate(6050, top + 5, 0), (k / 12) * Math.PI * 2), GOLD_TILE));
  // a red carpet of lacquer round the tower's foot, steps up to it
  for (const [radius, high] of [[2300, 50], [2150, 100], [2000, 150]]) {
    group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(radius, radius, high, 96), 2 * Math.PI * radius, high, ARMOR_TILE).translate(0, top + high / 2, 0), paint(radius === 2150 ? 0x6a5236 : WINE)));
    trim.push(ring(radius, 9, top + high));
  }
  // the guests' landing rounds, between the halls, near the rim
  const lit: THREE.BufferGeometry[] = [];
  for (let k = 0; k < HALLS; k++) {
    const bearing = (k / HALLS) * Math.PI * 2;
    const [x, z] = [cos(bearing) * 8300, sin(bearing) * 8300];
    group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(780, 820, 60, 64), 5000, 60, ARMOR_TILE).translate(x, top + 30, z), paint(WINE)));
    for (const [inner, outer] of [[700, 740], [300, 330]]) brass.push(inlay(inner, outer, top + 63).translate(x, 0, z));
    for (let n = 0; n < 12; n++) lit.push(new THREE.SphereGeometry(16, 8, 6).translate(x + cos((n / 12) * Math.PI * 2) * 770, top + 72, z + sin((n / 12) * Math.PI * 2) * 770));
  }
  // the balustrade: glass between gold posts round the rim; lamps on the posts, and on the hull's ribs below
  const glass = new THREE.Mesh(clear(new THREE.CylinderGeometry(DECK_RADIUS - 60, DECK_RADIUS - 60, 90, 144, 1, true).translate(0, top + 45, 0)), hallGlass());
  group.add(glass);
  trim.push(ring(DECK_RADIUS - 60, 8, top + 92));
  for (let k = 0; k < 72; k++) {
    const angle = (k / 72) * Math.PI * 2;
    const [c, s] = [cos(angle), sin(angle)];
    trim.push(boxUv(new THREE.CylinderGeometry(9, 9, 150, 6).translate(c * (DECK_RADIUS - 60), top + 75, s * (DECK_RADIUS - 60)), GOLD_TILE));
    lit.push(new THREE.SphereGeometry(20, 8, 6).translate(c * (DECK_RADIUS - 60), top + 165, s * (DECK_RADIUS - 60)));
    if (k % 3 === 0) for (const [radius, , to] of TIERS) lit.push(new THREE.SphereGeometry(26, 8, 6).translate(c * (radius + 46), under - to, s * (radius + 46)));
  }
  // the propellers in their ducts, on arms under the collar, two facing each way
  const blades: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    const place = (part: THREE.BufferGeometry) => rotateY(part.translate(DECK_RADIUS + 620, under - 260, 0), angle);
    group.add(new THREE.Mesh(place(tiledUv(rotateX(new THREE.LatheGeometry([[470, -230], [520, -160], [540, 0], [505, 190], [478, 230], [462, 160], [455, 0], [470, -230]].map(([x, y]) => new THREE.Vector2(x, y)), 48), Math.PI / 2), 3200, 1000, ARMOR_TILE)), paint(WINE)));
    trim.push(place(tiledUv(new THREE.TorusGeometry(476, 14, 8, 48).translate(0, 0, 225), 3000, 90, GOLD_TILE)));
    trim.push(place(boxUv(rotateX(new THREE.CapsuleGeometry(70, 190, 8, 20), Math.PI / 2), GOLD_TILE)));
    trim.push(place(boxUv(new THREE.BoxGeometry(900, 90, 130).translate(-900, 130, 0), GOLD_TILE)), place(boxUv(new THREE.BoxGeometry(940, 26, 60), GOLD_TILE)));
    for (let b = 0; b < 5; b++) blades.push(place(rotateZ(rotateY(new THREE.BoxGeometry(80, 380, 10), 0.5).translate(0, 250, 90), (b / 5) * Math.PI * 2)));
  }
  group.add(new THREE.Mesh(mergeGeometries(blades), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.4, metalness: 0.7 })));
  group.add(new THREE.Mesh(mergeGeometries(trim.map(unindexed)), gold), new THREE.Mesh(mergeGeometries(brass.map(unindexed)), flatGold()));
  group.add(new THREE.Mesh(mergeGeometries(lit), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.55).multiplyScalar(2.4), toneMapped: false })));
  return withCollider(group, half);
}

/** A piece of the city that only collides: the bottle's neck (see cityPlacements). */
export const colliderOnly = (half: THREE.Vector3): THREE.Group => withCollider(new THREE.Group(), half);

/** The stone foot a hall's gardens stand on (units, 3 m). */
const PLINTH = 60;

/** A geometry with its corners shared, so its light runs smoothly over its faces. */
function rounded(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  geometry.deleteAttribute('normal');
  geometry.deleteAttribute('uv');
  return mergeVertices(geometry);
}

/** A tree's crown (units, some 8 m across): clumps of leaves about its middle, rough, their undersides and the hollows between them dark; a `bush` a single clump, since a hall has hundreds. */
function crownGeometry(bush = false): THREE.BufferGeometry {
  const r = new Randomizer(21105);
  const rough = new Noise(21106);
  const clumps = [[0, 30, 0, 62], ...Array.from({ length: 6 }, (_, k) => {
    const angle = (k / 6) * Math.PI * 2;
    return [cos(angle) * 48, r.range(-28, 18), sin(angle) * 48, r.range(40, 54)];
  })].slice(0, bush ? 1 : 7).map(([x, y, z, size]) => {
    if (bush) [y, size] = [0, 88];
    const clump = rounded(new THREE.IcosahedronGeometry(size, bush ? 2 : 1)).translate(x, y, z);
    const position = clump.getAttribute('position');
    const at = new THREE.Vector3();
    const middle = new THREE.Vector3(x, y, z);
    for (let i = 0; i < position.count; i++) {
      at.fromBufferAttribute(position, i);
      const swell = 0.7 + 0.75 * rough.fractal(at.x / 13 + 50, at.y / 13 + 50, at.z / 13 + 50, 3);
      at.sub(middle).multiplyScalar(swell).add(middle);
      position.setXYZ(i, at.x, at.y, at.z);
    }
    return clump;
  });
  const crown = mergeGeometries(clumps);
  crown.computeVertexNormals();
  const position = crown.getAttribute('position');
  const shade: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const out = Math.sqrt(position.getX(i) * position.getX(i) + position.getZ(i) * position.getZ(i) + position.getY(i) * position.getY(i)) / 95;
    const light = Math.min(1, Math.max(0.18, 0.25 + 0.5 * out + position.getY(i) / 220));
    shade.push(light, light, light);
  }
  return crown.setAttribute('color', new THREE.Float32BufferAttribute(shade, 3));
}

let crownKept: THREE.BufferGeometry | null = null;
let bushKept: THREE.BufferGeometry | null = null;
/** Leaves at `spots` (x and z, and their size as w), each `crown` turned its own way in its own green, its middle at `level` (one draw call). */
function foliage(crown: THREE.BufferGeometry, spots: readonly THREE.Vector4[], level: (size: number) => number, r: Randomizer): THREE.InstancedMesh {
  const leaves = new THREE.InstancedMesh(crown, new THREE.MeshStandardMaterial({ roughness: 0.95, vertexColors: true }), spots.length);
  const place = new THREE.Matrix4();
  const green = new THREE.Color();
  for (const [k, { x, z, w }] of spots.entries()) {
    const turn = r.range(0, Math.PI * 2);
    leaves.setMatrixAt(k, place.makeBasis(new THREE.Vector3(cos(turn) * w, 0, sin(turn) * w), new THREE.Vector3(0, w, 0), new THREE.Vector3(-sin(turn) * w, 0, cos(turn) * w)).setPosition(x, level(w), z));
    leaves.setColorAt(k, green.setRGB(r.range(0.11, 0.24), r.range(0.26, 0.44), r.range(0.06, 0.12)));
  }
  return leaves;
}

/** The undergrowth at `spots` on `ground`; it throws no shadow, the hill it covers and the trees over it do. */
function plantBushes(spots: readonly THREE.Vector4[], ground: number, r: Randomizer): THREE.InstancedMesh {
  bushKept ??= crownGeometry(true);
  const bushes = foliage(bushKept, spots, (size) => ground + 40 * size, r);
  bushes.userData.shadowless = true;
  return bushes;
}

/** Trees at `spots` on `ground` (two draw calls). */
function plantTrees(spots: readonly THREE.Vector4[], ground: number, r: Randomizer): THREE.Group {
  crownKept ??= crownGeometry();
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(7, 10, 130, 6), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), spots.length);
  const place = new THREE.Matrix4();
  for (const [k, { x, z, w }] of spots.entries()) trunk.setMatrixAt(k, place.makeScale(w, w, w).setPosition(x, ground + 65 * w, z));
  return new THREE.Group().add(foliage(crownKept, spots, (size) => ground + 170 * size, r), trunk);
}

/** A palm (units, 13 m high): a leaning ringed trunk, and fronds arching out of its top, each a blade folded along its rib. */
function palmGeometry(): { trunk: THREE.BufferGeometry; crown: THREE.BufferGeometry } {
  const HIGH = 230;
  const r = new Randomizer(21109);
  const trunk = new THREE.CylinderGeometry(6, 11, HIGH, 7, 10).translate(0, HIGH / 2, 0);
  const bark = trunk.getAttribute('position');
  const lean = (y: number) => (22 * y * y) / (HIGH * HIGH);
  for (let i = 0; i < bark.count; i++) {
    const ringed = Math.round((bark.getY(i) / HIGH) * 10) % 2 ? 1.18 : 1;
    bark.setXYZ(i, bark.getX(i) * ringed + lean(bark.getY(i)), bark.getY(i), bark.getZ(i) * ringed);
  }
  trunk.computeVertexNormals();
  const corners: number[] = [];
  const shades: number[] = [];
  const FRONDS = 15;
  const STEPS = 7;
  for (let k = 0; k < FRONDS; k++) {
    const angle = (k / FRONDS) * Math.PI * 2 * 2 + r.range(-0.15, 0.15);
    const [c, z] = [cos(angle), sin(angle)];
    const long = r.range(105, 135);
    const rise = k < FRONDS / 2 ? r.range(50, 75) : r.range(5, 30);
    /** The rib and the blade's two edges at `t` along the frond. */
    const at = (t: number, side: number) => {
      const out = long * t;
      const wide = side * 17 * sin(Math.PI * Math.min(1, 0.12 + t * 0.9));
      return [lean(HIGH) + c * out - z * wide, HIGH + rise * t * 2 - (rise * 2 + 62) * t * t - Math.abs(side) * 9, z * out + c * wide];
    };
    for (let n = 0; n < STEPS; n++) for (const side of [-1, 1]) {
      const [t, u] = [n / STEPS, (n + 1) / STEPS];
      const [a, b, p, q] = [at(t, 0), at(u, 0), at(t, side), at(u, side)];
      corners.push(...a, ...b, ...p, ...p, ...b, ...q);
      for (const share of [t, u, t, t, u, u]) {
        const light = 0.45 + 0.55 * share;
        shades.push(light, light, light);
      }
    }
  }
  const crown = new THREE.BufferGeometry();
  crown.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  crown.setAttribute('color', new THREE.Float32BufferAttribute(shades, 3));
  crown.computeVertexNormals();
  return { trunk, crown };
}

/** A stretch of tomato vines on their trellis (units, 12 m long, 4 m high): leaves in lumps, hung with fruit. */
function vineGeometry(): THREE.BufferGeometry {
  const rough = new Noise(21110);
  const vine = new THREE.BoxGeometry(240, 80, 26, 30, 10, 4).translate(0, 40, 0);
  const position = vine.getAttribute('position');
  const colors: number[] = [];
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const lump = rough.fractal(x / 14 + 40, y / 14 + 40, z / 14 + 40, 2);
    const out = lump * 22 - 6;
    // by where a corner lies, so the faces that meet at it stay together
    position.setXYZ(i, x + (Math.abs(x) > 119 ? Math.sign(x) * out * 0.3 : 0), y + (y > 79 ? out : 0), z + (Math.abs(z) > 12 ? Math.sign(z) * out : 0));
    const fruit = rough.fractal(x / 5 + 90, y / 5 + 90, z / 5 + 90, 1) > 0.42 && y < 66;
    const light = (0.35 + 0.65 * (y / 80)) * (0.6 + 0.6 * Math.max(0, lump));
    colors.push(...(fruit ? [0.7, 0.05, 0.03] : [0.17 * light, 0.38 * light, 0.08 * light]));
  }
  vine.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  vine.computeVertexNormals();
  return vine;
}

/** The hills at a hall's two ends: how many steps, a step's height (units, 5 m), and the share of the vault's end the lowest covers. */
const TERRACES = { steps: 3, high: 100, wide: 0.84 };
/** The pond at a hall's middle (units, 16 m across its radius). */
const POND = 320;

let growth: { palm: ReturnType<typeof palmGeometry>; vine: THREE.BufferGeometry; bark: THREE.Material; leaf: THREE.Material; earth: THREE.Material; water: THREE.Material } | null = null;
/** What grows in the halls and what it stands in, made once. */
const grown = () => (growth ??= {
  palm: palmGeometry(),
  vine: vineGeometry(),
  bark: new THREE.MeshStandardMaterial({ color: 0x6b5238, roughness: 1 }),
  leaf: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75, side: THREE.DoubleSide }),
  earth: new THREE.MeshStandardMaterial({ color: 0x2c2415, roughness: 1 }),
  water: new THREE.MeshPhysicalMaterial({ color: 0x0d3a3c, roughness: 0.04, metalness: 0, envMap: shine(), envMapIntensity: 1.2 }),
});

/**
 * A hall's gardens on `ground` in its frame: at each end a hill in steps of stone, planted with
 * palms and clipped trees; between them the tomatoes on their trellises, row by row; a pond in the
 * middle where the paths of pale stone cross.
 */
function gardens(half: THREE.Vector3, ground: number): THREE.Group {
  const { gold } = cityMaterials();
  const { palm, vine, bark, leaf, earth, water } = grown();
  const r = new Randomizer(21103);
  const group = new THREE.Group();
  const straight = half.x - half.z;
  const paved: THREE.BufferGeometry[] = [];
  const soil: THREE.BufferGeometry[] = [];
  const palms: THREE.Vector4[] = [];
  const low: THREE.Vector4[][] = Array.from({ length: TERRACES.steps }, () => []);
  for (const end of [-1, 1]) {
    for (let step = 0; step < TERRACES.steps; step++) {
      const radius = half.z * TERRACES.wide * (1 - step * 0.27);
      const y = ground + step * TERRACES.high;
      const x = end * (straight + 40);
      paved.push(boxUv(new THREE.CylinderGeometry(radius, radius + 8, TERRACES.high, 48).translate(x, y + TERRACES.high / 2, 0), ARMOR_TILE));
      soil.push(new THREE.CylinderGeometry(radius - 16, radius - 16, 12, 48).translate(x, y + TERRACES.high + 4, 0));
      // the planted ring of the step, thick with green, palms among it, one group on the top
      const inner = step === TERRACES.steps - 1 ? 0 : half.z * TERRACES.wide * (1 - (step + 1) * 0.27);
      const count = step === TERRACES.steps - 1 ? 12 : 26 - step * 6;
      for (let n = 0; n < count; n++) {
        const angle = ((n + r.range(-0.3, 0.3)) / count) * Math.PI * 2;
        const out = inner + 45 + (radius - inner - 90) * r.nextFloat();
        const [px, pz] = [x + cos(angle) * out, sin(angle) * out];
        const room = vaultAt(half, Math.abs(px) + 60, Math.abs(pz) + 60) * (half.y * 2 - PLINTH) - (step + 1) * TERRACES.high;
        if (n % 3 === 0 && room > 420) palms.push(new THREE.Vector4(px, y + TERRACES.high, pz, Math.min(1.7, room / 330) * r.range(0.8, 1)));
        else if (room > 130) low[step].push(new THREE.Vector4(px, 0, pz, Math.min(0.62, room / 300) * r.range(0.7, 1)));
      }
    }
  }
  const under: THREE.Vector4[][] = Array.from({ length: TERRACES.steps }, () => []);
  // the undergrowth: bushes shoulder to shoulder over every step's earth, over its edge here and there
  for (const end of [-1, 1]) for (let step = 0; step < TERRACES.steps; step++) {
    const radius = half.z * TERRACES.wide * (1 - step * 0.27);
    const inner = step === TERRACES.steps - 1 ? 0 : half.z * TERRACES.wide * (1 - (step + 1) * 0.27);
    for (let out = radius - 26; out > inner + 20; out -= 74) for (let n = 0, count = Math.floor((out * Math.PI * 2) / 92); n < count; n++) {
      const angle = ((n + r.range(-0.4, 0.4)) / count) * Math.PI * 2;
      under[step].push(new THREE.Vector4(end * (straight + 40) + cos(angle) * out, 0, sin(angle) * out, r.range(0.5, 0.75)));
    }
  }
  for (const [step, spots] of under.entries()) group.add(plantBushes(spots, ground + (step + 1) * TERRACES.high, r));
  for (const [step, spots] of low.entries()) group.add(plantTrees(spots, ground + (step + 1) * TERRACES.high - 34, r));
  // the pond, its rim of stone and gold
  paved.push(boxUv(rotateX(new THREE.TorusGeometry(POND, 16, 8, 64), Math.PI / 2).translate(0, ground + 14, 0), ARMOR_TILE));
  group.add(new THREE.Mesh(rotateX(new THREE.CircleGeometry(POND, 64), -Math.PI / 2).translate(0, ground + 16, 0), water));
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    palms.push(new THREE.Vector4(cos(angle) * (POND + 90), ground, sin(angle) * (POND + 90), r.range(1, 1.35)));
  }
  // the trellises, off the two paths and the pond
  const rows: THREE.Matrix4[] = [];
  const frames: THREE.BufferGeometry[] = [];
  const reach = straight - half.z * TERRACES.wide * 0.3;
  for (let z = -half.z + 150; z <= half.z - 150; z += 75) {
    if (Math.abs(z) < 70) continue;
    for (let x = -reach + 120; x <= reach - 120; x += 250) {
      if (Math.abs(x) < 190 && Math.abs(z) < POND + 190) continue;
      if (Math.sqrt(x * x + z * z) < POND + 210 || [-1, 1].some((end) => Math.sqrt((x - end * (straight + 40)) * (x - end * (straight + 40)) + z * z) < half.z * TERRACES.wide + 130)) continue;
      rows.push(new THREE.Matrix4().makeTranslation(x, ground + 6, z));
      soil.push(new THREE.BoxGeometry(246, 12, 44).translate(x, ground + 6, z));
      for (const post of [-120, 120]) frames.push(boxUv(new THREE.BoxGeometry(4, 104, 4).translate(x + post, ground + 52, z), GOLD_TILE));
    }
  }
  const vines = new THREE.InstancedMesh(vine, leaf, rows.length);
  for (const [k, row] of rows.entries()) vines.setMatrixAt(k, row);
  if (rows.length) group.add(vines);
  if (frames.length) group.add(new THREE.Mesh(mergeGeometries(frames), gold));
  // the palms
  const trunks = new THREE.InstancedMesh(palm.trunk, bark, palms.length);
  const crowns = new THREE.InstancedMesh(palm.crown, leaf, palms.length);
  const place = new THREE.Matrix4();
  const green = new THREE.Color();
  for (const [k, { x, y, z, w }] of palms.entries()) {
    const turn = r.range(0, Math.PI * 2);
    place.makeBasis(new THREE.Vector3(cos(turn) * w, 0, sin(turn) * w), new THREE.Vector3(0, w, 0), new THREE.Vector3(-sin(turn) * w, 0, cos(turn) * w)).setPosition(x, y, z);
    trunks.setMatrixAt(k, place);
    crowns.setMatrixAt(k, place);
    crowns.setColorAt(k, green.setRGB(r.range(0.2, 0.32), r.range(0.42, 0.58), r.range(0.1, 0.16)));
  }
  group.add(trunks, crowns);
  group.add(new THREE.Mesh(mergeGeometries(paved), stone()), new THREE.Mesh(mergeGeometries(soil), earth));
  return group;
}

/** The warm glass of the city's halls and balustrades, made once; a pane's own share of mist in its vertex color's alpha. */
let glassKept: THREE.MeshStandardMaterial | null = null;
const hallGlass = () => (glassKept ??= paneGlass({ color: 0xf4f8ee, vertexColors: true, roughness: 0.04, opacity: 0.09, reflection: 1.1, side: THREE.DoubleSide }));
/** `geometry` with the same clear glass all over. */
const clear = (geometry: THREE.BufferGeometry) => geometry.setAttribute('color', new THREE.Float32BufferAttribute(new Array(geometry.getAttribute('position').count * 4).fill(1), 4));

/** How high a hall's glass stands over (x, z) of its floor, over its height: a vault with rounded ends, `half` its half extents. */
export function vaultAt(half: THREE.Vector3, x: number, z: number): number {
  const along = Math.max(0, Math.abs(x) - (half.x - half.z)) / half.z;
  return Math.sqrt(Math.max(0, 1 - along * along - (z / half.z) * (z / half.z)));
}

/** The vault's frame: hoops along the straight, ribs round each end, rails from the wall to the crown. */
const HOOPS = 14;
const END_RIBS = 12;
const RAILS = 9;
/** The wall under the glass (units, 5 m). */
const WALL = 100;

/**
 * A hall in its box's frame (`half` its half extents): the city's gardens (see gardens) under one
 * long vault with rounded ends. A stone wall with a porch on each long side carries it; its glass
 * is set pane by pane in a narrow gold frame, no two lying quite alike, some misted by the
 * gardens' breath, some along the crown stood open; the plants' lamps hang under the crown.
 */
export function hall(half: THREE.Vector3): THREE.Group {
  const { gold } = cityMaterials();
  const group = new THREE.Group();
  const floor = -half.y;
  const ground = floor + PLINTH;
  const high = half.y * 2 - PLINTH - 60;
  const straight = half.x - half.z;
  /** The hall's floor plan drawn in by `inset`. */
  const plan = (inset: number) => {
    const shape = new THREE.Shape();
    shape.absarc(straight, 0, half.z - inset, -Math.PI / 2, Math.PI / 2, false);
    shape.absarc(-straight, 0, half.z - inset, Math.PI / 2, (3 * Math.PI) / 2, false);
    shape.closePath();
    return shape;
  };
  const raised = (shape: THREE.Shape, depth: number, y: number) => boxUv(rotateX(new THREE.ExtrudeGeometry(shape, { depth, bevelEnabled: false, curveSegments: 32 }), -Math.PI / 2).translate(0, y, 0), ARMOR_TILE);
  const ringed = plan(-14);
  ringed.holes.push(plan(16));
  group.add(new THREE.Mesh(mergeGeometries([raised(plan(-60), PLINTH, floor), raised(ringed, WALL, ground)]), stone()));
  group.add(gardens(half, ground + 2));

  // a point of the vault: `round` it from one end's middle along both long sides (0..1), `up` its curve (0 at the wall, 1 at the crown)
  const on = (bay: number, up: number) => {
    const rise = (up * Math.PI) / 2;
    const [out, y] = [cos(rise) * half.z, ground + WALL + sin(rise) * (high - WALL)];
    const k = bay % BAYS;
    // the bays: one long side, an end, the other side, the other end
    if (k < HOOPS) return new THREE.Vector3(-straight + (k / HOOPS) * 2 * straight, y, out);
    if (k < HOOPS + END_RIBS) {
      const angle = ((k - HOOPS) / END_RIBS) * Math.PI;
      return new THREE.Vector3(straight + sin(angle) * out, y, cos(angle) * out);
    }
    if (k < HOOPS * 2 + END_RIBS) return new THREE.Vector3(straight - ((k - HOOPS - END_RIBS) / HOOPS) * 2 * straight, y, -out);
    const angle = ((k - HOOPS * 2 - END_RIBS) / END_RIBS) * Math.PI;
    return new THREE.Vector3(-straight - sin(angle) * out, y, -cos(angle) * out);
  };
  const BAYS = (HOOPS + END_RIBS) * 2;
  const r = new Randomizer(21111);
  const corners: number[] = [];
  const normals: number[] = [];
  const mist: number[] = [];
  const ribs: THREE.BufferGeometry[] = [];
  const [across, down, out] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  for (let bay = 0; bay < BAYS; bay++) {
    const side = bay < HOOPS || (bay >= HOOPS + END_RIBS && bay < HOOPS * 2 + END_RIBS);
    for (let rail = 0; rail < RAILS; rail++) {
      const [a, b, c, d] = [on(bay, rail / RAILS), on(bay + 1, rail / RAILS), on(bay + 1, (rail + 1) / RAILS), on(bay, (rail + 1) / RAILS)];
      out.crossVectors(across.subVectors(b, a), down.subVectors(d, a)).normalize();
      // along the crown of the straight some panes stand open, hinged at their upper edge
      if (side && rail === RAILS - 2 && r.nextFloat() < 0.4) for (const low of [a, b]) low.addScaledVector(out, 60);
      out.x += r.range(-0.035, 0.035);
      out.y += r.range(-0.035, 0.035);
      out.z += r.range(-0.035, 0.035);
      out.normalize();
      const breath = r.nextFloat() < 0.12 ? r.range(2.5, 4.5) : r.range(0.7, 1.15);
      for (const p of [a, b, c, a, c, d]) {
        corners.push(p.x, p.y, p.z);
        normals.push(out.x, out.y, out.z);
        mist.push(1, 1, 1, breath);
      }
    }
    // the frame: every other hoop a strong one
    ribs.push(tiledUv(new THREE.TubeGeometry(new CentripetalCurve(Array.from({ length: RAILS + 1 }, (_, i) => on(bay, i / RAILS))), 18, bay % 2 ? 6 : 13, 5), 1600, 60, GOLD_TILE));
  }
  for (let rail = 0; rail < RAILS; rail++) ribs.push(tiledUv(new THREE.TubeGeometry(new CentripetalCurve(Array.from({ length: BAYS }, (_, bay) => on(bay, rail / RAILS)), true), BAYS * 2, rail ? 5 : 20, 5, true), 9000, 60, GOLD_TILE));
  const glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute(corners, 3));
  glass.setAttribute('normal', new THREE.Float32BufferAttribute(normals, 3));
  glass.setAttribute('color', new THREE.Float32BufferAttribute(mist, 4));
  group.add(new THREE.Mesh(glass, hallGlass()));
  ribs.push(tiledUv(rotateZ(new THREE.CapsuleGeometry(24, straight * 2, 6, 14), Math.PI / 2), 4000, 150, GOLD_TILE).translate(0, ground + high + 4, 0));

  // the plants' lamps, on their cables under the crown
  const lit: THREE.BufferGeometry[] = [];
  for (const z of [-0.4, 0, 0.4]) for (let k = 0; k < 6; k++) {
    const x = ((k + 0.5) / 6 - 0.5) * 2 * straight;
    const y = ground + WALL + (high - WALL) * vaultAt(half, x, z * half.z);
    lit.push(new THREE.BoxGeometry(130, 5, 16).translate(x, y - 130, z * half.z));
    ribs.push(boxUv(new THREE.BoxGeometry(138, 12, 24).translate(x, y - 120, z * half.z), GOLD_TILE));
    for (const wire of [-55, 55]) ribs.push(boxUv(new THREE.BoxGeometry(2, 120, 2).translate(x + wire, y - 58, z * half.z), GOLD_TILE));
  }
  group.add(new THREE.Mesh(mergeGeometries(lit), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.62).multiplyScalar(2), toneMapped: false })));

  // the porches: stone piers and a gold roof before dark glass doors
  const piers: THREE.BufferGeometry[] = [];
  const doors: THREE.BufferGeometry[] = [];
  const leaf: THREE.BufferGeometry[] = [];
  for (const side of [-1, 1]) {
    const z = side * (half.z + 20);
    for (const x of [-150, 150]) piers.push(boxUv(new THREE.BoxGeometry(40, 190, 120).translate(x, ground + 95, z), ARMOR_TILE));
    piers.push(boxUv(new THREE.BoxGeometry(360, 20, 220).translate(0, ground - 30, side * (half.z + 120)), ARMOR_TILE));
    // a barrel roof of gold over the porch
    leaf.push(tiledUv(rotateX(new THREE.CylinderGeometry(196, 196, 190, 24, 1, true, -Math.PI / 2, Math.PI), -Math.PI / 2), 620, 190, GOLD_TILE).scale(1, 0.55, 1).translate(0, ground + 186, z + side * 20));
    leaf.push(boxUv(new THREE.BoxGeometry(404, 14, 194).translate(0, ground + 190, z + side * 20), GOLD_TILE));
    for (const x of [-46, 46]) doors.push(new THREE.BoxGeometry(86, 170, 6).translate(x, ground + 85, z));
  }
  group.add(new THREE.Mesh(mergeGeometries(piers), stone()), new THREE.Mesh(mergeGeometries(leaf.map(unindexed)), flatGold()));
  group.add(new THREE.Mesh(mergeGeometries(doors), paneGlass({ color: 0x14201c })));
  group.add(new THREE.Mesh(mergeGeometries(ribs.map(unindexed)), gold));
  return withCollider(group, half);
}

/** The bottle's outline, a shell casing's: height over its foot and radius there (units): the rim, the groove over it, the straight body the label lies on, the steep shoulder, the neck and its lip. */
const OUTLINE = [[0, 1780], [330, 1790], [390, 1560], [560, 1560], [640, 1770], [4450, 1740], [5750, 780], [6100, 710], [7500, 700], [7560, 800], [7800, 800], [7860, 700], [BOTTLE_HEIGHT, 700]] as const;
/** Its radius at height `h`, smooth from one point of OUTLINE to the next. */
function bottleRadius(h: number): number {
  let k = 0;
  while (k < OUTLINE.length - 2 && h > OUTLINE[k + 1][0]) k++;
  const [[from, a], [to, b]] = [OUTLINE[k], OUTLINE[k + 1]];
  const t = Math.min(1, Math.max(0, (h - from) / (to - from)));
  return a + (b - a) * t * t * (3 - 2 * t);
}
/** The label's band (units over the foot). */
const LABEL = [2200, 3200] as const;
/** The flutes pressed into the glass: how many, how deep (a share of the radius), and where: on the body under and over the label and on the shoulder, let out towards the label and the neck. */
const FLUTES = 24;
const fluted = (h: number) => 0.035 * Math.max(0, Math.min(1, (h - 700) / 400, Math.max((LABEL[0] - 100 - h) / 400, Math.min((h - LABEL[1] - 100) / 400, (6600 - h) / 900))));
/** A hotel's storey and the width of a room's window (units, 4.4 m each), and how many of each the glass's picture holds. */
const STOREY = 88;
const ROOMS = 32;
const STOREYS = 16;

/** The hotel behind the glass: storeys of rooms, half of them lit, some with the curtain drawn, seen red through the glass. */
function roomsTexture(): THREE.CanvasTexture {
  const r = new Randomizer(21107);
  const rooms = Array.from({ length: ROOMS * STOREYS }, () => (r.nextFloat() < 0.42 ? r.range(0.5, 1) : 0));
  const drawn = rooms.map(() => r.nextFloat() < 0.3);
  const TEXELS = 512;
  return pixelTexture(TEXELS, (x, y, rgb) => {
    const [across, down] = [(x / TEXELS) * ROOMS, (y / TEXELS) * STOREYS];
    const room = Math.floor(down) * ROOMS + Math.floor(across);
    const [u, w] = [across % 1, down % 1];
    const pane = u > 0.27 && u < 0.73 && w > 0.3 && w < 0.78;
    const light = pane ? rooms[room] * (drawn[room] ? 0.45 : 0.6 + 0.4 * (1 - w)) : 0;
    // the glass's own deep red, the slabs a shade darker through it
    const glow = w > 0.9 ? 0.11 : 0.19;
    rgb[0] = glow + light * 0.68;
    rgb[1] = glow * 0.03 + light * 0.72;
    rgb[2] = glow * 0.04 + light * 0.36;
  });
}

const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
/** The fizz: lamps on the glass that climb from the foot to the cap as bubbles do: how many, and how long the fastest takes (s). */
const BUBBLES = 300;
const SIZE = new THREE.Vector2();
const RISE = 26;
/** The bubbles' points: their clock and the picture's height set as they are drawn (a class of its own, so a copy of the model keeps it). */
class Fizz extends THREE.Points<THREE.BufferGeometry, THREE.ShaderMaterial> {
  override onBeforeRender = (renderer: THREE.WebGLRenderer) => {
    const { time, height } = this.material.uniforms;
    time.value = still ? 0 : performance.now() / 1000;
    height.value = renderer.getDrawingBufferSize(SIZE).y / 2;
  };
}
/** The bubbles of light rising round the bottle (one draw call), its foot at `foot`. */
function fizz(foot: number): THREE.Points {
  const r = new Randomizer(21108);
  const seeds: number[] = [];
  for (let k = 0; k < BUBBLES; k++) seeds.push(r.nextFloat(), r.nextFloat(), r.range(0.35, 1));
  const geometry = new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(seeds, 3));
  geometry.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, foot + BOTTLE_HEIGHT / 2, 0), BOTTLE_HEIGHT * 0.6);
  const SAMPLES = 32;
  const uniforms = { time: { value: 0 }, height: { value: 1 }, radii: { value: Array.from({ length: SAMPLES + 1 }, (_, i) => bottleRadius((i / SAMPLES) * 7500)) } };
  return new Fizz(geometry, new THREE.ShaderMaterial({
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    toneMapped: false,
    // position: where round the bottle, where on its way up, its size
    vertexShader: /* glsl */ `
      uniform float time;
      uniform float height;
      uniform float radii[${SAMPLES + 1}];
      varying float glow;
      void main() {
        float way = fract(position.y + time * (0.5 + 0.5 * position.z) / ${RISE.toFixed(1)});
        float step = way * ${SAMPLES.toFixed(1)};
        int at = int(min(step, ${(SAMPLES - 1).toFixed(1)}));
        float radius = mix(radii[at], radii[at + 1], step - float(at)) * 1.045;
        float angle = 6.2831853 * position.x + 0.05 * sin(time * 1.7 + position.x * 90.0);
        vec4 seen = modelViewMatrix * vec4(cos(angle) * radius, ${foot.toFixed(1)} + way * 7500.0, sin(angle) * radius, 1.0);
        gl_Position = projectionMatrix * seen;
        float size = 130.0 * position.z * projectionMatrix[1][1] * height / max(1.0, -seen.z);
        gl_PointSize = clamp(size, 1.5, 96.0);
        // off the label, and gone where they are smaller than a pixel
        float over = way * 7500.0;
        float label = smoothstep(${LABEL[0] - 150}.0, ${LABEL[0]}.0, over) * (1.0 - smoothstep(${LABEL[1]}.0, ${LABEL[1] + 150}.0, over));
        glow = (1.0 - label) * smoothstep(0.0, 0.04, way) * (1.0 - smoothstep(0.96, 1.0, way)) * min(1.0, size / 1.5);
      }`,
    fragmentShader: /* glsl */ `
      varying float glow;
      void main() {
        float out_ = length(gl_PointCoord - 0.5) * 2.0;
        // a bright rim and a heart, as a bubble catches the light
        float light = (1.0 - smoothstep(0.75, 1.0, out_)) * (0.35 + 0.65 * smoothstep(0.4, 0.8, out_)) + 0.6 * (1.0 - smoothstep(0.0, 0.35, out_));
        gl_FragColor = vec4(vec3(1.0, 0.72, 0.45) * light * glow * 1.25, 1.0);
      }`,
  }));
}

/**
 * The bottle in its body's box's frame (`half` its half extents): Colateral Cola's largest
 * advertisement and the hotel its guests sleep in. A bottle of fluted red glass 400 m high in the shape of a shell casing, its
 * storeys of lit rooms behind the glass, the label's neon bent round it, lamps climbing it like
 * fizz, a gold crown cork with the bar under it.
 */
export function bottle(half: THREE.Vector3): THREE.Group {
  const { gold, sign, paint } = cityMaterials();
  const group = new THREE.Group();
  const foot = -half.y;
  const STEPS = 100;
  const profile = Array.from({ length: STEPS + 1 }, (_, i) => new THREE.Vector2(bottleRadius((i / STEPS) * BOTTLE_HEIGHT), (i / STEPS) * BOTTLE_HEIGHT));
  const glass = new THREE.LatheGeometry(profile, FLUTES * 8);
  const position = glass.getAttribute('position');
  const uv = glass.getAttribute('uv');
  for (let i = 0; i < position.count; i++) {
    const h = position.getY(i);
    // ribs of glass, round outside, a sharp groove between two
    const press = 1 + fluted(h) * (2 * Math.abs(sin(uv.getX(i) * Math.PI * FLUTES)) - 1);
    position.setXYZ(i, position.getX(i) * press, h, position.getZ(i) * press);
    uv.setXY(i, uv.getX(i) * 4, h / (STOREY * STOREYS));
  }
  glass.computeVertexNormals();
  const rooms = roomsTexture();
  rooms.anisotropy = 8;
  group.add(new THREE.Mesh(glass.translate(0, foot, 0), lacquer(new THREE.MeshPhysicalMaterial({ color: 0x4a070c, emissive: 0xffffff, emissiveMap: rooms, emissiveIntensity: 0.75, metalness: 0, roughness: 0.12, envMap: shine(), envMapIntensity: 0.55, clearcoat: 1, clearcoatRoughness: 0.05 }))));
  // the label: a dark band the brand's neon is bent round, between gold rails
  const middle = (LABEL[0] + LABEL[1]) / 2;
  const round = 1790 * 1.015;
  group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(round, round, LABEL[1] - LABEL[0], 96, 1, true), 2 * Math.PI * round, LABEL[1] - LABEL[0], ARMOR_TILE).translate(0, foot + middle, 0), paint(0x14090a)));
  group.add(new THREE.Mesh(mergeGeometries(Array.from({ length: 4 }, (_, k) => wrappedSign(2700, 675, round + 8, k).translate(0, foot + middle, 0))), sign));
  const trim: THREE.BufferGeometry[] = [];
  const ring = (radius: number, thick: number, y: number) => trim.push(tiledUv(rotateX(new THREE.TorusGeometry(radius, thick, 10, 96), Math.PI / 2), 2 * Math.PI * radius, 2 * Math.PI * thick, GOLD_TILE).translate(0, foot + y, 0));
  ring(round, 36, LABEL[0]);
  ring(round, 36, LABEL[1]);
  ring(1590, 90, 475);
  // the crown cork: a domed gold cap, its skirt pressed into teeth
  const TEETH = 21;
  const cork = new THREE.LatheGeometry([[1040, 0], [1010, 60], [900, 210], [850, 330], [760, 390], [420, 420], [1, 425]].map(([x, y]) => new THREE.Vector2(x, y)), TEETH * 8);
  const cap = cork.getAttribute('position');
  for (let i = 0; i < cap.count; i++) {
    const press = 1 + 0.07 * Math.max(0, 1 - cap.getY(i) / 230) * cos(cork.getAttribute('uv').getX(i) * Math.PI * 2 * TEETH);
    cap.setXYZ(i, cap.getX(i) * press, cap.getY(i), cap.getZ(i) * press);
  }
  cork.computeVertexNormals();
  trim.push(tiledUv(cork, 2 * Math.PI * 900, 1200, GOLD_TILE).translate(0, foot + BOTTLE_HEIGHT - 130, 0));
  group.add(new THREE.Mesh(mergeGeometries(trim), gold));
  // the bar under the cork: a ring of light
  group.add(new THREE.Mesh(new THREE.CylinderGeometry(812, 812, 120, 96, 1, true).translate(0, foot + 7680, 0), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.36).multiplyScalar(1.7), toneMapped: false })));
  group.add(fizz(foot));
  return withCollider(group, half);
}

/** The acid clouds' tops in the late light the haze over them lets through: an old copper, their haze's light a dull amber under the deck and a brown far down (see view/haze). */
const VENUS_DECK = new THREE.Color(0.055, 0.03, 0.03);
/** The sky's color on the horizon away from the sun, as skyDome draws it there: the far cloud tops go over into it. */
const VENUS_HORIZON = new THREE.Color(0.12, 0.053, 0.034);
export const VENUS_DECK_LIGHT = new THREE.Color(0.038, 0.02, 0.024);
export const VENUS_DEEP_LIGHT = new THREE.Color(0.007, 0.004, 0.009);
/** The accent of the acid clouds' swaths: a rose where the low sun shines through them. */
export const VENUS_ACCENT = new THREE.Color(0.05, 0.012, 0.026);
/** The curtains of light in Venus's air (see world/veils), the glow of the oxygen its sunlight splits off the carbon dioxide: a green hem, a red crown over it, as the city's wine red. */
export const VENUS_VEILS: VeilColors = [new THREE.Color(0.16, 0.95, 0.4), new THREE.Color(0.95, 0.1, 0.2)];

/** The sky dome's radius (units, 12 km), drawn behind everything and round the eye. */
const DOME = 240000;
/**
 * The air over the acid clouds, dim as a late afternoon behind a dust storm, so the city's own lamps count: amber and rose at the horizon, a dark violet overhead, a wide glow round
 * the sun, and high veils of haze drawn out by the wind, which runs round Venus in four days.
 */
function skyDome(): THREE.Mesh {
  const dome = new THREE.Mesh(new THREE.SphereGeometry(DOME, 48, 32), new THREE.ShaderMaterial({
    uniforms: { sun: { value: VENUS_SUN } },
    side: THREE.BackSide,
    depthWrite: false,
    vertexShader: /* glsl */ `
      varying vec3 way;
      void main() {
        way = position;
        gl_Position = projectionMatrix * viewMatrix * vec4(position + cameraPosition, 1.0);
        gl_Position.z = gl_Position.w * 0.9999995;
      }`,
    fragmentShader: /* glsl */ `
      uniform vec3 sun;
      varying vec3 way;
      ${SUN_IN_AIR}
      float cell(vec2 p) {
        p = fract(p * vec2(0.1031, 0.1030));
        p += dot(p, p.yx + 33.33);
        return fract((p.x + p.y) * p.y);
      }
      float soft(vec2 p) {
        vec2 i = floor(p);
        vec2 f = p - i;
        f = f * f * (3.0 - 2.0 * f);
        return mix(mix(cell(i), cell(i + vec2(1.0, 0.0)), f.x), mix(cell(i + vec2(0.0, 1.0)), cell(i + vec2(1.0, 1.0)), f.x), f.y);
      }
      void main() {
        vec3 view = normalize(way);
        float up = max(view.y, 0.0);
        vec3 color = mix(vec3(0.19, 0.105, 0.055), vec3(0.03, 0.026, 0.042), 1.0 - exp(-up * 2.8));
        // a band of rose over the horizon, where the light comes the longest way through the haze
        color += vec3(0.11, 0.028, 0.03) * exp(-up * up * 60.0);
        // the veils on a flat layer far over the city, thinning out towards the horizon
        vec2 at = view.xz / (up + 0.12) * vec2(0.9, 3.2) + 40.0;
        at += 0.9 * vec2(soft(at * 0.6 + 7.0), soft(at * 0.6 + 19.0));
        float veil = 0.5 * soft(at) + 0.28 * soft(at * 2.3 + 5.0) + 0.14 * soft(at * 5.1 + 11.0) + 0.08 * soft(at * 11.0 + 3.0);
        veil = smoothstep(0.42, 0.78, veil) * smoothstep(0.02, 0.3, up);
        float near = max(dot(view, normalize(sun)), 0.0);
        color = mix(color, mix(vec3(0.24, 0.125, 0.085), vec3(0.085, 0.07, 0.1), smoothstep(0.15, 0.7, up)), veil * 0.6);
        gl_FragColor = vec4(color * 0.4 + sunInAir(near) * (1.0 - 0.4 * veil), 1.0);
      }`,
  }));
  dome.frustumCulled = false;
  dome.renderOrder = -2;
  return dome;
}

/** Highball's sky: the air over the clouds, the top of the acid clouds as a sheet at the deck, and the haze all around the eye under it. */
export function highball(): THREE.Group {
  return new THREE.Group().add(skyDome(), hazeDeck(VENUS_AIR, VENUS_DECK, { sun: VENUS_SUN, rim: VENUS_HORIZON }), hazeBackdrop());
}
