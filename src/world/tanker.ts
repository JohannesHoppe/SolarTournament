import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { setFromAxisAngle, setFromEuler } from '../detthree';
import { Randomizer } from '../random';
import { t } from '../i18n/i18n';
import type { Surface } from '../view/contact';
import { cartonTexture } from '../view/paper';
import { canvas, toTexture } from '../view/textures';
import { surfaceHeight } from './europa';
import type { Paint } from './cladding';
import { box, casing, FURNITURE_TILE, joined, laid, paintedSteel, placed, roomSteel, tube } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { BRIDGE_ON_TUG, CONSOLE_GLOW, tugAt, tugBridge } from './tugbridge';

/**
 * The bridge of the ice tanker on Europa where chapter 6 begins (docs/campaign/STORY.md, "How a
 * chapter begins"): its pilot's dose badge turns from green to yellow to red; he takes it off,
 * drops it into a bucket full of red ones, takes the last green one out of its carton and puts it on.
 * That one turns yellow too.
 *
 * Built in the bridge's own frame (world/tugbridge: the floor's middle at the origin, the bow
 * towards +x), the whole tug turned so that Jupiter stands in its window; everything that moves is
 * a function of the film's time.
 */
const SEED = 6607;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const UP = v(0, 1, 0);

/** Where the tug lies on Europa's plain, and how high its spine over it, its load clear of the ice (units). */
const AT = { x: 24000, z: 10000 } as const;
const SPINE = 620;
/** Which way it lies (rad about y): its bow towards -x, Jupiter ahead a little to the pilot's right. */
export const TANKER_TURN = Math.PI;
const TURNED = setFromAxisAngle(new THREE.Quaternion(), UP, TANKER_TURN);
/** The bridge's floor in the world, and a point of its frame there. */
export const TANKER = v(AT.x, surfaceHeight(AT.x, AT.z) + SPINE, AT.z).add(BRIDGE_ON_TUG.clone().applyQuaternion(TURNED));
export const inTanker = (at: THREE.Vector3) => at.clone().applyQuaternion(TURNED).add(TANKER);

/** Where the pilot stands, his face to the window; the badge's place on his left breast; the table at his right with the bucket and the carton on it (units). */
export const TANKER_PILOT = v(2, 0, 4);
export const BADGE_ON = v(5, 27, 1.7);
const TABLE = { x: 8.5, z: 15.5, long: 16, deep: 11, top: 18 } as const;
const BUCKET = { x: 13.4, z: 14.6, radius: 3.4, high: 4.6 } as const;
const CARTON = { x: 5, z: 14.4, long: 6, deep: 6.4, high: 2.4 } as const;

/**
 * What happens when (s of the film): the badge turns yellow and red; he sees it, takes it off,
 * drops it; takes the last green one, puts it on; it turns yellow; he looks out and calls.
 */
export const YELLOW = 1.5;
export const RED = 3.2;
export const SEES = 3.9;
export const TAKEN = 5.6;
export const DROPPED = 7.4;
export const PICKED = 9.1;
export const PINNED = 11.2;
export const AGAIN_YELLOW = 12.7;
export const CALLS = 14.7;
export const TANKER_SECONDS = 19.5;

type Badge = 'old' | 'new';
type Shade = 'green' | 'yellow' | 'red';
/** What each badge shows at `t`. */
export function shadeOf(badge: Badge, t: number): Shade {
  if (badge === 'new') return t < AGAIN_YELLOW ? 'green' : 'yellow';
  return t < YELLOW ? 'green' : t < RED ? 'yellow' : 'red';
}
/** Where each badge is at `t`: on his chest, in his hand, in the bucket, or still in its carton. */
export function placeOf(badge: Badge, t: number): 'chest' | 'hand' | 'bucket' | 'carton' {
  if (badge === 'old') return t < TAKEN ? 'chest' : t < DROPPED ? 'hand' : 'bucket';
  return t < PICKED ? 'carton' : t < PINNED ? 'hand' : 'chest';
}

/** Where his right wrist is when (units, in the bridge's frame), and how much of the arm goes there. */
const AT_CHEST = v(6.6, 25.2, 5);
const OVER_BUCKET = v(10.6, 25.4, 12.2);
const AT_CARTON = v(3.9, 22, 11.6);
const HAND: readonly (readonly [number, THREE.Vector3, number])[] = [
  [TAKEN - 1.1, v(5, 18, 9), 0],
  [TAKEN - 0.15, AT_CHEST, 1],
  [TAKEN + 0.15, AT_CHEST, 1],
  [DROPPED - 0.35, OVER_BUCKET, 1],
  [DROPPED + 0.25, OVER_BUCKET, 1],
  [PICKED - 0.2, AT_CARTON, 1],
  [PICKED + 0.2, AT_CARTON, 1],
  [PINNED - 0.3, AT_CHEST, 1],
  [PINNED + 0.2, AT_CHEST, 1],
  [PINNED + 1.3, v(5, 18, 9), 0],
];
const soft = (x: number) => x * x * (3 - 2 * x);
export function wristAt(t: number): { at: THREE.Vector3; share: number } {
  let k = 0;
  while (k < HAND.length - 2 && t >= HAND[k + 1][0]) k++;
  const [[from, a, sa], [to, b, sb]] = [HAND[k], HAND[k + 1]];
  const share = soft(Math.min(1, Math.max(0, (t - from) / (to - from))));
  return { at: a.clone().lerp(b, share), share: sa + (sb - sa) * share };
}

/** The film's cameras, in the bridge's frame: his face and the badge; his hands' way over the table; his face again; and past him through the window at Jupiter. They stand still. */
export const TANKER_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: TAKEN + 0.5, from: v(15, 30, -1.2), at: v(3, 28.6, 3.1) },
  { seconds: PICKED + 0.6 - TAKEN - 0.5, from: v(24, 34, 7), at: v(7.6, 20.5, 12) },
  { seconds: CALLS - 0.5 - PICKED - 0.6, from: v(15, 30, -1.2), at: v(3, 28.6, 3.1) },
  { seconds: TANKER_SECONDS - CALLS + 0.5, from: v(-6, 23, -14), at: v(26, 35.5, 8) },
];

/** The bridge's paint: a pale blue over a darker one, worn along the hands' height. */
const WALLS: Paint = { seed: SEED + 1, upper: [126, 138, 140], lower: [62, 78, 86], under: [150, 138, 108], line: 0.36, smoke: 0.35, damp: 0.45 };
const LAMPS: readonly Lamp[] = [
  { at: [24, 49, -14], aim: [3, 26, 6], color: 0xffd9a6, level: 1.9, angle: 1.0, penumbra: 0.8, soft: 6, reach: 110, rank: 0 },
];

/** The dyes of the film: paper that has turned, lit by the bridge's lamp like anything else. */
const SHADES: Record<Shade, THREE.Color> = { green: new THREE.Color(0x4f8a58), yellow: new THREE.Color(0xb8923a), red: new THREE.Color(0xa03a2c) };
const dyed = (color = new THREE.Color()) => new THREE.MeshStandardMaterial({ color, map: filmTexture(), roughness: 0.6 });
/** A badge's flat holder and the film in it that shows the dose (units: 6.5 by 8.5 cm, as a pass on a coat), its face towards +z, the strap of its clip on top. */
const BADGE = { wide: 1.3, high: 1.7 } as const;
const body = () => [casing(BADGE.wide, BADGE.high, 0.12, 0.05), box(0.34, 0.5, 0.05, 0, BADGE.high / 2 + 0.2, -0.02), casing(0.52, 0.26, 0.16, 0.04).translate(0, BADGE.high / 2 + 0.42, 0)];
const film = () => new THREE.PlaneGeometry(1.08, 1.12).translate(0, 0.08, 0.066);

/** The film's own picture, which its dye colors: blotched where it took the dose unevenly, thumbed at its edges, a scale printed along its foot. */
let filmPicture: THREE.Texture | null = null;
function filmTexture(): THREE.Texture {
  if (filmPicture) return filmPicture;
  const [element, g] = canvas(144, 150);
  g.fillStyle = '#e4e0d4';
  g.fillRect(0, 0, 144, 150);
  const r = new Randomizer(SEED + 21);
  for (let k = 0; k < 60; k++) {
    const [x, y, size] = [r.range(0, 144), r.range(0, 150), r.range(8, 34)];
    const blot = g.createRadialGradient(x, y, 0, x, y, size);
    blot.addColorStop(0, `rgba(40, 34, 24, ${r.range(0.03, 0.13).toFixed(3)})`);
    blot.addColorStop(1, 'rgba(40, 34, 24, 0)');
    g.fillStyle = blot;
    g.fillRect(0, 0, 144, 150);
  }
  g.fillStyle = 'rgba(20, 18, 14, 0.75)';
  for (let k = 0; k < 9; k++) g.fillRect(16 + k * 14, 130, 2, k % 4 ? 8 : 14);
  return (filmPicture = toTexture(element));
}

function badge(plastic: THREE.Material) {
  const root = new THREE.Group();
  const shows = dyed();
  root.add(new THREE.Mesh(joined(body()), plastic), new THREE.Mesh(film(), shows));
  return { root, shows };
}

/** The red ones in the bucket, thrown in as they came. */
function spent(plastic: THREE.Material): THREE.Group {
  const r = new Randomizer(SEED + 9);
  const [shells, films]: THREE.BufferGeometry[][] = [[], []];
  const [turn, at] = [new THREE.Quaternion(), new THREE.Matrix4()];
  for (let k = 0; k < 120; k++) {
    const layer = Math.floor(k / 22);
    setFromEuler(turn, -Math.PI / 2 + r.range(-0.7, 0.7), r.range(-0.6, 0.6), r.range(0, Math.PI * 2));
    const [out, a] = [Math.sqrt(r.nextFloat()) * (BUCKET.radius - 1.1), r.range(0, Math.PI * 2)];
    at.compose(v(BUCKET.x, TABLE.top, BUCKET.z).add(v(1, 0, 0).applyQuaternion(setFromAxisAngle(new THREE.Quaternion(), UP, a)).multiplyScalar(out)).setY(TABLE.top + 0.8 + layer * 0.85 + r.range(0, 0.4)), turn, v(1, 1, 1));
    // whatever of it would poke out through the pail's wall is pushed back inside
    const over = v(0, 0, 0);
    for (const [cx, cy] of [[-0.65, -0.85], [0.65, -0.85], [-0.65, 0.85], [0.65, 0.85], [-0.26, 1.4], [0.26, 1.4]]) for (const cz of [-0.08, 0.08]) {
      const corner = v(cx, cy, cz).applyMatrix4(at);
      const up = (corner.y - TABLE.top) / BUCKET.high;
      if (up > 1.05) continue;
      corner.set(corner.x - BUCKET.x, 0, corner.z - BUCKET.z);
      const past = corner.length() - (BUCKET.radius * (0.84 + 0.16 * Math.max(0, up)) - 0.12);
      if (past > over.length()) over.copy(corner).setLength(past);
    }
    at.premultiply(new THREE.Matrix4().makeTranslation(-over.x, 0, -over.z));
    shells.push(...body().map((part) => part.applyMatrix4(at)));
    films.push(film().applyMatrix4(at));
  }
  const root = new THREE.Group();
  root.add(new THREE.Mesh(joined(shells), plastic), new THREE.Mesh(joined(films), dyed(SHADES.red)));
  return root;
}

let built: THREE.Group | null = null;

/** The bridge, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the badges into the pilot's hand and onto his chest. */
export function tanker(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const steel = roomSteel(SEED, 0x7d7f80);
  root.add(tugAt(BRIDGE_ON_TUG.clone().negate()), tugBridge(steel, { name: 'tanker-bridge', seed: SEED + 1, tint: 0x9a8f78, wall: WALLS, tug: 'TANKER 3' }));

  // the table, screwed to the deck, with an edge round its top
  const { x, z, long, deep, top } = TABLE;
  const edge = [-1, 1].flatMap((side) => [box(long, 0.7, 0.4, x, top + 0.1, z + (side * deep) / 2), box(0.4, 0.7, deep, x + (side * long) / 2, top + 0.1, z)]);
  root.add(laid([box(long, 0.8, deep, x, top - 0.4, z), ...edge], paintedSteel(SEED + 5, 0x54595a), FURNITURE_TILE));
  const legs = [-1, 1].flatMap((a) => [-1, 1].map((b) => tube(v(x + a * (long / 2 - 1), 0, z + b * (deep / 2 - 1)), v(x + a * (long / 2 - 1), top - 0.8, z + b * (deep / 2 - 1)), 0.45)));
  const pail = new THREE.CylinderGeometry(BUCKET.radius, BUCKET.radius * 0.84, BUCKET.high, 40, 1, true).translate(BUCKET.x, top + BUCKET.high / 2, BUCKET.z).toNonIndexed();
  const rim = new THREE.TorusGeometry(BUCKET.radius, 0.16, 8, 48).applyQuaternion(setFromAxisAngle(new THREE.Quaternion(), v(1, 0, 0), Math.PI / 2)).translate(BUCKET.x, top + BUCKET.high, BUCKET.z).toNonIndexed();
  const bare = roomSteel(SEED + 6, 0x8d8f8e);
  bare.side = THREE.DoubleSide;
  root.add(laid([...legs, pail, rim], bare, 30));

  // the carton they came in, open, its print on the side towards the room
  const card = new THREE.MeshStandardMaterial({ color: 0x8a6d4a, roughness: 0.95 });
  const walls = [-1, 1].flatMap((side) => [box(CARTON.long, CARTON.high, 0.18, CARTON.x, top + CARTON.high / 2, CARTON.z + (side * CARTON.deep) / 2), box(0.18, CARTON.high, CARTON.deep, CARTON.x + (side * CARTON.long) / 2, top + CARTON.high / 2, CARTON.z)]);
  root.add(new THREE.Mesh(joined([...walls, box(CARTON.long, 0.12, CARTON.deep, CARTON.x, top + 0.08, CARTON.z)]), card));
  const print = new THREE.Mesh(new THREE.PlaneGeometry(CARTON.deep - 0.4, CARTON.high - 0.4), new THREE.MeshStandardMaterial({ map: cartonTexture([t('DOSE BADGES'), t('100 PIECES'), t('1 BADGE = 1 YEAR')]), roughness: 0.9 }));
  setFromAxisAngle(print.quaternion, UP, Math.PI / 2);
  print.position.set(CARTON.x + CARTON.long / 2 + 0.11, top + CARTON.high / 2, CARTON.z);
  root.add(print);

  const plastic = new THREE.MeshStandardMaterial({ color: 0x2e3032, roughness: 0.6 });
  root.add(spent(plastic));
  const badges = { old: badge(plastic), new: badge(plastic) } as const;
  root.add(badges.old.root, badges.new.root);
  hangLamps(root, LAMPS, [CONSOLE_GLOW]);

  /** A badge lying in the bucket or in the carton, or where the chest would be: in the bridge's frame. */
  const byEdge = new THREE.Vector3();
  const facingBow = setFromAxisAngle(new THREE.Quaternion(), UP, Math.PI / 2);
  const flat = setFromEuler(new THREE.Quaternion(), -Math.PI / 2, 0, 0.3);
  const lies = { chest: BADGE_ON, hand: BADGE_ON, bucket: v(BUCKET.x - 0.4, top + 5.7, BUCKET.z + 0.2), carton: v(CARTON.x, top + 0.4, CARTON.z) } as const;
  root.userData.play = (t: number) => {
    for (const which of ['old', 'new'] as const) {
      const { root: thing, shows } = badges[which];
      const where = placeOf(which, t);
      shows.color.copy(SHADES[shadeOf(which, t)]);
      // what is in the hand or on the chest is laid there by `hold`, once somebody stands here
      thing.position.copy(lies[where]);
      thing.quaternion.copy(where === 'chest' || where === 'hand' ? facingBow : flat);
      // let go, it drops into the bucket
      if (where === 'bucket') thing.position.y += Math.max(0, 1 - (t - DROPPED) / 0.22) * 2.6;
    }
  };

  /** The badge's place on his chest in the frame of the bone it hangs on, found once on the figure itself. */
  let pinned: { spine: THREE.Object3D; at: THREE.Vector3; turn: THREE.Quaternion } | null = null;
  const [world, turn, inverse] = [new THREE.Vector3(), new THREE.Quaternion(), new THREE.Quaternion()];
  root.userData.hold = (t: number, grip: THREE.Object3D) => {
    inverse.copy(root.getWorldQuaternion(turn)).invert();
    if (pinned?.spine !== spineOf(grip)) pinned = pin(root, grip);
    for (const which of ['old', 'new'] as const) {
      const thing = badges[which].root;
      const where = placeOf(which, t);
      if (where === 'chest' && pinned) {
        thing.position.copy(root.worldToLocal(pinned.spine.localToWorld(world.copy(pinned.at))));
        thing.quaternion.copy(pinned.spine.getWorldQuaternion(turn)).multiply(pinned.turn).premultiply(inverse);
      } else if (where === 'hand') {
        thing.quaternion.copy(facingBow);
        // by its edge, so what it shows is seen
        thing.position.copy(root.worldToLocal(gripOf(grip, world))).sub(byEdge.set(0.5, -0.72, 0).applyQuaternion(facingBow));
      }
    }
  };
  const surfaces: Surface[] = [{ y: top, rect: [x - long / 2, z - deep / 2, x + long / 2, z + deep / 2] }];
  built = placed(root, TANKER, surfaces);
  root.quaternion.copy(TURNED);
  root.updateMatrixWorld(true);
  return built;
}

/** The chest's bone over a hand, or null where the figure has none. */
function spineOf(grip: THREE.Object3D): THREE.Object3D | null {
  let bone: THREE.Object3D | null = grip;
  while (bone && bone.name !== 'Bip01_Spine2') bone = bone.parent;
  return bone;
}

/** Pins a badge to the figure `grip` belongs to: the first of its clothes met from before its chest, a little off it, upright, leaning back as far as the chest does there. */
function pin(root: THREE.Object3D, grip: THREE.Object3D): { spine: THREE.Object3D; at: THREE.Vector3; turn: THREE.Quaternion } | null {
  const spine = spineOf(grip);
  if (!spine) return null;
  let person: THREE.Object3D = spine;
  const dressed = (thing: THREE.Object3D) => {
    let found = false;
    thing.traverse((part) => (found ||= part instanceof THREE.SkinnedMesh));
    return found;
  };
  while (person.parent && !dressed(person)) person = person.parent;
  person.updateWorldMatrix(true, true);
  const ahead = v(1, 0, 0).transformDirection(root.matrixWorld);
  const from = root.localToWorld(BADGE_ON.clone().setX(BADGE_ON.x + 12));
  const [hit] = new THREE.Raycaster(from, ahead.clone().negate(), 0, 24).intersectObject(person, true);
  const at = hit ? hit.point.clone().addScaledVector(ahead, 0.14) : root.localToWorld(BADGE_ON.clone());
  const facing = setFromAxisAngle(new THREE.Quaternion(), UP, Math.PI / 2).premultiply(root.getWorldQuaternion(new THREE.Quaternion()));
  // the chest leans back towards the neck
  facing.multiply(setFromAxisAngle(new THREE.Quaternion(), v(1, 0, 0), -0.16));
  return { spine, at: spine.worldToLocal(at), turn: spine.getWorldQuaternion(new THREE.Quaternion()).invert().multiply(facing) };
}
