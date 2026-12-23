import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { Randomizer } from '../random';
import { block, groundUv, macroUv, noUv, patchedPlating, PLATING_TILE, reliefGround, withCollider } from './boneyard';
import { boxUv, hazardSurface, industrialSurface, signTexture, surfaced, wreckInnards } from '../view/surfaces';
import { paint } from './worldship';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Noise } from './noise';
import { CALLISTO_TINT } from './valhalla';
import { BATTLE_GROUND_CELL, battleHeight, battleRelief, CROSS, freshIce, HALL, HALVES, HULL_HALF, PAD_AT, PAD_HALF } from './battlefield';
import type { TracePlan } from './traces';
import type { Stand } from './footing';

/**
 * How Valhalla looks as a world fought over (where things are in world/battlefield): its ground,
 * the dark dust of Callisto with bright ice where the scarps' cliffs and the cruiser's furrow
 * laid it bare; the cruiser Steadfast's two halves in the Navy's old grey-olive, sooted at their
 * torn ends, frost on their backs, the frames and cable runs of their halls lit by the last
 * emergency lamps, her name still on her flanks and in neon on the bridge tower, a tube or two
 * dead; the ice bridges over the gorges; the clones' pads round the edge.
 */

/** The Navy's plating as the cruiser wears it: grey-olive, stencilled, patched; and sooted where she broke. */
const NAVY = { seed: 5180, tint: 0x7f877a, texts: ['UEN', 'STEADFAST', 'BC-07', 'DECK 4', 'DAMAGE CONTROL', 'NO ENTRY', 'FRAME 212'] };
const SOOT = { seed: 5181, tint: 0x3b3936, texts: ['UEN', 'BC-07', 'HULL BREACH'] };
/** Ice: frost on the cruiser's back, the bridges over the gorges; bright, cold, a little blue. */
const ICE_GLOW = 0x34373a;
/** Dust and laid-bare ice on the ground, multiplied over Callisto's tint. */
const DUST = new THREE.Color(1, 1, 1);
/** Jupiter's cream glow on the ground, stronger than on the campaign's place: the fights are low over it, often in the scarps' shade. */
const BATTLE_GLOW = 0x2e2a22;
const BARE = new THREE.Color(1.45, 1.5, 1.62);

/** The ground of the arena in its box's frame (`half` its half extents): Callisto's dust, bright where the ice lies bare (see freshIce). */
export function battleGround(half: THREE.Vector3): THREE.Group {
  return reliefGround(half, battleRelief, CALLISTO_TINT, BATTLE_GLOW, { cell: BATTLE_GROUND_CELL, shade: (x, z, color) => color.copy(DUST).lerp(BARE, freshIce(x, z)), traces: BATTLE_TRACES, stands: battleStands() });
}

/** What stands on the ground (see world/footing): the Steadfast's halves in the dust and ice they threw up as they ploughed in (8 m), and the clones' pads, their foot packed in (1.5 m, under the deck). */
function battleStands(): Stand[] {
  const over = ({ x, y, z }: THREE.Vector3) => ({ x, z, rise: y - battleHeight(x, z), lamps: [] });
  const foot = PAD_HALF.x * 0.95;
  return [
    ...HALVES.map(({ position, orientation }): Stand => ({ ...over(position), turn: orientation, prints: [[-HULL_HALF.x, -HULL_HALF.z, HULL_HALF.x, HULL_HALF.z]], bank: { high: 160 } })),
    ...PAD_AT.map((top): Stand => ({ ...over(top), turn: new THREE.Quaternion(), prints: [[-foot, -foot, foot, foot]], bank: { high: 30 } })),
  ];
}

/** The Steadfast's halves the busiest sites, picked over by salvagers ever since she came down; the clones' pads lone sites of their own, their crews' prints round them (see world/traces). */
const BATTLE_TRACES: TracePlan = {
  seed: 4299,
  sites: [...HALVES.map(({ position }) => ({ x: position.x, z: position.z, size: HULL_HALF.x, busy: 0.7, pads: 1 })), ...PAD_AT.map(({ x, z }) => ({ x, z, size: PAD_HALF.x * 1.4, busy: 0.1 }))],
  wilds: 1,
  landings: 0,
};

/** Old neon: dark for a moment now and then, lit for good where motion is to be reduced. */
const reducedMotion = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
function failing(material: THREE.MeshBasicMaterial, mesh: THREE.Mesh) {
  if (reducedMotion) return;
  let darkUntil = 0;
  mesh.onBeforeRender = () => {
    const now = performance.now();
    if (now > darkUntil + 400 && Math.random() < 0.01) darkUntil = now + 40 + Math.random() * 260;
    material.opacity = now < darkUntil ? 0.2 : 1;
  };
}

/** Frosted ice on a tile (20 m): white, a little grey and blue in the hollows between its grains; drawn once. */
let frosted: THREE.Texture | null = null;
function frostTexture(): THREE.Texture {
  if (frosted) return frosted;
  const size = 256;
  const noise = new Noise(5189);
  const data = new Uint8Array(size * size * 4);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      // round two circles, so the tile meets itself without a seam
      const [u, v] = [(x / size) * Math.PI * 2, (y / size) * Math.PI * 2];
      const wide = noise.fractal(cos(u) * 1.5 + 7, sin(u) * 1.5 + cos(v) * 1.5, sin(v) * 1.5, 3);
      const fine = noise.fractal(cos(u) * 14 + 7, sin(u) * 14 + cos(v) * 14, sin(v) * 14, 2);
      const tone = THREE.MathUtils.clamp(205 + 45 * wide + 40 * fine, 120, 255);
      data.set([tone * 0.96, tone * 0.985, tone, 255], (y * size + x) * 4);
    }
  }
  frosted = new THREE.DataTexture(data, size, size);
  frosted.colorSpace = THREE.SRGBColorSpace;
  frosted.wrapS = frosted.wrapT = THREE.RepeatWrapping;
  frosted.generateMipmaps = true;
  frosted.minFilter = THREE.LinearMipmapLinearFilter;
  frosted.magFilter = THREE.LinearFilter;
  frosted.anisotropy = 4;
  frosted.needsUpdate = true;
  return frosted;
}

/** The ice's material; `laid`: frost lying on a deck, thinning out into it by its geometry's alpha (see drift). */
const iceMaterial = (laid = false) =>
  new THREE.MeshStandardMaterial({ map: frostTexture(), roughness: 0.75, metalness: 0, emissive: ICE_GLOW, ...(laid && { vertexColors: true, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -4 }) });

/**
 * A drift of frost lying flat on a deck at height `y`, middle (x, z), `long` and `wide` half
 * across, its rim uneven and thinning out into the plating, kept within ±`edge` across the hull.
 */
function drift(r: Randomizer, x: number, y: number, z: number, long: number, wide: number, edge: number): THREE.BufferGeometry {
  const around = 48;
  const waves = [2, 3, 5, 9].map((times) => ({ times, high: r.range(0.2, 0.45) / times, from: r.range(0, Math.PI * 2) }));
  const at = (ring: number, k: number) => {
    const turn = ((k % around) / around) * Math.PI * 2;
    const out = ring * waves.reduce((sum, wave) => sum + wave.high * sin(turn * wave.times + wave.from), 0.8);
    return [x + cos(turn) * out * long, y + 3, THREE.MathUtils.clamp(z + sin(turn) * out * wide, -edge, edge)];
  };
  const points: number[] = [];
  const cover: number[] = [];
  const rings = [[0, 0.95], [0.45, 0.85], [0.75, 0.45], [1, 0]];
  for (let ring = 1; ring < rings.length; ring++) {
    const [[near, thick], [far, thin]] = [rings[ring - 1], rings[ring]];
    for (let k = 0; k < around; k++) {
      const [a, b, c, d] = [at(near, k), at(near, k + 1), at(far, k + 1), at(far, k)];
      points.push(...a, ...b, ...c, ...a, ...c, ...d);
      for (const alpha of [thick, thick, thin, thick, thin, thin]) cover.push(1, 1, 1, alpha);
    }
  }
  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute('position', new THREE.Float32BufferAttribute(points, 3));
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(cover, 4));
  geometry.computeVertexNormals();
  return geometry;
}

/** Light that shines on its own: the emergency lamps, beacons. */
const glowing = (r: number, g: number, b: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(r, g, b), toneMapped: false });

/** Plated geometry: the plating's texture coordinates on the parts, one mesh. */
function plated(parts: THREE.BufferGeometry[], material: THREE.Material, shift: number): THREE.Mesh {
  return new THREE.Mesh(macroUv(boxUv(mergeGeometries(parts.map(noUv)), PLATING_TILE), shift), material);
}

/**
 * A half of the cruiser Steadfast in its floor's frame (`half` the floor's half extents; the
 * floor lies at the bottom of the hull, see world/battlefield): the hull's plating as its pieces
 * collide, the hall's frames, cable runs and emergency lamps, torn plates bent out at both its
 * ends, frost on its back, her name on both flanks; `bow` the bow half, else the stern.
 */
export function cruiserHalf(half: THREE.Vector3, bow: boolean): THREE.Group {
  const r = new Randomizer(bow ? 5182 : 5183);
  const group = new THREE.Group();
  const [L, H, W] = [HULL_HALF.x, HULL_HALF.y, HULL_HALF.z];
  // the hull's middle in the floor's frame
  const lift = H - half.y;
  const hallBottom = -H + half.y * 2;
  const hallTop = hallBottom + HALL.height;
  const wallX = CROSS / 2 + (L - CROSS / 2) / 2;
  const wallLength = L - CROSS / 2;
  const wallThick = W - HALL.width / 2;
  const hull = [block(L * 2, half.y * 2, W * 2, 0, -H + half.y, 0), block(L * 2, H - hallTop, W * 2, 0, (H + hallTop) / 2, 0)];
  for (const x of [-wallX, wallX]) for (const z of [-1, 1]) hull.push(block(wallLength, HALL.height, wallThick, x, (hallBottom + hallTop) / 2, z * (W - wallThick / 2)));
  // armor belts along the flanks, a meter proud of the plating, broken where the tunnel runs
  for (const x of [-wallX, wallX]) for (const z of [-1, 1]) hull.push(block(wallLength * 0.96, 120, 20, x, hallBottom - 60, z * (W + 10)));
  const sooted: THREE.BufferGeometry[] = [];
  const innards: THREE.BufferGeometry[] = [];
  // the hall's frames every 25 m: posts on its walls and a beam under its roof; the deck plates
  // of its floor; cable runs along both walls
  for (let x = -L + 250; x < L - 100; x += 500) {
    if (Math.abs(x) < CROSS / 2 + 40) continue;
    for (const z of [-1, 1]) innards.push(block(40, HALL.height, 40, x, (hallBottom + hallTop) / 2, z * (HALL.width / 2 - 20)));
    innards.push(block(40, 40, HALL.width, x, hallTop - 20, 0));
  }
  for (const z of [-1, 1]) for (const y of [hallBottom + 140, hallTop - 120]) innards.push(block(L * 2 - 200, 24, 24, 0, y, z * (HALL.width / 2 - 12)));
  // torn plates bent out at both ends: the bow's crumpled where it struck, the other end where
  // she broke apart; soot over the last stretch before each
  for (const end of [-1, 1]) {
    for (let k = 0; k < 26; k++) {
      const around = r.nextFloat();
      const onFlank = around < 0.5;
      const y = onFlank ? r.range(-H + 40, H - 40) : r.nextFloat() < 0.5 ? H - 40 : -H + 40;
      const z = onFlank ? (r.nextFloat() < 0.5 ? -1 : 1) * (W - 20) : r.range(-W + 40, W - 40);
      // never across the hall's mouth
      if (Math.abs(z) < HALL.width / 2 + 40 && y > hallBottom - 40 && y < hallTop + 40) continue;
      const plate = new THREE.BoxGeometry(r.range(140, 360), 24, r.range(160, 420)).toNonIndexed();
      const turn = new THREE.Matrix4().makeRotationFromQuaternion(new THREE.Quaternion(r.range(-0.4, 0.4), r.range(-0.4, 0.4), r.range(-0.4, 0.4), 1).normalize());
      sooted.push(plate.applyMatrix4(turn).translate(end * (L + r.range(0, 120)), y, z));
    }
    sooted.push(block(30, H * 2 - 40, W * 2 + 40, end * (L - 600), 0, 0));
  }
  const navy = patchedPlating('steadfast', NAVY);
  const soot = patchedPlating('steadfast-soot', SOOT);
  group.add(plated(hull, navy, bow ? 0.1 : 0.6), plated(sooted, soot, bow ? 0.3 : 0.8));
  const inside = new THREE.MeshStandardMaterial({ ...surfaced(wreckInnards(), 1.5), color: 0x9a9a88 });
  group.add(new THREE.Mesh(boxUv(mergeGeometries(innards.map(noUv)), 400), inside));
  // frost drifted on her back and in the lee of the turrets
  const frost: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 14; k++) frost.push(drift(r, r.range(-L + 1000, L - 1000), H, r.range(-W * 0.6, W * 0.6), r.range(300, 1000), r.range(200, W * 0.7), W - 20));
  const laid = new THREE.Mesh(groundUv(mergeGeometries(frost)), iceMaterial(true));
  laid.userData.shadowless = true;
  group.add(laid);
  // the emergency lamps along the hall, amber, every 40 m on both walls, and red beacons on her back
  const lamps: THREE.BufferGeometry[] = [];
  for (let x = -L + 400; x < L - 300; x += 800) for (const z of [-1, 1]) lamps.push(block(60, 30, 10, x + (z > 0 ? 400 : 0), hallBottom + 200, z * (HALL.width / 2 - 5)));
  group.add(new THREE.Mesh(mergeGeometries(lamps), glowing(2.6, 1.3, 0.35)));
  const beacons = [-L + 600, 0, L - 600].map((x) => block(40, 40, 40, x, H + 20, W - 100));
  group.add(new THREE.Mesh(mergeGeometries(beacons), glowing(3, 0.3, 0.2)));
  // her name on both flanks, as the Navy painted it, on the plating over the hall beside the tunnel's mouth, never across it
  group.add(paint({ emblem: true, name: 'STEADFAST', registry: 'BC-07' }, bow ? 5184 : 5185, bow ? -wallX : wallX, (H + hallTop) / 2, W + 22, wallLength * 0.92));
  for (const child of group.children) child.position.y += lift;
  return withCollider(group, half);
}

/** The bridge tower on the stern half's back (`half` its half extents): plated, its windows dark but for two lit by emergency power, her name over them in neon gone half dead, a mast with a beacon. */
export function cruiserTower(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.add(plated([block(half.x * 2, half.y * 2, half.z * 2), block(half.x * 2.3, 40, half.z * 2.2, 0, half.y * 0.4, 0)], patchedPlating('steadfast', NAVY), 0.4));
  const glass = new THREE.MeshStandardMaterial({ color: 0x0b0d10, roughness: 0.15, metalness: 0.6 });
  group.add(new THREE.Mesh(block(10, 120, half.z * 1.7, -half.x - 5, half.y * 0.55, 0), glass));
  group.add(new THREE.Mesh(mergeGeometries([block(12, 100, 160, -half.x - 6, half.y * 0.55, -200), block(12, 100, 160, -half.x - 6, half.y * 0.55, 260)]), glowing(1.6, 1.1, 0.55)));
  // flat: either face, never both, so one pass
  const neon = new THREE.MeshBasicMaterial({ map: signTexture('STEADFAST', '#4d91ff', [2, 6]), transparent: true, toneMapped: false, side: THREE.DoubleSide, forceSinglePass: true });
  // on the tower's plating, a hair off it, never a board standing off its face
  const sign = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(half.z * 1.8, half.z * 0.45), -Math.PI / 2).translate(-half.x - 1.5, half.y * 0.05, 0), neon);
  failing(neon, sign);
  group.add(sign);
  const steel = new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(5186), 2), color: 0x6f736f });
  group.add(new THREE.Mesh(boxUv(block(16, 500, 16, half.x * 0.4, half.y + 250, 0), 400), steel));
  group.add(new THREE.Mesh(block(30, 30, 30, half.x * 0.4, half.y + 510, 0), glowing(3, 0.3, 0.2)));
  return withCollider(group, half);
}

/** A turret on the bow half's back (`half` its half extents): a plated drum with two barrels, one snapped short. */
export function cruiserTurret(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  const drum = new THREE.CylinderGeometry(half.x, half.x * 1.05, half.y * 2, 18).toNonIndexed();
  group.add(plated([drum, block(half.x * 1.4, half.y, half.z * 1.2, -half.x * 0.3, half.y * 0.5, 0)], patchedPlating('steadfast', NAVY), 0.7));
  const barrels = [-1, 1].map((side) => rotateZ(new THREE.CylinderGeometry(14, 18, side < 0 ? 700 : 320, 10), Math.PI / 2).translate(-half.x - (side < 0 ? 350 : 160), half.y * 0.3, side * 80).toNonIndexed());
  group.add(plated(barrels, patchedPlating('steadfast-soot', SOOT), 0.2));
  return withCollider(group, half);
}

/** An ice bridge over a gorge (`half` its half extents): a slab of old ice, its underside hung with a few icicles. */
export function iceBridge(half: THREE.Vector3): THREE.Group {
  const r = new Randomizer(5187);
  const parts = [block(half.x * 2, half.y * 2, half.z * 2)];
  for (let k = 0; k < 12; k++) parts.push(rotateX(new THREE.ConeGeometry(r.range(20, 50), r.range(60, 140), 6), Math.PI).translate(r.range(-half.x * 0.6, half.x * 0.6), -half.y - 40, r.range(-half.z * 0.8, half.z * 0.8)).toNonIndexed());
  const mesh = new THREE.Mesh(groundUv(mergeGeometries(parts.map(noUv))), iceMaterial());
  mesh.castShadow = mesh.receiveShadow = true;
  return withCollider(new THREE.Group().add(mesh), half);
}

/** A clone's pad (`half` its half extents, its top the deck): a deck of steel on a plated pedestal sunk into the ice, a hazard ring, lamps round its edge. */
export function clonePad(half: THREE.Vector3): THREE.Group {
  const group = new THREE.Group();
  group.add(plated([block(half.x * 1.9, half.y * 2 - 40, half.z * 1.9, 0, -20, 0)], patchedPlating('navy-post', { seed: 5101, tint: 0x8c9480, texts: ['UEN', 'PRINT BAY', 'KEEP CLEAR'] }), 0.5));
  const steel = industrialSurface(5188);
  const deck = new THREE.MeshStandardMaterial({ ...surfaced(steel, 1), color: 0x5d6068, emissive: 0x6a7080, emissiveMap: steel.map, emissiveIntensity: 0.35 });
  group.add(new THREE.Mesh(boxUv(block(half.x * 2, 40, half.z * 2, 0, half.y - 20, 0), 400), deck));
  const hazard = new THREE.MeshStandardMaterial({ ...surfaced(hazardSurface(), 1), emissive: 0x3a3000, emissiveIntensity: 0.6 });
  const stripes = [-1, 1].flatMap((side) => [block(half.x * 2, 4, 60, 0, half.y + 2, side * (half.z - 30)), block(60, 4, half.z * 2 - 120, side * (half.x - 30), half.y + 2, 0)]);
  group.add(new THREE.Mesh(boxUv(mergeGeometries(stripes), 120), hazard));
  const lamps = [-1, 1].flatMap((sx) => [-1, 1].map((sz) => block(30, 20, 30, sx * (half.x - 15), half.y + 10, sz * (half.z - 15))));
  group.add(new THREE.Mesh(mergeGeometries(lamps), glowing(3, 1.86, 0.45)));
  return withCollider(group, half);
}
