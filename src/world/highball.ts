import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { withCollider } from './boneyard';
import { hazeBackdrop, hazeDeck } from './kraken';
import { Noise } from './noise';
import { Randomizer } from '../random';
import { pixelTexture } from '../view/textures';
import { wrappedSign } from './fittings';
import { ARMOR_TILE, boxUv, GOLD_TILE, lacquer, LOGO_LIGHT, logoSign, shine, tiledUv, unindexed } from '../view/surfaces';
import { CentripetalCurve, rotateX, rotateY, rotateZ } from '../detthree';
import { brandFinish } from './yacht';
import { COLA_RED } from '../game/satire-ads';
import { cos, pow, sin } from '../detmath';
import { BODY_HEIGHT, BOTTLE_HEIGHT, BOTTLE_RADIUS, DECK_RADIUS, HALLS, NECK_RADIUS, PLATFORM_THICK, VENUS_AIR } from './venus';

/**
 * How Highball over Venus looks (where things are in world/venus): Victory Cola's floating city,
 * new as only what the rich own is: an airship as wide as a town, its hull in the brand's red
 * lacquer and gold ribs under a round white deck inlaid with gold, propellers in ducts round it, the
 * brand's neon bent round its collar; six vaults of glass full of gardens in gold ribs; at its
 * middle the tower, a Victory Cola
 * bottle 400 m high in dark red glass lit from within, its label in neon. Under the city the top
 * of the acid clouds as a sheet at the deck, the yellow haze all around the eye under it.
 */

/** The brand's colors: Victory Cola's red, the white, the gold trim. */
const RED = COLA_RED;
const WHITE = 0xf2efe8;
/** The plates' seed (see armorSurface). */
const PLATES = 21101;

let materials: { paint: (color: number) => THREE.MeshPhysicalMaterial; gold: THREE.MeshPhysicalMaterial; sign: THREE.MeshBasicMaterial } | null = null;
/** The city's materials, made once: polished plates in a color, the gold, the brand's neon sign. */
function cityMaterials() {
  if (materials) return materials;
  const { paint, gold } = brandFinish(PLATES);
  const sign = new THREE.MeshBasicMaterial({ map: logoSign('cola'), color: new THREE.Color().setScalar(LOGO_LIGHT), toneMapped: false });
  return (materials = { paint, gold, sign });
}

/** A geometry's texture coordinates laid on at the plates' true size, from its box projection along y (top and bottom) and round it. */
function plated(geometry: THREE.BufferGeometry): THREE.BufferGeometry {
  const position = geometry.getAttribute('position');
  const uv = geometry.getAttribute('uv');
  for (let i = 0; i < position.count; i++) uv.setXY(i, (position.getX(i) + position.getZ(i)) / ARMOR_TILE, (position.getY(i) + position.getZ(i)) / ARMOR_TILE);
  return geometry;
}

/** The hull under the deck: how deep it reaches (units, 170 m), its widest a little inside the rim; its gold ribs. */
const HULL_DEEP = 3400;
const HULL_WIDE = DECK_RADIUS * 0.94;
const HULL_RIBS = 24;
/** The hull's outline, from its keel up to the deck's underside. */
const hullOutline = (under: number) => Array.from({ length: 25 }, (_, i) => {
  const t = (i / 24) * (Math.PI / 2);
  return new THREE.Vector2(Math.max(1, HULL_WIDE * pow(sin(t), 0.8)), under - HULL_DEEP * cos(t));
});

/**
 * The city's body in its deck's box's frame (`half` its half extents), looks for the whole round of
 * it: an airship as wide as a town. Its hull a shallow keel of red lacquer in gold ribs, full of the
 * air that carries it; round it a white collar with the brand's neon and gold rails, ducted
 * propellers on arms that hold it against the wind; on the collar the round deck, a promenade
 * inlaid with gold rings and rays, its glass balustrade, lamps, and landing rounds for the guests.
 */
export function platform(half: THREE.Vector3): THREE.Group {
  const { paint, gold, sign } = cityMaterials();
  const group = new THREE.Group();
  const [top, under] = [half.y, -half.y];
  const ring = (radius: number, thick: number, y: number) => tiledUv(rotateX(new THREE.TorusGeometry(radius, thick, 8, 144), Math.PI / 2), 2 * Math.PI * radius, 2 * Math.PI * thick, GOLD_TILE).translate(0, y, 0);
  const trim: THREE.BufferGeometry[] = [ring(DECK_RADIUS + 10, 55, top - 10), ring(DECK_RADIUS + 10, 45, under + 40), ring(HULL_WIDE * 0.66, 34, under - HULL_DEEP * 0.8)];
  // the hull and its ribs
  const outline = hullOutline(under);
  group.add(new THREE.Mesh(tiledUv(new THREE.LatheGeometry(outline, 96), 2 * Math.PI * HULL_WIDE, HULL_WIDE + HULL_DEEP, ARMOR_TILE), paint(RED)));
  const keel = new CentripetalCurve(outline.filter((_, i) => i % 3 === 0).map((p) => new THREE.Vector3(p.x + 8, p.y, 0)));
  for (let k = 0; k < HULL_RIBS; k++) trim.push(tiledUv(rotateY(new THREE.TubeGeometry(keel, 28, 26, 6), (k / HULL_RIBS) * Math.PI * 2), HULL_WIDE, 160, GOLD_TILE));
  // the collar, and the brand's neon bent round it
  group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(DECK_RADIUS, DECK_RADIUS * 0.975, PLATFORM_THICK, 144, 1, true), 2 * Math.PI * DECK_RADIUS, PLATFORM_THICK, ARMOR_TILE), paint(WHITE)));
  const boards = Array.from({ length: 8 }, (_, k) => wrappedSign(3400, 850, DECK_RADIUS + 14, k / 2));
  group.add(new THREE.Mesh(mergeGeometries(boards), sign));
  // the deck: white, its gold inlay lying on it
  const deck = rotateX(new THREE.CircleGeometry(DECK_RADIUS, 144), -Math.PI / 2).translate(0, top, 0);
  const uv = deck.getAttribute('uv');
  const at = deck.getAttribute('position');
  for (let i = 0; i < uv.count; i++) uv.setXY(i, at.getX(i) / ARMOR_TILE, at.getZ(i) / ARMOR_TILE);
  group.add(new THREE.Mesh(deck, paint(WHITE)));
  const inlay = (inner: number, outer: number, y = top + 5) => boxUv(rotateX(new THREE.RingGeometry(inner, outer, 144), -Math.PI / 2).translate(0, y, 0), GOLD_TILE);
  trim.push(inlay(2300, 2420), inlay(5600, 5660), inlay(9700, 9800));
  for (let k = 0; k < 12; k++) trim.push(boxUv(rotateY(rotateX(new THREE.PlaneGeometry(7300, k % 2 ? 26 : 60), -Math.PI / 2).translate(6050, top + 5, 0), (k / 12) * Math.PI * 2), GOLD_TILE));
  // a red carpet of lacquer round the tower's foot, steps up to it
  for (const [radius, high] of [[2300, 50], [2150, 100], [2000, 150]]) {
    group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(radius, radius, high, 96), 2 * Math.PI * radius, high, ARMOR_TILE).translate(0, top + high / 2, 0), paint(radius === 2150 ? WHITE : RED)));
    trim.push(ring(radius, 9, top + high));
  }
  // the guests' landing rounds, between the halls, near the rim
  const lit: THREE.BufferGeometry[] = [];
  for (let k = 0; k < HALLS; k++) {
    const bearing = (k / HALLS) * Math.PI * 2;
    const [x, z] = [cos(bearing) * 8300, sin(bearing) * 8300];
    group.add(new THREE.Mesh(tiledUv(new THREE.CylinderGeometry(780, 820, 60, 64), 5000, 60, ARMOR_TILE).translate(x, top + 30, z), paint(k % 2 ? RED : 0xd8d2c4)));
    for (const [inner, outer] of [[700, 740], [300, 330]]) trim.push(inlay(inner, outer, top + 63).translate(x, 0, z));
    for (let n = 0; n < 12; n++) lit.push(new THREE.SphereGeometry(16, 8, 6).translate(x + cos((n / 12) * Math.PI * 2) * 770, top + 72, z + sin((n / 12) * Math.PI * 2) * 770));
  }
  // the balustrade: glass between gold posts round the rim; lamps on the posts, and on the hull's ribs below
  const glass = new THREE.Mesh(new THREE.CylinderGeometry(DECK_RADIUS - 60, DECK_RADIUS - 60, 90, 144, 1, true).translate(0, top + 45, 0), hallGlass());
  group.add(glass);
  trim.push(ring(DECK_RADIUS - 60, 8, top + 92));
  for (let k = 0; k < 72; k++) {
    const angle = (k / 72) * Math.PI * 2;
    const [c, s] = [cos(angle), sin(angle)];
    trim.push(boxUv(new THREE.CylinderGeometry(9, 9, 150, 6).translate(c * (DECK_RADIUS - 60), top + 75, s * (DECK_RADIUS - 60)), GOLD_TILE));
    lit.push(new THREE.SphereGeometry(20, 8, 6).translate(c * (DECK_RADIUS - 60), top + 165, s * (DECK_RADIUS - 60)));
    if (k % 3 === 0) for (const p of [outline[8], outline[15]]) lit.push(new THREE.SphereGeometry(34, 8, 6).translate(cos(angle) * (p.x + 50), p.y, sin(angle) * (p.x + 50)));
  }
  // the propellers in their ducts, on arms under the collar, two facing each way
  const blades: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 8; k++) {
    const angle = ((k + 0.5) / 8) * Math.PI * 2;
    const place = (part: THREE.BufferGeometry) => rotateY(part.translate(DECK_RADIUS + 620, under - 260, 0), angle);
    group.add(new THREE.Mesh(place(tiledUv(rotateX(new THREE.LatheGeometry([[470, -230], [520, -160], [540, 0], [505, 190], [478, 230], [462, 160], [455, 0], [470, -230]].map(([x, y]) => new THREE.Vector2(x, y)), 48), Math.PI / 2), 3200, 1000, ARMOR_TILE)), paint(WHITE)));
    trim.push(place(tiledUv(new THREE.TorusGeometry(476, 14, 8, 48).translate(0, 0, 225), 3000, 90, GOLD_TILE)));
    trim.push(place(boxUv(rotateX(new THREE.CapsuleGeometry(70, 190, 8, 20), Math.PI / 2), GOLD_TILE)));
    trim.push(place(boxUv(new THREE.BoxGeometry(900, 90, 130).translate(-900, 130, 0), GOLD_TILE)), place(boxUv(new THREE.BoxGeometry(940, 26, 60), GOLD_TILE)));
    for (let b = 0; b < 5; b++) blades.push(place(rotateZ(rotateY(new THREE.BoxGeometry(80, 380, 10), 0.5).translate(0, 250, 90), (b / 5) * Math.PI * 2)));
  }
  group.add(new THREE.Mesh(mergeGeometries(blades), new THREE.MeshStandardMaterial({ color: 0x2a2c30, roughness: 0.4, metalness: 0.7 })));
  group.add(new THREE.Mesh(mergeGeometries(trim.map(unindexed)), gold));
  group.add(new THREE.Mesh(mergeGeometries(lit), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.85, 0.55).multiplyScalar(2.4), toneMapped: false })));
  return withCollider(group, half);
}

/** A piece of the city that only collides: the bottle's neck (see cityPlacements). */
export const colliderOnly = (half: THREE.Vector3): THREE.Group => withCollider(new THREE.Group(), half);

/** The gardens' beds seen through the glass: rows of crops in greens, paths between them, a few beds of red fruit. */
function gardenTexture(): THREE.CanvasTexture {
  const leaves = new Noise(21102);
  return pixelTexture(256, (x, y, rgb) => {
    const row = y % 16;
    if (row < 3) {
      rgb[0] = 0.45;
      rgb[1] = 0.4;
      rgb[2] = 0.33;
      return;
    }
    const green = 0.25 + 0.2 * leaves.fractal(x / 6, 0.2, y / 6, 3);
    const fruit = (Math.floor(y / 16) % 5 === 3 && leaves.fractal(x / 3, 0.9, y / 3, 2) > 0.25) ? 1 : 0;
    rgb[0] = fruit ? 0.75 : green * 0.45;
    rgb[1] = fruit ? 0.12 : green;
    rgb[2] = fruit ? 0.08 : green * 0.3;
  });
}

/** The white plinth a hall's gardens stand on (units, 3 m). */
const PLINTH = 60;
/** The trees of a hall: a row every TREE_ROW units across it, one some TREE_STEP along it (35 m and 14 m). */
const TREE_ROW = 700;
const TREE_STEP = 280;
/** A hall's trees between the beds, clipped into rounds as gardeners keep them, on `ground` in the hall's frame (two draw calls). */
function trees(half: THREE.Vector3, ground: number): THREE.Group {
  const r = new Randomizer(21103);
  const spots: THREE.Vector4[] = [];
  const rows = Math.max(2, Math.floor((half.z * 2 - 300) / TREE_ROW) + 1);
  for (let row = 0; row < rows; row++) {
    const z = (row / (rows - 1) - 0.5) * (half.z * 2 - 400);
    for (let x = -half.x + 200; x < half.x - 150; x += TREE_STEP) {
      const spot = new THREE.Vector4(x + r.range(-40, 40), 0, z + r.range(-40, 40), r.range(0.7, 1.25));
      // none whose crown would reach the glass
      if (r.nextFloat() < 0.85 && vaultAt(half, Math.abs(spot.x) + 100, Math.abs(spot.z) + 100) * half.y * 2 > PLINTH + 400 * spot.w) spots.push(spot);
    }
  }
  const crown = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(80, 2).scale(1, 1.15, 1), new THREE.MeshStandardMaterial({ roughness: 0.95, emissive: 0x16240c }), spots.length);
  const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(7, 10, 130, 6), new THREE.MeshStandardMaterial({ color: 0x4a3524, roughness: 1 }), spots.length);
  const place = new THREE.Matrix4();
  const green = new THREE.Color();
  for (const [k, { x, z, w }] of spots.entries()) {
    crown.setMatrixAt(k, place.makeScale(w, w, w).setPosition(x, ground + 180 * w, z));
    crown.setColorAt(k, green.setRGB(r.range(0.1, 0.2), r.range(0.24, 0.4), r.range(0.06, 0.12)));
    trunk.setMatrixAt(k, place.makeScale(w, w, w).setPosition(x, ground + 65 * w, z));
  }
  const group = new THREE.Group();
  group.add(crown, trunk);
  return group;
}

/** The warm glass of the city's halls and balustrades, made once. */
let glassKept: THREE.MeshPhysicalMaterial | null = null;
const hallGlass = () => (glassKept ??= new THREE.MeshPhysicalMaterial({ color: 0xfff2d8, emissive: 0x3a2a10, metalness: 0, roughness: 0.05, transparent: true, opacity: 0.24, envMap: shine(), envMapIntensity: 0.7, side: THREE.DoubleSide, depthWrite: false }));

/** How high a hall's glass stands over (x, z) of its floor, over its height: a vault with rounded ends, `half` its half extents. */
export function vaultAt(half: THREE.Vector3, x: number, z: number): number {
  const along = Math.max(0, Math.abs(x) - (half.x - half.z)) / half.z;
  return Math.sqrt(Math.max(0, 1 - along * along - (z / half.z) * (z / half.z)));
}

/** A hall in its box's frame (`half` its half extents): gardens under one long vault of warm glass with rounded ends, its panes in gold ribs and hoops, on a white plinth; a gold lantern along its crown, a glazed porch on each long side. */
export function hall(half: THREE.Vector3): THREE.Group {
  const { gold, paint } = cityMaterials();
  const group = new THREE.Group();
  const floor = -half.y;
  const high = half.y * 2 - PLINTH - 60;
  const straight = half.x - half.z;
  /** The vault's floor plan, and a point on its glass: `t` round it (0..1), `up` over the floor (0..1, the crown's line at 1). */
  const plan = new THREE.Shape();
  plan.absarc(straight, 0, half.z, -Math.PI / 2, Math.PI / 2, false);
  plan.absarc(-straight, 0, half.z, Math.PI / 2, (3 * Math.PI) / 2, false);
  plan.closePath();
  const beds = rotateX(new THREE.ShapeGeometry(plan, 24), -Math.PI / 2).translate(0, floor + PLINTH + 2, 0);
  const garden = gardenTexture();
  garden.wrapS = garden.wrapT = THREE.RepeatWrapping;
  // a shape's texture coordinates are its own units: a bed's texture every 40 m
  garden.repeat.set(1 / 800, 1 / 800);
  group.add(new THREE.Mesh(beds, new THREE.MeshStandardMaterial({ map: garden, emissiveMap: garden, emissive: 0xffffff, emissiveIntensity: 0.6, roughness: 0.9 })));
  group.add(new THREE.Mesh(plated(rotateX(new THREE.ExtrudeGeometry(plan, { depth: PLINTH, bevelEnabled: false, curveSegments: 24 }), -Math.PI / 2).translate(0, floor, 0)), paint(WHITE)));
  group.add(trees(half, floor + PLINTH));
  // the glass: a half capsule, as high as the box
  const vault = rotateZ(new THREE.CapsuleGeometry(half.z, straight * 2, 16, 48), Math.PI / 2);
  const kept = vault.toNonIndexed();
  const corner = kept.getAttribute('position');
  const over: number[] = [];
  for (let i = 0; i < corner.count; i += 3) if (corner.getY(i) + corner.getY(i + 1) + corner.getY(i + 2) > 1) for (let k = 0; k < 3; k++) over.push(corner.getX(i + k), Math.max(0, corner.getY(i + k)) * (high / half.z), corner.getZ(i + k));
  const glass = new THREE.BufferGeometry();
  glass.setAttribute('position', new THREE.Float32BufferAttribute(over, 3));
  glass.computeVertexNormals();
  group.add(new THREE.Mesh(glass.translate(0, floor + PLINTH, 0), hallGlass()));
  // the gold: hoops across the straight, meridians round both ends, three rails along the vault, the lantern
  const ribs: THREE.BufferGeometry[] = [];
  const rib = (points: THREE.Vector3[], thick: number, closed = false) => ribs.push(tiledUv(new THREE.TubeGeometry(new CentripetalCurve(points, closed), points.length * 2, thick, 6, closed), points.length * 100, thick * 6, GOLD_TILE));
  const on = (x: number, y: number, z: number) => new THREE.Vector3(x, floor + PLINTH + y * high, z);
  const HOOPS = 6;
  const arch = (way: (t: number) => THREE.Vector3) => Array.from({ length: 13 }, (_, i) => way(i / 12));
  for (let k = 0; k <= HOOPS; k++) rib(arch((t) => on((k / HOOPS - 0.5) * 2 * straight, sin(t * Math.PI), -cos(t * Math.PI) * half.z)), 15);
  for (const end of [-1, 1]) for (let k = 1; k < 6; k++) {
    const bearing = (k / 6 - 0.5) * Math.PI;
    rib(arch((t) => on(end * (straight + cos(bearing) * cos((t * Math.PI) / 2) * half.z), sin((t * Math.PI) / 2), sin(bearing) * cos((t * Math.PI) / 2) * half.z)), 12);
  }
  for (const [lift, thick] of [[0, 26], [0.36, 10], [0.7, 10]]) {
    const out = Math.sqrt(1 - lift * lift) * half.z;
    const round = [-1, 1].flatMap((side) => Array.from({ length: 13 }, (_, i) => on(side * (straight + sin((i / 12) * Math.PI) * out), lift, -side * cos((i / 12) * Math.PI) * out)));
    rib(round, thick, true);
  }
  ribs.push(boxUv(new THREE.BoxGeometry(straight * 2, 26, 90).translate(0, floor + PLINTH + high + 6, 0).toNonIndexed(), GOLD_TILE));
  for (const side of [-1, 1]) {
    ribs.push(boxUv(new THREE.BoxGeometry(240, 14, 170).translate(0, floor + PLINTH + 190, side * (half.z + 10)).toNonIndexed(), GOLD_TILE));
    for (const x of [-110, 110]) ribs.push(boxUv(new THREE.CylinderGeometry(10, 10, 190, 8).translate(x, floor + PLINTH + 95, side * (half.z + 80)).toNonIndexed(), GOLD_TILE));
  }
  group.add(new THREE.Mesh(mergeGeometries(ribs.map(unindexed)), gold));
  return withCollider(group, half);
}

/** The bottle's profile: its radius at height `h` over its foot (units): the body, its waist, the shoulders, the neck, the lip under the cap. */
function bottleRadius(h: number): number {
  if (h < BODY_HEIGHT) {
    // the body, a little waisted as the brand's bottle is
    const t = h / BODY_HEIGHT;
    return BOTTLE_RADIUS * (1 - 0.12 * sin(Math.PI * t) * sin(Math.PI * t));
  }
  const t = Math.min(1, (h - BODY_HEIGHT) / (BOTTLE_HEIGHT - BODY_HEIGHT));
  // the shoulders curve in to the neck over the first third, then the neck runs straight
  const shoulder = Math.min(1, t * 3);
  return NECK_RADIUS + (BOTTLE_RADIUS - NECK_RADIUS) * pow(1 - shoulder, 1.6);
}

/** The bottle in its body's box's frame (`half` its half extents): dark red glass lit from within, a white band of label with the brand's neon, a gold cap. */
export function bottle(half: THREE.Vector3): THREE.Group {
  const { gold, sign, paint } = cityMaterials();
  const group = new THREE.Group();
  const foot = -half.y;
  const points: THREE.Vector2[] = [new THREE.Vector2(1, 0)];
  const STEPS = 60;
  for (let i = 0; i <= STEPS; i++) {
    const h = (i / STEPS) * BOTTLE_HEIGHT;
    points.push(new THREE.Vector2(bottleRadius(h), h));
  }
  const glass = new THREE.LatheGeometry(points, 48).translate(0, foot, 0);
  group.add(new THREE.Mesh(glass, lacquer(new THREE.MeshPhysicalMaterial({ color: 0x5a0a10, emissive: 0x7a0c14, emissiveIntensity: 0.6, metalness: 0.1, roughness: 0.06, envMap: shine(), envMapIntensity: 1.8, clearcoat: 1, clearcoatRoughness: 0.03 }))));
  // the label: a white band round the body's waist, the neon on it front and back
  const middle = foot + BODY_HEIGHT * 0.5;
  const label = plated(new THREE.CylinderGeometry(bottleRadius(BODY_HEIGHT * 0.5) * 1.01, bottleRadius(BODY_HEIGHT * 0.5) * 1.01, 900, 48, 1, true).translate(0, middle, 0));
  group.add(new THREE.Mesh(label, paint(WHITE)));
  for (let k = 0; k < 4; k++) {
    // bent round the label, never a flat board before the round glass
    const board = wrappedSign(2000, 500, bottleRadius(BODY_HEIGHT * 0.5) * 1.02, [1, 0, 3, 2][k]).translate(0, middle, 0);
    group.add(new THREE.Mesh(board, sign));
  }
  // the cap, gold, fluted
  const cap = tiledUv(new THREE.CylinderGeometry(NECK_RADIUS * 1.1, NECK_RADIUS * 1.15, 300, 21), Math.PI * NECK_RADIUS * 2.25, 300, GOLD_TILE).translate(0, foot + BOTTLE_HEIGHT + 150, 0);
  group.add(new THREE.Mesh(cap, gold));
  return withCollider(group, half);
}

/** The acid clouds' tops: a pale yellow, their haze's light a dull yellow under the deck and a brown far down (see view/haze). */
const VENUS_DECK = new THREE.Color(0.8, 0.74, 0.5);
export const VENUS_DECK_LIGHT = new THREE.Color(0.7, 0.6, 0.3);
export const VENUS_DEEP_LIGHT = new THREE.Color(0.22, 0.15, 0.05);

/** Highball's sky: the top of the acid clouds as a sheet at the deck, and the haze all around the eye under it. */
export function highball(): THREE.Group {
  return new THREE.Group().add(hazeDeck(VENUS_AIR, VENUS_DECK), hazeBackdrop());
}
