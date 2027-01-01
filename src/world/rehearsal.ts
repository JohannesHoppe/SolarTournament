import * as THREE from 'three';
import { atan, exp, tan } from '../detmath';
import { rotateX, rotateY, setFromAxisAngle } from '../detthree';
import { t } from '../i18n/i18n';
import { paneGlass } from '../view/glass';
import { boxUv, GOLD_TILE, logoSign, screenTexture } from '../view/surfaces';
import { cushion, stainless, wool, WOOL_TILE } from './clinic';
import { ENCELADUS_FALL } from './enceladus';
import { box, casing, FACING_X, joined, laid, pad, placed, tube } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { brandFinish } from './yacht';

/**
 * The lounge of Bellamy Crisp's yacht, where chapter 10 begins (docs/campaign/STORY.md, "How a
 * chapter begins"): two hired bandits rehearse being shot. One lies dead on the carpet already. The
 * other falls as a body falls where the yacht hovers, over Enceladus: for ten seconds, and he talks
 * all the way down. The dead one looks at his watch.
 *
 * In a frame of its own (the carpet at y 0, the window at -x); what moves is a function of the
 * film's time.
 */
const SEED = 10400;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(0, 60000, 0);
export const inLounge = (at: THREE.Vector3) => at.clone().add(AT);
/** The lounge: half its depth to the window, half its width, its height (units: 6 m by 7 m, 3.1 m high). */
export const LOUNGE_ROOM = { x: 60, z: 70, high: 62 } as const;

/** Where the dying one stands, facing the director; the director; where the dead one's hips lie. */
export const BANDIT = v(-14, 0, -4);
export const DIRECTOR = v(-10, 0, 38);
export const DEAD = v(16, 0, -9);

/** What happens when (s of the film): his first words; the camera beside him; his second; at the dead one; he lands; what the director says; the call sheet. */
export const MOTHER = 0.9;
export const SINKING = 4.7;
export const COLD = 5.6;
export const WATCH = 9.6;
export const LANDED = 13;
export const LOVELY = 14.6;
export const SHEET = 18.2;
export const REHEARSAL_SECONDS = 21.6;

/** A man's height, and what his heels turn about behind his middle (units). */
const TALL = 36;
const HEEL = 2.8;
/**
 * How fast a stiff body tips over (1/s): a rod of his height turning about its foot in the moon's
 * pull, its tilt growing by √(3g / 2L).
 */
export const TIPS = Math.sqrt((3 * ENCELADUS_FALL) / (2 * TALL));
/** How long he lifts off again once he has landed (s): the bounce of a body in padding. */
const BOUNCE = 1.8;

/** How far he has tipped over backwards at `t` (rad): a rod let go upright, flat on the carpet at LANDED, off it once more by a hand's breadth. */
export function tilt(t: number): number {
  if (t < LANDED) return 4 * atan(tan(Math.PI / 8) * exp(TIPS * (t - LANDED)));
  const up = t - LANDED;
  if (up >= BOUNCE) return Math.PI / 2;
  // flat, the pull turns him by 3g / 2L back down
  return Math.PI / 2 - 0.5 * TIPS * TIPS * up * (BOUNCE - up);
}

const across = v(-1, 0, 0);
const [heel, turned] = [v(0, 0, -HEEL), new THREE.Vector3()];
/** How he stands, falls and lies at `t`: his place and his turn, about his heels, facing +z. */
export function fallen(t: number): { at: THREE.Vector3; turn: THREE.Quaternion } {
  const turn = setFromAxisAngle(new THREE.Quaternion(), across, tilt(t));
  return { at: BANDIT.clone().add(heel).sub(turned.copy(heel).applyQuaternion(turn)), turn };
}

/** The film's cameras: over the director's shoulder; beside him as he sinks, Saturn in the window; at the dead one's watch, the other still on his way; over his boots at the director; the call sheet. */
export const REHEARSAL_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: SINKING, from: v(11, 35, 46), at: v(-14, 29, -4) },
  { seconds: WATCH - SINKING, from: v(52, 20, -14), at: v(-14, 23, -14) },
  { seconds: LANDED - 0.9 - WATCH, from: v(42, 21, -9), at: v(12, 13, -21) },
  { seconds: SHEET - LANDED + 0.9, from: v(6, 17, -52), at: v(-12, 19, 20) },
  { seconds: REHEARSAL_SECONDS - SHEET, from: v(9, 32, 26), at: v(17, 26, 47) },
];

/** The call sheet on its stand beside the director. */
const STAND = v(17, 27.5, 47);

const LAMPS: readonly Lamp[] = [
  // the film light on its tripod, and the lounge's own lamps
  { at: [30, 50, 40], aim: [-14, 12, -16], color: 0xfff0dc, level: 2.1, angle: 0.62, penumbra: 0.6, soft: 6, reach: 190, rank: 0, air: 0.6e-4 },
  // before the director, so his face is seen as he watches
  { at: [6, 60, 12], aim: [DIRECTOR.x, 29, DIRECTOR.z], color: 0xffd6a0, level: 2.6, angle: 0.6, penumbra: 0.9, reach: 130, rank: 1, housing: { look: 'trim', off: 2, tint: 0x5c4a30 } },
  { at: [30, 60, -44], aim: [10, 0, -30], color: 0xffc890, level: 1.2, angle: 0.8, penumbra: 0.9, reach: 130, housing: { look: 'trim', off: 2, tint: 0x5c4a30 } },
];
const SPILLS: readonly Spill[] = [{ at: [27, 46, 64], color: 0xff3a3a, level: 0.35, reach: 80 }];

let built: THREE.Group | null = null;

/** The lounge, built the first time; its `userData.play` sets it to a moment of the film. */
export function rehearsal(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { x: deep, z: wide, high } = LOUNGE_ROOM;
  const { paint, trim: gold } = brandFinish(SEED);
  const lacquered = (parts: THREE.BufferGeometry[], color: number) => new THREE.Mesh(joined(parts.map((part) => boxUv(part, 60))), paint(color, 0.3));
  const gilded = (parts: THREE.BufferGeometry[]) => new THREE.Mesh(joined(parts.map((part) => boxUv(part, GOLD_TILE))), gold);

  // wine lacquer in tall panels between gold beads, a dark coffered ceiling, a deep carpet
  const panel = 28;
  const count = (wide * 2) / panel;
  const [walls, beads]: THREE.BufferGeometry[][] = [[], []];
  for (let k = 0; k < count; k++) {
    const z = -wide + panel * (k + 0.5);
    walls.push(box(2, high, panel - 1, deep + 1, high / 2, z));
    beads.push(tube(v(deep - 0.1, 0, z - panel / 2), v(deep - 0.1, high, z - panel / 2), 0.55, 12));
  }
  for (const side of [-1, 1]) for (let k = 0; k < 5; k++) {
    const x = -deep + 24 * (k + 0.5);
    walls.push(box(23, high, 2, x, high / 2, side * (wide + 1)));
    beads.push(tube(v(x - 12, 0, side * (wide - 0.1)), v(x - 12, high, side * (wide - 0.1)), 0.55, 12));
  }
  beads.push(...[-1, 1].flatMap((side) => [box(deep * 2, 1.6, 0.8, 0, 5, side * (wide - 0.3)), box(deep * 2, 0.8, 0.8, 0, high - 4, side * (wide - 0.3))]), box(0.8, 1.6, wide * 2, deep - 0.3, 5, 0), box(0.8, 0.8, wide * 2, deep - 0.3, high - 4, 0));
  root.add(lacquered(walls, 0x3a0a12), lacquered([box(deep * 2 + 4, 3, wide * 2 + 4, 0, high + 1.5, 0)], 0x17090c));
  root.add(laid([box(deep * 2 + 4, 2, wide * 2 + 4, 0, -1, 0)], wool(SEED + 1, 0x4a1420), WOOL_TILE));

  // the window: tall panes between gold ribs over a low sill, a sofa along it
  const ribs = Array.from({ length: 6 }, (_, k) => -wide + k * panel);
  beads.push(...ribs.map((z) => box(3, high, 1.6, -deep - 0.5, high / 2, z)), box(3, 1.4, wide * 2, -deep - 0.5, 9.5, 0), box(3, 2, wide * 2, -deep - 0.5, high - 1, 0));
  root.add(gilded(beads));
  root.add(lacquered([box(3, 9, wide * 2, -deep - 1.5, 4.5, 0)], 0x3a0a12));
  root.add(new THREE.Mesh(joined([new THREE.PlaneGeometry(wide * 2, high - 11).applyMatrix4(FACING_X).translate(-deep - 0.8, 10 + (high - 11) / 2, 0)]), paneGlass({ color: 0x0c1016, opacity: 0.12, side: THREE.DoubleSide })));
  const seats = [-44, -14.5, 15, 44.5].flatMap((z) => [pad(15, 5, 28.5, 1.8).translate(-deep + 10, 6.8, z), pad(4.5, 12, 28.5, 1.8).translate(-deep + 3.6, 13.5, z)]);
  root.add(laid(seats, cushion(SEED + 2, 0x7a2430), 12), lacquered([box(14, 4, 118, -deep + 9.5, 2.2, 0)], 0x17090c));

  // the film light on its tripod behind the director's back, and the call sheet on its stand
  const steel = stainless(SEED + 3);
  const legs = (x: number, z: number, top: number, spread: number) => [tube(v(x, 5, z), v(x, top, z), 0.5, 12), ...[0, 1, 2].map((k) => tube(v(x, 9, z), v(x + spread * [1, -0.5, -0.5][k], 0.3, z + spread * [0, 0.87, -0.87][k]), 0.4, 10))];
  root.add(laid([...legs(33, 43, 47, 10), ...legs(STAND.x, STAND.z + 1, 24, 6)], steel, 10));
  const towards = new THREE.Quaternion().setFromUnitVectors(v(0, 0, 1), v(-44, -38, -56).normalize());
  const lamp = new THREE.Group();
  lamp.position.set(31.5, 50, 41.5);
  lamp.quaternion.copy(towards);
  const barndoors = [-1, 1].flatMap((side) => [rotateY(box(5.4, 7.6, 0.3, 0, 0, 0), side * 1.1).translate(side * 6, 0, 2.6), rotateX(box(7.6, 5.4, 0.3, 0, 0, 0), -side * 1.1).translate(0, side * 6, 2.6)]);
  lamp.add(laid([box(9, 9, 7, 0, 0, -3.6), ...barndoors], steel, 14), new THREE.Mesh(new THREE.CircleGeometry(3.8, 40).translate(0, 0, 0.1), new THREE.MeshBasicMaterial({ color: new THREE.Color(2.6, 2.4, 2.1) })));
  root.add(lamp);
  const lines = [t('CALL SHEET'), t('RAID ON THE YACHT'), t('BANDITS: 2, ACTORS'), t('HERO: LOT 7731'), t('NOBODY GETS HURT')];
  const sheet = new THREE.Group();
  sheet.position.copy(STAND);
  // upright, its face to the room: a turn by the shortest way would lay its lines on their side
  sheet.quaternion.setFromRotationMatrix(new THREE.Matrix4().lookAt(v(-0.28, 0.3, -1), v(0, 0, 0), v(0, 1, 0)));
  sheet.add(laid([box(15, 11, 0.7, 0, 0, -0.45)], steel, 12), new THREE.Mesh(new THREE.PlaneGeometry(14, 10), new THREE.MeshBasicMaterial({ map: screenTexture(lines, '#ffb347') })));
  root.add(sheet);

  // the dead one's watch, on his sleeve before his eyes (his wrist and elbow as tools/people lays them, m)
  const [wrist, elbow] = [[0.073, 0.496, -0.581], [0.278, 0.385, -0.444]].map(([a, b, c]) => v(a, b, c).multiplyScalar(20).add(DEAD));
  const watch = new THREE.Group();
  watch.position.copy(wrist).lerp(elbow, 0.2);
  // its face down to his, its strap round the sleeve
  watch.quaternion.setFromUnitVectors(v(0, 0, 1), v(-0.25, -0.85, -0.45).normalize());
  watch.position.add(v(0, 0, 0.8).applyQuaternion(watch.quaternion));
  const strap = new THREE.Mesh(new THREE.TorusGeometry(0.84, 0.13, 10, 36).scale(1, 1, 2.2), new THREE.MeshStandardMaterial({ color: 0x1a1512, roughness: 0.75 }));
  strap.position.copy(wrist).lerp(elbow, 0.2);
  strap.quaternion.setFromUnitVectors(v(0, 0, 1), elbow.clone().sub(wrist).normalize());
  root.add(strap);
  const face = new THREE.Mesh(new THREE.CircleGeometry(0.42, 28).translate(0, 0, 0.19), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.1, 0.22, 0.19) }));
  watch.add(new THREE.Mesh(rotateX(boxUv(new THREE.CylinderGeometry(0.5, 0.56, 0.36, 28), GOLD_TILE), Math.PI / 2), gold), face);
  root.add(watch);

  // the brand over the director's end of the room
  root.add(lacquered([casing(59, 17, 1.8, 0.5).translate(-6, 46, wide - 1.4)], 0x17090c));
  const sign = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(56, 14), Math.PI).translate(-6, 46, wide - 2.4), new THREE.MeshBasicMaterial({ map: logoSign('cola'), transparent: true, toneMapped: false }));
  root.add(sign);
  hangLamps(root, LAMPS, SPILLS);
  root.userData.play = () => {};
  return (built = placed(root, AT, [{ y: 0, rect: [-deep, -wide, deep, wide] }]));
}
