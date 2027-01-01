import * as THREE from 'three';
import { gripOf } from '../view/grip';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, setFromEuler } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { paneGlass } from '../view/glass';
import { printedLine } from '../view/paper';
import { boxUv, GOLD_TILE, signTexture } from '../view/surfaces';
import { hangPicture } from '../view/textures';
import { coat, PANEL_TILE, resin } from './clinic';
import { box, FACING_X, joined, laid, placed, tube } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { brandFinish } from './yacht';

/**
 * Grandstand C at the Ring Trials, where chapter 12 begins (docs/campaign/STORY.md, "How a chapter
 * begins"): sold out, row upon row of guests in their best clothes. One of them, in the front row,
 * bites into a sandwich. The others are cardboard. Beside him stands the last one, turned to him; it
 * holds up a sign, LOT 7731. He looks at it, lays the sandwich down, and turns it to the track.
 *
 * In a frame of its own (the front row's floor at y 0, the glass before the track at -x); what
 * moves is a function of the film's time.
 */
const SEED = 12100;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(0, 40000, 0);
export const inStand = (at: THREE.Vector3) => at.clone().add(AT);
/** The stand: the glass's x and the back wall's, half its width, its height (units: 6.5 m by 7.4 m). */
export const STAND = { glass: -50, back: 80, half: 74, high: 82 } as const;
/** Its rows: how many, where the first stands, how far and how much higher the next; the places in one and how far apart. */
export const ROWS = { count: 6, first: -6, deep: 15, rise: 7, seats: 13, apart: 11 } as const;

/** The man of the stage crew on his box in the front row, facing the track, so high that his soles stand on the step. */
export const USHER = v(ROWS.first, 11.5, 0);
/** The last spectator, at his right hand. */
export const LAST = v(ROWS.first - 1, 0, -ROWS.apart);
/** The lunch box on the rail before him. */
const RAIL = v(ROWS.first - 10, 15, 0);
const BOX = v(RAIL.x, RAIL.y + 0.8, -3);

/** What happens when (s of the film): the first bite; he looks to his right; the sandwich laid down; his hand on the card; it faces the track; the end. */
/** The crowd's roar on the loudspeakers, tested: from when to when. */
export const ROAR = [0.4, 6.2] as const;
export const BITES = 4.8;
export const LOOKS_RIGHT = 11.6;
export const LAYS = 13.4;
export const GRASPS = 14.6;
export const AT_TRACK = 16;
export const STAND_SECONDS = 20.6;

/** Which way the last card faces (rad about y, 0 towards +z, where he sits): at him, then at the track. */
export const cardTurn = (now: number) => (-Math.PI / 2) * between(now, GRASPS + 0.1, AT_TRACK);

/** Half the sandwich's depth, and how much of it goes between his teeth (units). */
const DEEP = 1.15;
const BITE = 0.5;
/** From when a piece of it is missing. */
export const BITTEN = BITES + 0.35;
/** His mouth (see view/stage, Act.mouth): it opens before the bread is there, closes on it, and chews until he has swallowed. */
export function usherMouth(now: number) {
  const open = 0.36 * between(now, BITES - 0.7, BITES - 0.15) * (1 - between(now, BITES + 0.1, BITTEN));
  const chews = between(now, BITTEN + 0.3, BITTEN + 0.7) * (1 - between(now, LOOKS_RIGHT - 2.4, LOOKS_RIGHT - 1.6));
  return { open: open + chews * 0.055 * (1 - cos((now - BITTEN) * 8.4)), near: biting(now), held: v(-1.4, 0, DEEP - BITE) };
}
/** How far the sandwich is at his mouth (0 to 1). */
const biting = (now: number) => between(now, BITES - 0.9, BITES) * (1 - between(now, BITES + 0.5, BITES + 1.3));
/** How his right hand holds it: from his right, the fingers across it, the thumb under it. */
export const LUNCH_GRIP = { how: 'pinch', thick: 1.5, points: v(0, 0.25, 1).normalize(), palm: v(0, -1, 0.25).normalize() } as const;

/** His right wrist (units): the sandwich before him, at his mouth, on the box, on the card, on his knee. */
export function usherHand(now: number): THREE.Vector3 {
  const at = v(ROWS.first - 8, 24.4, -3.2).lerp(v(ROWS.first - 6.3, 28.4, -3.8), biting(now));
  at.lerp(BOX.clone().add(v(2.6, 3.4, -0.4)), between(now, LAYS - 1.1, LAYS));
  // on the card's near half, going round with it
  const turn = cardTurn(now);
  const grip = LAST.clone().add(v(-3 * cos(turn), 24.5, 3 * sin(turn) + 1.6));
  at.lerp(grip, between(now, LAYS + 0.15, GRASPS));
  return at.lerp(v(ROWS.first - 6, 19.9, -3.6), between(now, AT_TRACK + 0.3, AT_TRACK + 1.4));
}

/** The film's cameras: the full stand; the one who eats; from behind, what the others are; him and the last one; the sign. */
export const STAND_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: 3.6, from: v(-45, 31, -58), at: v(12, 25, 22) },
  { seconds: 3.6, from: v(-35, 25.5, 12), at: v(-8, 24.2, -1) },
  { seconds: 3.4, from: v(69, 62, -34), at: v(14, 24, -5) },
  { seconds: AT_TRACK + 0.7 - 10.6, from: v(-34, 26, -25), at: v(-7, 22, -5.5) },
  { seconds: STAND_SECONDS - AT_TRACK - 0.7, from: v(-37, 23, -11), at: v(-7, 22, -8.5) },
];

// one working light over the front row, on the only one here who needs it; the hall behind gets what the cleaners get
const LAMPS: readonly Lamp[] = [
  { at: [-32, 78, -16], aim: [-5, 22, -4], color: 0xfff0d8, level: 2.1, angle: 0.42, penumbra: 0.9, soft: 6, reach: 170, rank: 0, housing: { look: 'spot', off: 4 } },
  { at: [-20, 78, 44], aim: [24, 22, 26], color: 0xffd2a0, level: 0.42, angle: 0.8, penumbra: 0.9, reach: 170, rank: 1, housing: { look: 'trim', off: 4, tint: 0x6e5228 } },
  { at: [66, 80, 0], aim: [26, 34, -4], color: 0xffd9a8, level: 1.7, angle: 0.95, penumbra: 0.9, reach: 150, rank: 2, housing: { look: 'trim', off: 2, tint: 0x6e5228 } },
];
const SPILLS: readonly Spill[] = [{ at: [73, 68, 40], color: 0x3f7dff, level: 0.3, reach: 90 }];

/** The spectators' printed kinds in their picture (public/assets/people/spectators.webp: 7 a row, the second row the same people in other colors, the other way round), and one's size (units), its feet at its lower edge. */
export const KINDS = 14;
const SHEET = { across: 7, down: 2 } as const;
const CARD = { wide: 19.6, high: 39.2, thick: 0.5 } as const;

/** A card as it stands: its place, its kind, its turn, how far it bows forward at the head (units), how far it has tipped (rad, forward) and which upper side is folded back (-1, 0, 1). */
export interface Card {
  at: THREE.Vector3;
  kind: number;
  turn: number;
  bow: number;
  tip: number;
  fold: -1 | 0 | 1;
}

/** Where a card has fallen over the one before it, and where one lies on the steps' edge: right in the first picture, so nobody takes the crowd for people. */
const FALLEN = { row: 1, place: -4 } as const;
/** The places in the two back rows that the stairs take. */
export const STAIRS: readonly number[] = [-5, -4, -3, -2, -1];
/** How far apart two cards of a kind stand at least (places in a row; the row before counts too). */
export const APART = 5;

/** Every card standing in the rows, from the seed, no two of a kind near each other; the usher's own place and the last one's left free. */
export function cards(): Card[] {
  const r = new Randomizer(SEED);
  const all: Card[] = [];
  const stood: number[][] = [];
  for (let row = 0; row < ROWS.count; row++) {
    stood.push([]);
    for (let seat = 0; seat < ROWS.seats; seat++) {
      const near = new Set([...stood[row].slice(-APART), ...(row ? stood[row - 1].slice(Math.max(0, seat - 2), seat + 3) : [])].map((kind) => kind));
      let kind = Math.floor(r.nextFloat() * KINDS);
      while (near.has(kind)) kind = (kind + 1) % KINDS;
      stood[row].push(kind);
      const place = seat - (ROWS.seats - 1) / 2;
      const [aside, turn, bow, luck] = [r.range(-0.7, 0.7), r.range(-0.2, 0.2), r.range(-1.6, 0.6), r.nextFloat()];
      if (row === 0 && (place === 0 || place === -1)) continue;
      // nobody was stood where the back rows' own stairs come up: from there one sees what the others are
      if (row >= ROWS.count - 2 && STAIRS.includes(place)) continue;
      const fallen = row === FALLEN.row && place === FALLEN.place;
      // the one at his left hand stands back a little, or his shoulder went through it
      const clear = row === 0 && place === 1 ? 1 : 0;
      all.push({
        at: v(ROWS.first + row * ROWS.deep + aside + 4.4 * clear, row * ROWS.rise, place * ROWS.apart + aside + 1.6 * clear),
        kind,
        turn: turn - Math.PI / 2,
        bow,
        tip: fallen ? 0.34 : luck < 0.12 ? 0.16 : 0,
        fold: luck > 0.86 ? 1 : luck > 0.72 ? -1 : 0,
      });
    }
  }
  return all;
}

/** A card of `kind` facing +z, its feet at the origin, `off` in front of its middle (units), its picture's share of the sheet, seen from the back where `behind`; bowed, and one shoulder folded back, as cardboard gets. */
function face({ kind, bow, fold }: Pick<Card, 'kind' | 'bow' | 'fold'>, off: number, behind = false): THREE.BufferGeometry {
  const plane = new THREE.PlaneGeometry(CARD.wide, CARD.high, 8, 14).translate(0, CARD.high / 2 - 0.3, 0);
  const { position, uv } = plane.attributes;
  const [column, line] = [kind % SHEET.across, Math.floor(kind / SHEET.across)];
  for (let i = 0; i < uv.count; i++) {
    uv.setXY(i, (column + uv.getX(i)) / SHEET.across, (SHEET.down - 1 - line + uv.getY(i)) / SHEET.down);
    const [x, y] = [position.getX(i), position.getY(i)];
    const up = Math.max(0, y / CARD.high);
    // folded along a slanting crease over one shoulder
    const past = fold ? Math.max(0, x * fold * 0.8 + (y - 31) * 0.6 - 2) : 0;
    position.setZ(i, off - bow * up * up - past * 1.1);
    position.setX(i, x - past * fold * 0.45);
  }
  plane.computeVertexNormals();
  if (behind) {
    const flipped = plane.toNonIndexed();
    const { position: at, uv: on, normal } = flipped.attributes;
    for (let i = 0; i < at.count; i += 3) for (const attribute of [at, on, normal]) for (let k = 0; k < attribute.itemSize; k++) {
      const kept = attribute.getComponent(i, k);
      attribute.setComponent(i, k, attribute.getComponent(i + 1, k));
      attribute.setComponent(i + 1, k, kept);
    }
    for (let i = 0; i < normal.count; i++) normal.setXYZ(i, -normal.getX(i), -normal.getY(i), -normal.getZ(i));
    return flipped;
  }
  return plane.toNonIndexed();
}

/** A layer of the sandwich, `thick` from `y` up, `out` wider than the bread: a square with round corners, its edge towards his face (+x) with the teeth's scallops in it where `bite`. */
function slice(thick: number, y: number, bite: boolean, out = 0): THREE.BufferGeometry {
  const [x, z, round] = [DEEP + out, DEEP + out, 0.35];
  const shape = new THREE.Shape();
  shape.moveTo(-x + round, -z);
  shape.lineTo(x - round, -z);
  shape.quadraticCurveTo(x, -z, x, -z + round);
  if (bite) {
    // three teeth's width, deepest in the middle
    shape.lineTo(x, -0.72);
    shape.quadraticCurveTo(x - 0.42, -0.74, x - 0.4, -0.3);
    shape.quadraticCurveTo(x - 0.72, -0.24, x - 0.56, 0.12);
    shape.quadraticCurveTo(x - 0.7, 0.42, x - 0.34, 0.46);
    shape.quadraticCurveTo(x - 0.36, 0.76, x, 0.74);
  }
  shape.lineTo(x, z - round);
  shape.quadraticCurveTo(x, z, x - round, z);
  shape.lineTo(-x + round, z);
  shape.quadraticCurveTo(-x, z, -x, z - round);
  shape.lineTo(-x, -z + round);
  shape.quadraticCurveTo(-x, -z, -x + round, -z);
  const bevel = Math.min(0.06, thick / 3);
  const body = new THREE.ExtrudeGeometry(shape, { depth: thick - 2 * bevel, bevelThickness: bevel, bevelSize: bevel, bevelOffset: -bevel, bevelSegments: 3, curveSegments: 8 });
  // lying flat, its outline seen from above
  return rotateX(body, Math.PI / 2).translate(0, y + thick - bevel, 0);
}

let built: THREE.Group | null = null;

/** The stand, built the first time; its `userData.play` sets it to a moment of the film, `userData.hold` puts the sandwich into the usher's hand. */
export function soldout(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { glass, back, half, high } = STAND;
  const { trim: gold } = brandFinish(SEED);
  const navy = coat(SEED + 1, 0x1f2a44);
  const long = back - glass;
  const mid = (back + glass) / 2;

  // the stand: its steps carpeted in the resin of the Games' halls, a gold edge on each, walls, a ceiling, the glass
  const steps = Array.from({ length: ROWS.count }, (_, row) => {
    const from = row === 0 ? glass : ROWS.first + (row - 0.5) * ROWS.deep;
    return box(back - from, row === 0 ? 2 : ROWS.rise, half * 2, (back + from) / 2, row === 0 ? -1 : (row - 0.5) * ROWS.rise, 0);
  });
  root.add(laid(steps, resin(SEED + 2), 60));
  root.add(laid([box(2, high, half * 2, back + 1, high / 2, 0), box(long, 2, half * 2, mid, high + 1, 0), ...[-1, 1].map((side) => box(long, high, 2, mid, high / 2, side * (half + 1)))], navy, PANEL_TILE));
  const gilded = [
    ...Array.from({ length: ROWS.count - 1 }, (_, row) => box(0.5, 0.6, half * 2, ROWS.first + (row + 0.5) * ROWS.deep - 0.1, (row + 1) * ROWS.rise - 0.2, 0)),
    ...[-1, -0.5, 0, 0.5, 1].map((share) => box(1.4, high, 1, glass, high / 2, share * (half - 0.5))),
    box(1.4, 1, half * 2, glass, 6, 0),
    // the rail before the front row
    tube(v(RAIL.x, RAIL.y, -half), v(RAIL.x, RAIL.y, half), 0.8, 16),
    ...[-55, -33, -11, 11, 33, 55].map((z) => tube(v(RAIL.x, 0, z), v(RAIL.x, RAIL.y, z), 0.5, 12)),
  ];
  root.add(new THREE.Mesh(joined(gilded.map((part) => boxUv(part, GOLD_TILE))), gold));
  root.add(laid([box(1.6, 6, half * 2, glass, 3, 0)], navy, PANEL_TILE));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(half * 2, high - 6).applyMatrix4(FACING_X).translate(glass - 0.2, 6 + (high - 6) / 2, 0), paneGlass({ color: 0x0c1016, opacity: 0.1, side: THREE.DoubleSide })));

  // the guests, the last one on its own
  const printed = (url: string, roughness: number) => {
    const material = new THREE.MeshStandardMaterial({ color: 0x554a3a, roughness, alphaTest: 0.5 });
    hangPicture(material, url);
    return material;
  };
  // the print is matt and has hung in the light of too many seasons; behind it and at its cut edges bare board
  const [fronts, backs] = [printed('/assets/people/spectators.webp', 0.92), printed('/assets/people/spectators-back.webp', 0.95)];
  const carton = coat(SEED + 3, 0x9a7444);
  // a strut behind each, folded out of the same board, and the foot it is stuck into
  const strut = () => [box(1.6, 17, 0.2, 0, 8.6, -2.4), box(0.25, 15, 4.4, 0, 7.6, -2.4), box(10, 0.3, 6.4, 0, 0.16, -0.6), box(8.4, 1.5, 0.3, 0, 0.8, 0.7)];
  const number = () => rotateY(new THREE.PlaneGeometry(8.4, 2.74), Math.PI).translate(0, 24.5, -CARD.thick / 2 - 0.12).toNonIndexed();
  const falls = new THREE.Quaternion();
  const stood = (parts: THREE.BufferGeometry[], { at, turn, tip }: Card) => parts.map((part) => rotateY(part.applyQuaternion(setFromEuler(falls, tip, 0, 0)), turn).translate(at.x, at.y, at.z));
  // the print, the back, and between them the board's thickness as its cut edge shows it
  const layers = [-0.3, 0, 0.3].map((share) => share * CARD.thick);
  const board = (card: Pick<Card, 'kind' | 'bow' | 'fold'>) => [...layers.map((off) => face(card, off)), face(card, -CARD.thick / 2, true)];
  const all = cards();
  const flat: Pick<Card, 'bow' | 'fold'> = { bow: 0, fold: 0 };
  const ink = new THREE.MeshStandardMaterial({ map: printedLine(t('SPECTATOR'), { ink: '#3a2712', ground: '#b48b57', wide: 460, high: 150 }), roughness: 0.9 });
  root.add(
    new THREE.Mesh(joined(all.flatMap((card) => stood([face(card, CARD.thick / 2)], card))), fronts),
    new THREE.Mesh(joined(all.flatMap((card) => stood(board(card), card))), backs),
    laid(all.flatMap((card) => stood(strut(), card)), carton, 14),
    new THREE.Mesh(joined(all.filter(({ bow }) => bow > -1).flatMap((card) => stood([number()], card))), ink),
  );
  const last = new THREE.Group();
  last.position.copy(LAST);
  const kind = 4;
  const sign = new THREE.Mesh(new THREE.PlaneGeometry(14, 5).translate(0, 22, 1.1), new THREE.MeshStandardMaterial({ map: printedLine('LOT 7731', { ink: '#12141c', ground: '#ffd23c', wide: 840, high: 300 }), roughness: 0.9 }));
  last.add(new THREE.Mesh(face({ kind, ...flat }, CARD.thick / 2), fronts), new THREE.Mesh(joined(board({ kind, ...flat })), backs), new THREE.Mesh(number(), ink), laid([...strut(), box(14.2, 5.2, 0.2, 0, 22, 0.95)], carton, 14), sign);
  root.add(last);

  // his box to sit on, his lunch, the sandwich
  root.add(laid([box(8, USHER.y - 0.2, 11, USHER.x + 2.6, (USHER.y - 0.2) / 2, 0)], carton, 14));
  root.add(laid([box(4.8, 0.5, 7, BOX.x, BOX.y - 0.1, BOX.z)], coat(SEED + 4, 0x8c2f2a), 14));
  const sandwich = new THREE.Group();
  // two slices 12 cm across, cheese and sausage between them hanging out a little; whole, and with a bite out of it
  const [bread, cheese, sausage] = [coat(SEED + 5, 0xc49a5e), coat(SEED + 6, 0xb08d3c), coat(SEED + 7, 0x8a3f34)];
  const [whole, bitten] = [false, true].map((bite) => {
    const lunch = new THREE.Group();
    lunch.add(laid([slice(0.2, 0.05, bite), slice(0.2, -0.27, bite)], bread, 5), laid([slice(0.04, 0.0, bite, 0.05)], cheese, 5), laid([slice(0.06, -0.07, bite, 0.03)], sausage, 5));
    sandwich.add(lunch);
    return lunch;
  });
  root.add(sandwich);

  // what the stand is told about itself
  const lit = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(40, 10), -Math.PI / 2).translate(back - 0.4, 72, 38), new THREE.MeshBasicMaterial({ map: signTexture(t('SOLD OUT'), '#ff9d00'), transparent: true, toneMapped: false }));
  root.add(lit);
  hangLamps(root, LAMPS, SPILLS);

  const from = new THREE.Vector3();
  const lies = BOX.clone().add(v(0, 0.53, 0));
  root.userData.play = (now: number) => {
    setFromEuler(last.quaternion, 0, cardTurn(now), 0);
    if (now < LAYS) sandwich.position.copy(usherHand(now)).add(v(-1.7, 0.9, 0.6));
    else sandwich.position.copy(lies);
    setFromEuler(sandwich.quaternion, 0, 0, now < LAYS ? 0.35 * (1 - between(now, LAYS - 0.5, LAYS)) * (1 - 0.8 * biting(now)) : 0);
    whole.visible = now < BITTEN;
    bitten.visible = !whole.visible;
  };
  root.userData.hold = (now: number, grip: THREE.Object3D) => {
    if (now >= LAYS) return;
    // by its edge, between the thumb under it and the fingers over it
    sandwich.position.copy(root.worldToLocal(gripOf(grip, from))).add(v(-0.9, 0, 0.5).lerp(v(0, 0, 1.4), biting(now))).lerp(lies, between(now, LAYS - 0.3, LAYS));
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [glass, -half, ROWS.first + ROWS.deep / 2, half] }]));
}
