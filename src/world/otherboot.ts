import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { atan2 } from '../detmath';
import { rotateX, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { between } from '../view/film';
import { printedLine } from '../view/paper';
import { bootInto } from './boots';
import { coat } from './clinic';
import { Clutter, crate } from './clutter';
import { box, laid, placed, tube } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { MIRANDA_FALL, MOUTH, TOP } from './miranda';
import { SILL_HIGH, SILL_OUT } from './verona';

/**
 * The sill of the Loose's door in Verona Rupes, where chapter 13 begins (docs/campaign/STORY.md,
 * "How a chapter begins"): the one on watch, and a newcomer on a crate, a boot on one foot only.
 * Both look up. The other boot comes down from the cliff's edge, 1.8 km up, and is past them in a
 * blink, and on down. So the one on watch goes to the rack of odd boots beside the door and gives
 * him one. It does not match. Then another falls by.
 *
 * In a frame of its own (the sill's top at y 0, its edge at z EDGE, the face behind it); what moves
 * is a function of the film's time.
 */
const SEED = 13900;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(MOUTH.x - 620, MOUTH.y + SILL_HIGH, MOUTH.z + SILL_OUT);
export const onSill = (at: THREE.Vector3) => at.clone().add(AT);
/** The sill's edge (units, 6 m from its back). */
export const EDGE = 120;

/** The one on watch; the newcomer on his crate, both facing out; the rack of odd boots at the right hand of the first. */
export const DOORMAN = v(-9, 0, 92);
export const NEWCOMER = v(9, 12.4, 90);
export const RACK = v(-27, 0, 84);
/** Where the boot hangs that he takes: its ankle. */
const HOOK = v(RACK.x + 8, 21, RACK.z + 3);

/** What happens when (s of the film): the boot goes by; they look at his foot; at the rack; the boot in his hand; handed over; it is on; another goes by; the end. */
export const PASSES = 6.4;
export const LOOKS_DOWN = 10.6;
export const TO_RACK = 12.2;
export const TAKES_IT = 13.8;
export const GIVES = 15.9;
export const WEARS = 17.4;
export const ANOTHER = 19.8;
export const SILL_SECONDS = 22.6;

/** How fast a boot goes by that came off at the cliff's edge (units/s), and how long it has been falling (s). */
export const PASSING = Math.sqrt(2 * MIRANDA_FALL * (TOP - AT.y));
export const FALLING = PASSING / MIRANDA_FALL;
/** Where a boot falling by at `when` is at `t`: free fall, some 3 m out from the edge. */
export function fallsAt(t: number, when: number): THREE.Vector3 {
  const past = t - when;
  return v(when === PASSES ? 4 : -7, 24 - PASSING * past - (MIRANDA_FALL / 2) * past * past, EDGE + 58);
}

/** Which way the one on watch faces (rad about y, 0 outwards): out, at the rack, at the newcomer, out again. */
export const doormanFacing = (t: number) =>
  -1.75 * between(t, TO_RACK, TO_RACK + 1) * (1 - between(t, TAKES_IT + 0.2, TAKES_IT + 1.3)) + 1.35 * between(t, TAKES_IT + 0.5, GIVES - 0.2) * (1 - between(t, GIVES + 0.6, GIVES + 1.6));

/** Where the boot changes hands (its ankle). */
const BETWEEN_THEM = v(1.8, 19.5, 98);
/** The right wrists of the two, and how much of the arm goes there. */
export function doormanHand(t: number): { at: THREE.Vector3; share: number } {
  const over = v(0, 2.4, 0);
  const at = HOOK.clone().add(over).lerp(BETWEEN_THEM.clone().add(over).add(v(-2.6, 0, 0)), between(t, TAKES_IT + 0.3, GIVES - 0.2));
  return { at, share: between(t, TAKES_IT - 1, TAKES_IT) * (1 - between(t, GIVES + 0.2, GIVES + 1)) };
}
export function newcomerHand(t: number): { at: THREE.Vector3; share: number } {
  return { at: BETWEEN_THEM.clone().add(v(2.4, 0.2, 0)), share: between(t, GIVES - 1, GIVES) * (1 - between(t, GIVES + 0.4, WEARS)) };
}

/** The film's cameras: the sill in the face; the two from behind, looking up; past the edge, down after it; the bare foot; the rack; the two again, a boot of each kind on him. */
export const SILL_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: 3, from: v(20, 30, 184), at: v(17, 22, 88) },
  { seconds: PASSES - 0.9 - 3, from: v(14, 17, 62), at: v(6, 21, 114) },
  { seconds: 1.6, from: v(12, 25, 225), at: v(30, 24, 92) },
  { seconds: LOOKS_DOWN - PASSES - 0.7, from: v(16, 62, 72), at: v(9, 0, 135) },
  { seconds: TO_RACK + 0.6 - LOOKS_DOWN, from: v(0, 13, 125), at: v(8, 8, 94) },
  { seconds: WEARS - TO_RACK - 0.6, from: v(24, 28, 142), at: v(-9, 18, 90) },
  { seconds: SILL_SECONDS - WEARS, from: v(-3, 14, 137), at: v(1.5, 16, 92) },
];

const LAMPS: readonly Lamp[] = [
  // the work lamp over the watch's place, amber as the Loose's all are
  { at: [-2, 62, 118], aim: [-3, 8, 90], color: 0xffc98a, level: 2.4, angle: 0.75, penumbra: 0.85, soft: 5, reach: 130, rank: 0 },
  // a caged lamp under the sill's edge, down the collar's plates: what falls by is seen against them
  { at: [10, -14, 125], aim: [2, -98, 122], color: 0xffcf98, level: 2.2, angle: 1.05, penumbra: 0.9, reach: 190, housing: { look: 'cage', off: 2 } },
  // a dead ship's landing light on a pole at the sill's end, cold, from the side
  { at: [52, 28, 106], aim: [-6, 15, 90], color: 0x9db8d6, level: 1.15, angle: 0.7, penumbra: 0.95, reach: 140, rank: 1, housing: { look: 'stand', off: 28 } },
];

/** The boots on the rack: where each hangs from the rack's middle, its turn and the color its leather is worn to; the first is the one he gets. */
const ODD: readonly { at: readonly [number, number, number]; turn: number; tint: number }[] = [
  { at: [HOOK.x - RACK.x, HOOK.y, 3], turn: 0.3, tint: 0x8fb4c8 },
  { at: [2.4, 21, 3], turn: 0.15, tint: 0x5e6a58 },
  { at: [-3.4, 21, 3], turn: -0.2, tint: 0xffffff },
  { at: [-8.4, 21, 3], turn: 0.5, tint: 0x9a9a94 },
  { at: [6.6, 13, 3], turn: 0.1, tint: 0xc98a72 },
  { at: [1.2, 13, 3], turn: -0.5, tint: 0x6d6a64 },
  { at: [-4.2, 13, 3], turn: 0.25, tint: 0xd8c49a },
  { at: [-9, 13, 3], turn: 0, tint: 0x8a7a66 },
];

let built: THREE.Group | null = null;

/** What stands on the sill, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the boot into a hand and onto the foot. */
export function otherboot(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const steel = coat(SEED, 0x6d675c);
  const slats = coat(SEED + 1, 0x5b4a34);
  // the crate he sits on: planks with gaps between them, nailed to battens before and behind
  const crateAt = (w: number, h: number, d: number, x: number, y: number, z: number) => box(w, h, d, NEWCOMER.x + x, 6.2 + y, NEWCOMER.z - 4.5 + z);
  root.add(laid([
    ...[-4.35, -1.45, 1.45, 4.35].map((y, k) => crateAt(12, 2.7, 9 - (k % 2) * 0.14, 0, y, 0)),
    ...[-1, 1].flatMap((face) => [-1, 1].flatMap((side) => [crateAt(12.6, 1.3, 0.5, 0, side * 4.6, face * 4.6), crateAt(1.3, 12, 0.6, side * 5.6, 0, face * 4.7)])),
  ], slats, 14));
  // the lamp on its bent post; the rack: two posts, two rails, a hook for every boot
  root.add(laid([
    tube(v(-20, 0, 60), v(-20, 60, 60), 0.9, 12), tube(v(-20, 60, 60), v(-2, 65, 116), 0.7, 12), tube(v(-2, 65, 116), v(-2, 63.4, 118), 2, 16),
    // the arm the caged lamp under the edge hangs from, bolted to the sill's face
    tube(v(10, -15, EDGE - 1), v(10, -12.2, 125), 0.55, 12), box(4, 4, 0.8, 10, -15, EDGE + 0.4),
    ...[-1, 1].map((side) => tube(v(RACK.x + side * 11.5, 0, RACK.z), v(RACK.x + side * 11.5, 29, RACK.z), 0.6, 12)),
    ...[17.6, 25.6].map((y) => tube(v(RACK.x - 12.5, y, RACK.z), v(RACK.x + 12.5, y, RACK.z), 0.45, 12)),
    ...ODD.flatMap(({ at: [x, y] }) => [tube(v(RACK.x + x, y + 4.6, RACK.z), v(RACK.x + x, y + 4, RACK.z + 2.6), 0.16, 8)]),
  ], steel, 10));
  // each boot hangs from its hook by the webbing loop at its heel
  root.add(laid(ODD.flatMap(({ at: [x, y] }) => [-0.45, 0.45].map((side) => tube(v(RACK.x + x + side * 0.4, y + 4.9, RACK.z + 0.6), v(RACK.x + x + side * 0.8, y + 2.7, RACK.z + 3.3), 0.18, 8))), coat(SEED + 2, 0x4c4537), 6));
  // what the watch lives with out here: a windbreak of odd hull plates, its sign painted over them, crates, a drum, a stool
  const plates = [[-46, 20, 0x5a4a3c], [-26.5, 24, 0x4a5458], [-6, 19, 0x6a6152], [13.5, 22, 0x54483a]] as const;
  plates.forEach(([x, wide, tint], k) => root.add(laid([box(19, wide * 1.7, 0.7, x, wide * 0.85, 58 + (k % 2) * 0.8), box(1.4, wide * 1.7 + 3, 1.4, x + 9.6, wide * 0.85 + 1.5, 57)], coat(SEED + 3 + k, tint), 18)));
  const board = new THREE.Mesh(new THREE.PlaneGeometry(30, 6.4).translate(RACK.x, 34.4, RACK.z + 0.95), new THREE.MeshStandardMaterial({ map: printedLine(t('LOST AND FOUND'), { ink: '#d9cfb4', ground: '#2f2a22', wide: 900, high: 192, size: 0.36 }), roughness: 0.9 }));
  root.add(board, laid([box(31, 7.4, 0.8, RACK.x, 34.4, RACK.z + 0.5), ...[-1, 1].map((side) => tube(v(RACK.x + side * 11.5, 28, RACK.z), v(RACK.x + side * 11.5, 37, RACK.z), 0.6, 12))], slats, 14));
  const stores = new Clutter();
  crate(stores, v(28, 0, 70), 0.06, 14, 11, 11, 'olive', ['BAY 2']);
  crate(stores, v(27.4, 12.2, 70), -0.1, 11, 8, 9.5, 'olive');
  crate(stores, v(43.5, 0, 73), -0.05, 14, 9, 11, 'olive', ['7731']);
  stores.build(root);
  root.add(laid([new THREE.CylinderGeometry(5.6, 5.6, 16, 36).translate(-49, 8, 74).toNonIndexed(), ...[2.5, 8, 13.5].map((y) => rotateX(new THREE.TorusGeometry(5.7, 0.3, 8, 36), Math.PI / 2).translate(-49, y, 74).toNonIndexed())], coat(SEED + 9, 0x6a3a22), 16));
  const lit = new THREE.Mesh(new THREE.SphereGeometry(1.5, 20, 12).translate(-2, 62.8, 118.3), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.78, 0.5).multiplyScalar(2), toneMapped: false }));
  lit.userData.shadowless = true;
  root.add(lit);

  const boots = ODD.map(({ at: [x, y, z], turn, tint }) => {
    const boot = new THREE.Group();
    boot.position.set(RACK.x + x, y, RACK.z + z);
    setFromEuler(boot.quaternion, 0.35, turn, 0);
    bootInto(boot, tint);
    root.add(boot);
    return boot;
  });
  const given = boots[0];
  const falling = [PASSES, ANOTHER].map((when, k) => {
    const boot = new THREE.Group();
    bootInto(boot, k === 0 ? 0xffffff : 0xb06a5c);
    root.add(boot);
    return { boot, when };
  });
  hangLamps(root, LAMPS);

  const point = new THREE.Vector3();
  const hanging = HOOK.clone();
  root.userData.play = (t: number) => {
    for (const { boot, when } of falling) {
      boot.position.copy(fallsAt(t, when));
      setFromEuler(boot.quaternion, 0.7 * t, 0.3 * t, 1.1 * t);
    }
    if (t < TAKES_IT) {
      given.position.copy(hanging);
      setFromEuler(given.quaternion, 0.35, ODD[0].turn, 0);
    }
  };
  const [placeOf, turned] = [new THREE.Vector3(), new THREE.Quaternion()];
  root.userData.hold = (t: number, grip: THREE.Object3D) => {
    if (t < TAKES_IT) return;
    given.scale.setScalar(1);
    let person = grip;
    while (person.parent && person.name !== 'Bip01') person = person.parent;
    const his = root.worldToLocal(person.getWorldPosition(placeOf)).x > 0;
    if (t < WEARS) {
      // in the hand of the one on watch, then in his
      if (his !== t >= GIVES) return;
      root.worldToLocal(gripOf(grip, point));
      given.position.copy(point).add(v(0, -3.4, 0));
      setFromEuler(given.quaternion, 0.2, doormanFacing(Math.min(t, GIVES)), 0);
      return;
    }
    // on the foot, as the foot stands
    const foot = his ? person.getObjectByName('Bip01_R_Foot') : null;
    const toe = foot?.getObjectByName('Bip01_R_Toe0');
    if (!foot || !toe) return;
    root.worldToLocal(foot.getWorldPosition(point));
    given.position.copy(point);
    root.worldToLocal(toe.getWorldPosition(placeOf)).sub(point);
    setFromEuler(turned, 0, atan2(placeOf.x, placeOf.z), 0);
    given.quaternion.copy(turned);
    // somebody bigger wore it before: the shoe he came in goes in whole
    given.scale.setScalar(1.26);
  };
  root.userData.play(0);
  return (built = placed(root, AT, []));
}

/** Where the two look at `t` (in the sill's frame): up the cliff's edge, down after the boot, at his foot, at each other. */
export function sillGaze(t: number, doorman: boolean): THREE.Vector3 {
  const up = v(0, 420, EDGE + 60);
  const after = (when: number) => {
    const at = fallsAt(t, when);
    at.y = Math.min(420, Math.max(-900, at.y));
    return at;
  };
  const foot = v(NEWCOMER.x - 2, 1, NEWCOMER.z + 9);
  const [him, me] = doorman ? [NEWCOMER.clone().setY(24), DOORMAN] : [DOORMAN.clone().setY(33), NEWCOMER];
  if (t < PASSES - 0.8) return up;
  if (t < LOOKS_DOWN) return after(PASSES);
  if (t < TO_RACK) return foot;
  if (t < GIVES - 1.2) return doorman ? HOOK : him;
  if (t < WEARS) return BETWEEN_THEM;
  if (t < WEARS + 1.2) return foot;
  if (t < ANOTHER - 0.35) return v(me.x, 32, 400);
  if (t < ANOTHER + 1.2) return after(ANOTHER);
  return him;
}
