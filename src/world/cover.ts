import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, sin } from '../detmath';
import { rotateY, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { between } from '../view/film';
import { printedSheet } from '../view/paper';
import { coat } from './clinic';
import { box, candleFlame, joined, laid, tube } from './fittings';
import { dimHall, hall, inHall, PLATES_AT, SEATS, TABLE_FLAME, TABLE_HEIGHT, tableAt } from './hall';
import { hangLamps, type Lamp } from './lamps';

/**
 * One more cover in the President's Ballroom, where chapter 19 begins (docs/campaign/STORY.md, "How
 * a chapter begins"): the hall is empty, its chandeliers
 * down, one table's candles burning; a waiter squeezes a ninth cover in at a table for eight.
 * He measures its gap with a rule and moves the knife by a hair. Everybody's card has a name on it,
 * printed for tonight. The ninth he takes out of his jacket: it says OUR NEW HOST, and is worn soft
 * by all the evenings it has stood there.
 *
 * In a frame about the table's middle, on the hall's floor, the waiter at +z of it; what moves is a
 * function of the film's time.
 */
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const TABLE = tableAt(0, 1);
export const inCover = (at: THREE.Vector3) => inHall(at.clone().add(TABLE));
/** The ninth plate's middle, between two of the eight; the waiter behind it. */
export const PLATE = v(0, TABLE_HEIGHT, PLATES_AT + 1);
export const STEWARD = v(0, 0, 43.2);

/** What happens when (s of the film): over the table; the rule lies; the knife moves; he has the card out; reads it; sets it on the plate; is gone; the end. */
export const AT_TABLE = 3.4;
export const MEASURES = 4.6;
export const NUDGES = 6.6;
export const CARD_OUT = 9.6;
export const READS = 10.2;
export const SETS_DOWN = 15.6;
export const GONE = 17.8;
export const COVER_SECONDS = 21.6;

/** The rule: the end he holds it by, and its length (units, 45 cm). */
const RULE = v(7.6, TABLE_HEIGHT + 0.25, 29.5);
const LONG = 9;
/** The knife before he moves it, and after (x, units). */
const KNIFE = [7.2, 6.7] as const;
export const knifeAt = (time: number) => KNIFE[0] + (KNIFE[1] - KNIFE[0]) * between(time, NUDGES, NUDGES + 0.6);
/** Where he holds the card to read it. */
const READING = v(0.9, 24.6, 34);
/** The card's size (units, 18 by 11 cm). */
const CARD = [3.7, 2.2] as const;
/** Where on it his fingers are: well inside its lower right corner, so the card stands between his pads and not at their tips; from the middle of its foot. */
const HELD_BY = v(1.1, 1.35, 0);
/** His wrist from what his fingers hold. */
const WRIST = v(0.4, 1.6, 3.2);

/** How far he bends over the table (rad). */
export const bends = (time: number) => 0.27 * (1 - between(time, CARD_OUT - 1.4, CARD_OUT - 0.2) + between(time, SETS_DOWN - 1.2, SETS_DOWN) - between(time, SETS_DOWN + 0.6, SETS_DOWN + 1.6));
/** Where he stands and how he is turned: bent over his work, upright to read; gone at last. */
export const stewardStands = (time: number) => ({ at: time < GONE ? STEWARD : v(0, -4000, 0), turn: setFromEuler(new THREE.Quaternion(), -bends(time), Math.PI, 0) });

/** What his fingers are at: the rule, the knife, the inside of his jacket, the card. */
export function stewardHand(time: number): { at: THREE.Vector3; share: number } {
  const [rule, jacket, plate] = [RULE.clone(), v(-1.6, 23, 36.8), v(PLATE.x, PLATE.y + 0.65, PLATE.z).add(HELD_BY)];
  const keys: readonly (readonly [number, THREE.Vector3])[] = [
    [0, rule.clone().add(v(-1, 3, 1))], [AT_TABLE, rule.clone().add(v(-1, 3, 1))], [MEASURES, rule], [NUDGES - 0.5, rule], [NUDGES, v(KNIFE[0], TABLE_HEIGHT + 0.6, 30.5)], [NUDGES + 0.6, v(KNIFE[1], TABLE_HEIGHT + 0.6, 30.5)],
    [CARD_OUT - 0.6, jacket], [CARD_OUT - 0.3, jacket], [READS, READING], [SETS_DOWN - 1.3, READING], [SETS_DOWN, plate], [SETS_DOWN + 0.4, plate], [SETS_DOWN + 1.4, v(4, 19, 36.2)], [COVER_SECONDS, v(4, 19, 36.2)],
  ];
  let k = 0;
  while (k < keys.length - 2 && time >= keys[k + 1][0]) k++;
  return { at: keys[k][1].clone().lerp(keys[k + 1][1], between(time, keys[k][0], keys[k + 1][0])).add(WRIST), share: 1 };
}

/** What he holds, and where his fingers have it. */
export const stewardHolds = (time: number) => stewardHand(time).at.sub(WRIST);

/** How far a card leans back on its plate (rad), and more in his hand; which way its face looks there. */
const LEANS = -0.24;
const HELD_LEAN = LEANS * 1.6;
const CARD_FACES = v(0, -sin(HELD_LEAN), cos(HELD_LEAN));
/** How his hand comes at the card: from its right edge, the fingers behind it, the thumb on its face; any other thing as his arm brings it. */
export const stewardGrip = (time: number) => (time > CARD_OUT - 0.4 && time < SETS_DOWN + 0.3 ? { how: 'sheet' as const, points: v(-1, 0.25, -0.1), palm: CARD_FACES } : {});

/** Where he looks. */
export function stewardGaze(time: number): THREE.Vector3 {
  if (time < NUDGES + 0.8) return v(9, TABLE_HEIGHT, 28);
  if (time < SETS_DOWN - 1.1) return READING.clone();
  return time < SETS_DOWN + 0.8 ? PLATE.clone() : v(2, 30, -60);
}

/** The film's cameras, each standing still: the empty hall; the rule on the cloth; the card over his shoulder; the card alone, to be read; his face as he sets it down; the ninth cover, waiting. */
export const COVER_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: AT_TABLE, from: v(-255, 62, 235), at: v(10, 40, -20) },
  { seconds: CARD_OUT - 0.8 - AT_TABLE, from: v(25, 31, 13), at: v(7.5, 16.5, 30.5) },
  { seconds: READS + 0.3 - CARD_OUT + 0.8, from: v(-8.5, 35.5, 51), at: v(1, 24, 33) },
  { seconds: 2.4, from: v(-0.4, 26.4, 38.2), at: v(-0.5, 25.3, 34) },
  { seconds: GONE - READS - 2.7, from: v(-19, 27, 5), at: v(0.5, 21.5, 35) },
  { seconds: COVER_SECONDS - GONE, from: v(21, 25, 58), at: v(-0.5, 13.5, 36) },
];

/** The candles of the one table lit: over the cloth, on the waiter's face as he bends to it. */
const CANDLES: readonly Lamp[] = [
  { at: [0, TABLE_HEIGHT + 22, 1], aim: [0, 13, 31], color: 0xffbe78, level: 2.3, angle: 1.2, penumbra: 0.6, soft: 4, reach: 170, rank: 0 },
];
/** How far down the hall's own light is while the tables are laid. */
const DOWN = 0.3;

/** Who sits at the table tonight, by seat. */
const NAMES = ['QUILL', 'ALBRECHT', 'CRISP', 'PENROSE', 'MARCHETTI', 'IDRIS', 'FARROW', 'VEY'] as const;

/** A card in the gala's print: a gold rule round a name; and what years do to one. */
const card = (name: string, worn: boolean) =>
  printedSheet(600, 360, worn ? '#eadfc4' : '#fbf8f0', (g) => {
    g.strokeStyle = worn ? '#a48a4c' : '#c9a24a';
    g.lineWidth = 7;
    g.strokeRect(26, 26, 548, 308);
    g.fillStyle = worn ? '#1a1512' : '#1d2233';
    g.textAlign = 'center';
    // a long name on two lines, its last word alone on the second
    const cut = worn ? name.lastIndexOf(' ') : -1;
    g.font = `600 ${cut > 0 ? 84 : 72}px Georgia, serif`;
    if (cut > 0) [name.slice(0, cut), name.slice(cut + 1)].forEach((line, k) => g.fillText(line, 300, 166 + k * 96, 490));
    else g.fillText(name, 300, 204, 490);
    if (!worn) return;
    // a glass stood on it; folded once; thumbed at the corners
    g.strokeStyle = 'rgba(110, 28, 34, 0.4)';
    g.lineWidth = 9;
    g.beginPath();
    g.arc(470, 95, 74, 0, Math.PI * 2);
    g.stroke();
    // the crease: a soft shade on one side, a bright worn edge beside it, broken where the card's print still holds
    const crease = g.createLinearGradient(196, 0, 226, 0);
    for (const [at, tone] of [[0, 'rgba(80, 62, 36, 0)'], [0.45, 'rgba(80, 62, 36, 0.28)'], [0.5, 'rgba(255, 246, 224, 0.5)'], [0.6, 'rgba(255, 246, 224, 0)']] as const) crease.addColorStop(at, tone);
    g.fillStyle = crease;
    g.fillRect(196, 0, 30, 360);
    for (const [x, y] of [[0, 0], [600, 0], [0, 360], [600, 360]]) {
      const thumb = g.createRadialGradient(x, y, 0, x, y, 120);
      thumb.addColorStop(0, 'rgba(70, 52, 28, 0.6)');
      thumb.addColorStop(1, 'rgba(70, 52, 28, 0)');
      g.fillStyle = thumb;
      g.fillRect(0, 0, 600, 360);
    }
  });

let laidOut: THREE.Group | null = null;

/** The ninth cover, the cards and the chair from the kitchen, built the first time. */
function cover(): THREE.Group {
  if (laidOut) return laidOut;
  const root = new THREE.Group();
  const gold = coat(19191, 0xc79a3c).clone();
  gold.metalness = 0.9;
  gold.roughness = 0.3;
  // the kitchen's own: enamel on tin, its rim blue
  const [enamel, blue] = [coat(19193, 0xe6e4da), coat(19197, 0x24447c)];

  const profile = [[0, 0], [3.2, 0], [5, 1], [4.9, 1.1], [3.2, 0.4], [0, 0.35]].map(([a, b]) => new THREE.Vector2(a, b));
  root.add(laid([new THREE.LatheGeometry(profile, 64).translate(PLATE.x, PLATE.y, PLATE.z).toNonIndexed()], enamel, 20));
  const rim = laid([new THREE.TorusGeometry(4.95, 0.13, 10, 64)], blue, 12);
  setFromEuler(rim.quaternion, Math.PI / 2, 0, 0);
  rim.position.set(PLATE.x, PLATE.y + 1.03, PLATE.z);
  root.add(rim);
  // a fork at the left of whoever sits here, a knife at the right
  root.add(laid([box(0.4, 0.14, 3.4, -6.7, PLATE.y + 0.08, PLATE.z + 1.4), box(0.9, 0.14, 0.9, -6.7, PLATE.y + 0.08, PLATE.z - 0.6), ...[-0.35, 0, 0.35].map((x) => box(0.14, 0.12, 1.5, -6.7 + x, PLATE.y + 0.08, PLATE.z - 1.7))], gold, 12));
  const knife = laid([box(0.45, 0.16, 2.8, 0, 0, 1.8), box(0.7, 0.08, 3.4, 0, 0, -1.2)], gold, 12);
  root.add(knife);
  // the rule, a mark every centimeter
  const rule = new THREE.Mesh(new THREE.BoxGeometry(LONG, 0.12, 1), new THREE.MeshStandardMaterial({ map: printedSheet(900, 100, '#c8a24e', (g) => {
    g.fillStyle = '#2a2010';
    for (let k = 0; k <= 45; k++) g.fillRect(k * 20 - 1, 0, 3, k % 5 ? 34 : 62);
  }), roughness: 0.4, metalness: 0.5 }));
  root.add(rule);

  // everybody's card stands on the plate, its face to whoever sits there
  const bare = new THREE.MeshStandardMaterial({ color: 0xb9ab8c, roughness: 0.9 });
  const cardMesh = (name: string, worn: boolean) => {
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(...CARD).translate(0, CARD[1] / 2, 0), new THREE.MeshStandardMaterial({ map: card(name, worn), roughness: 0.85 }));
    mesh.castShadow = true;
    // its back is bare board
    mesh.add(new THREE.Mesh(rotateY(new THREE.PlaneGeometry(...CARD), Math.PI).translate(0, CARD[1] / 2, -0.02), bare));
    return mesh;
  };
  NAMES.forEach((name, s) => {
    const a = ((s + 0.5) / SEATS) * Math.PI * 2;
    const theirs = new THREE.Group();
    const stands = cardMesh(name, false);
    setFromEuler(stands.quaternion, LEANS, 0, 0);
    theirs.add(stands);
    setFromEuler(theirs.quaternion, 0, a, 0);
    theirs.position.set(sin(a) * PLATES_AT, TABLE_HEIGHT + 0.65, cos(a) * PLATES_AT);
    root.add(theirs);
  });
  // the flames on this table's candlestick, brighter than the hall's
  root.add(new THREE.Mesh(joined([0, 1, 2].map((c) => candleFlame(2.6, sin((c / 3) * Math.PI * 2) * 2, TABLE_FLAME, cos((c / 3) * Math.PI * 2) * 2))), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.72, 0.36).multiplyScalar(2), toneMapped: false })));
  hangLamps(root, CANDLES);
  const ours = cardMesh(t('OUR NEW HOST'), true);
  root.add(ours);

  // the ninth chair is from the kitchen
  const chair = new THREE.Group();
  const [wood, steel] = [coat(19194, 0x7c5a3a), coat(19195, 0x8a8c8c)];
  chair.add(laid([box(8.4, 0.8, 8.4, 0, 9, 0), box(8.4, 3.4, 0.7, 0, 18.4, 4.4)], wood, 20), laid([-1, 1].flatMap((s) => [tube(v(s * 3.8, 0, -3.8), v(s * 3.8, 8.8, -3.8), 0.4, 10), tube(v(s * 3.8, 0, 3.8), v(s * 3.8, 20, 4.4), 0.4, 10), tube(v(s * 3.8, 4, -3.8), v(s * 3.8, 4, 3.8), 0.3, 8)]), steel, 20));
  root.add(chair);

  const put = (time: number, grip: THREE.Vector3) => {
    knife.position.set(knifeAt(time), PLATE.y + 0.1, PLATE.z);
    if (time < NUDGES - 0.5) rule.position.set(grip.x + LONG / 2 - 0.6, Math.max(TABLE_HEIGHT + 0.1, grip.y), grip.z);
    else rule.position.set(RULE.x + LONG / 2 - 0.6, TABLE_HEIGHT + 0.1, RULE.z);
    ours.visible = time > CARD_OUT - 0.4;
    if (time < SETS_DOWN + 0.2) ours.position.copy(grip).add(v(-HELD_BY.x, -HELD_BY.y, 0));
    else ours.position.set(PLATE.x, PLATE.y + 0.65, PLATE.z);
    setFromEuler(ours.quaternion, time < SETS_DOWN ? HELD_LEAN : LEANS, 0, 0);
    chair.position.set(0, 0, time < GONE ? 66 : 47);
  };
  root.userData.play = (time: number) => put(time, stewardHolds(time));
  const fingers = new THREE.Vector3();
  root.userData.hold = (time: number, wrist: THREE.Object3D) => put(time, root.worldToLocal(gripOf(wrist, fingers)));
  root.userData.play(0);
  return (laidOut = root);
}

/** The hall with the ninth cover in it. The hall itself is the Ballroom's own scene's too: whoever is entered last has it. */
export function coverHall(): THREE.Group {
  const root = new THREE.Group();
  const own = cover();
  own.position.copy(inCover(v(0, 0, 0)));
  root.add(hall(), own);
  dimHall(DOWN);
  root.userData = { ...hall().userData, play: own.userData.play, hold: own.userData.hold };
  root.updateMatrixWorld(true);
  return root;
}
