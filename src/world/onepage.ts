import * as THREE from 'three';
import { atan2, cos, sin } from '../detmath';
import { rotateX, rotateY, setFromAxisAngle } from '../detthree';
import { t } from '../i18n/i18n';
import { Randomizer } from '../random';
import { between } from '../view/film';
import { paneGlass } from '../view/glass';
import { printedLine, printedSheet } from '../view/paper';
import { boxUv, GOLD_TILE } from '../view/surfaces';
import { canvas, toTexture } from '../view/textures';
import { FACING } from './cladding';
import { coat, PANEL_TILE, resin } from './clinic';
import { seal } from './cruiser';
import { box, FACING_X, joined, laid, lampshade, pad, placed, tubeRun } from './fittings';
import { hangLamps, type Lamp } from './lamps';
import { brandFinish } from './yacht';

/**
 * The registry aboard Commissioner Quill's grey ship, where chapter 11 begins (docs/campaign/STORY.md,
 * "How a chapter begins"): walls of drawers, a file for everybody. She opens one. It is the
 * thinnest of them all: one page, three lines. She turns it over; its back is empty. So she takes
 * her stamp.
 *
 * In a frame of its own (the floor at y 0, the window at -x over the ridge, dark on one side and
 * bright on the other); what moves is a function of the film's time.
 */
const SEED = 11100;
const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

const AT = v(60000, 16000, 0);
export const inRegistry = (at: THREE.Vector3) => at.clone().add(AT);
/** The registry: its window's x and its far wall's, half its width, its height (units: 5 m by 3.4 m, 2.9 m high). */
export const REGISTRY = { window: -44, back: 56, half: 34, high: 58 } as const;

/** The desk under the window: its top, its middle and its half sizes. */
export const DESK = { x: -34, top: 20, deep: 8.5, wide: 24 } as const;
/** Where she stands at it, facing the window. */
export const CLERK = v(-23.9, 0, 0);
/** The file: where its hinge runs (z), its middle along it (x), a page's width and height (units: A4). */
const FILE = { x: -31.5, hinge: 2.2, wide: 4.4, high: 6.2 } as const;
const PAPER = DESK.top + 0.5;
/** The stamp, where it stands on the desk, and where it comes down: on the empty back. */
const STAMP_STANDS = v(-30.5, DESK.top + 0.2, -8.5);
export const STAMPED_AT = v(FILE.x + 0.4, PAPER + 0.22, FILE.hinge + FILE.wide / 2);

/** What happens when (s of the film): her hand at the cover; the cover over; at the page; over it goes; the back; at the stamp; it comes down; back on the desk; the end. */
export const TAKES_COVER = 3.4;
export const OPENED = 4.8;
export const TURNS_PAGE = 9.8;
export const OVERLEAF = 11.2;
export const TAKES_STAMP = 14.2;
export const COMES_DOWN = 15.6;
export const PUTS_BACK = 17.2;
export const REGISTRY_SECONDS = 20.4;

/** How far the cover and the page have gone over about the hinge at `t` (rad: 0 closed, π laid open). */
export const coverTurn = (t: number) => Math.PI * between(t, TAKES_COVER, OPENED);
export const pageTurn = (t: number) => (Math.PI - 0.04) * between(t, TURNS_PAGE, OVERLEAF);
/** The free edge of a sheet gone over by `turn` (units). */
const edgeAt = (turn: number) => v(FILE.x, PAPER + 0.15 + FILE.wide * sin(turn), FILE.hinge - FILE.wide * cos(turn));

/** What her fingers have at `t`: the near half of the cover's free edge, then of the page's; null while they hold neither. */
export function clerkPinches(t: number): THREE.Vector3 | null {
  const near = v(1.6, 0, 0);
  if (t > TAKES_COVER - 0.5 && t < OPENED + 0.1) return edgeAt(coverTurn(t)).add(near);
  if (t > TURNS_PAGE - 0.5 && t < OVERLEAF + 0.1) return edgeAt(pageTurn(t)).add(near);
  return null;
}

/** Where her palm faces while she turns a sheet: off its upper side, the fingers under it and the thumb on it, rolling over with it as far as a wrist does. */
export function clerkPalm(t: number): THREE.Vector3 {
  const turn = Math.min(2.7, Math.max(0.45, t < TURNS_PAGE - 0.5 ? coverTurn(t) : pageTurn(t)));
  return v(0, cos(turn), sin(turn));
}

/** The stamp's foot at `t`: on the desk, up, over the page, down on it, and back. */
export function stampAt(t: number): THREE.Vector3 {
  const [there, back] = [between(t, TAKES_STAMP, COMES_DOWN), between(t, COMES_DOWN + 0.35, PUTS_BACK)];
  const share = t < COMES_DOWN + 0.35 ? there : 1 - back;
  const at = STAMP_STANDS.clone().lerp(STAMPED_AT, share);
  at.y += 4 * sin(Math.PI * share);
  return at;
}

/** Her right wrist at `t`: before her, at the cover, at the page, on the stamp. */
export function clerkHand(t: number): THREE.Vector3 {
  // her fingers laid on the desk between the file and the stamp
  const rest = v(-29.2, DESK.top + 1.55, -5.2);
  const pinched = v(3.2, 1.7, -0.4);
  const held = v(1.6, 4.4, -0.6);
  const cover = edgeAt(coverTurn(t)).add(pinched);
  const page = edgeAt(pageTurn(t)).add(pinched);
  const stamp = stampAt(t).add(held);
  const at = rest.lerp(cover, between(t, TAKES_COVER - 1.1, TAKES_COVER - 0.1) * (1 - between(t, OPENED, OPENED + 0.9)));
  at.lerp(page, between(t, TURNS_PAGE - 1.1, TURNS_PAGE - 0.1) * (1 - between(t, OVERLEAF, OVERLEAF + 0.9)));
  return at.lerp(stamp, between(t, TAKES_STAMP - 1.1, TAKES_STAMP - 0.1) * (1 - between(t, PUTS_BACK, PUTS_BACK + 0.9)));
}

/** The film's cameras: the registry and its window; the file beside the others; the page; its back; her, as she looks at it; the stamp. */
export const REGISTRY_EYES: readonly { seconds: number; from: THREE.Vector3; at: THREE.Vector3 }[] = [
  { seconds: 2.6, from: v(44, 40, 18), at: v(-40, 25, -4) },
  { seconds: OPENED + 0.5 - 2.6, from: v(-24, 32, 10.5), at: v(-32.5, 21, 3) },
  // as she sees it, from just before her face: the lines run as she reads them
  { seconds: TURNS_PAGE - 0.9 - OPENED - 0.5, from: v(-30.6, 28.6, 0), at: v(-31.5, 20.5, 0) },
  { seconds: OVERLEAF + 1 - TURNS_PAGE + 0.9, from: v(-30.4, 30.6, 2.2), at: v(-31.5, 20.5, 2.2) },
  { seconds: TAKES_STAMP - 0.2 - OVERLEAF - 1, from: v(-42, 29, 12), at: v(-24, 30.5, -1) },
  { seconds: REGISTRY_SECONDS - TAKES_STAMP + 0.2, from: v(-30.4, 30, 3.6), at: v(-31.5, 20.5, 3.4) },
];

/** The bulb of the lamp that stands on her desk (units). */
const DESK_LAMP = v(-36.5, DESK.top + 10.5, -8);
const LAMPS: readonly Lamp[] = [
  // the lamp on her desk (a light set close over the page would burn the page out); the drawers' own along both walls dimmer
  { at: [DESK_LAMP.x, DESK_LAMP.y - 1, DESK_LAMP.z], aim: [-31, DESK.top, 1.5], color: 0xffdca4, level: 2.3, angle: 0.95, penumbra: 0.9, soft: 6, reach: 90, rank: 0 },
  // one in the ceiling behind her shoulder
  { at: [-14, 56, 14], aim: [-24, 30, 0], color: 0xffe6c4, level: 1.6, angle: 0.5, penumbra: 0.9, reach: 100, rank: 1, housing: { look: 'trim', off: 2 } },
  { at: [16, 56, -13], aim: [16, 20, -34], color: 0xffe6c4, level: 1.0, angle: 0.85, penumbra: 0.9, reach: 100, housing: { look: 'trim', off: 2 } },
  { at: [16, 56, 13], aim: [16, 20, 34], color: 0xffe6c4, level: 1.0, angle: 0.85, penumbra: 0.9, reach: 100, housing: { look: 'trim', off: 2 } },
];

const INK = '#1c1a22';
/** What the Ministry knows of him: a form of three lines. */
function page(): THREE.Texture {
  return printedSheet(720, 1016, '#d2c9b4', (g) => {
    g.fillStyle = INK;
    g.font = '600 34px Michroma, sans-serif';
    g.fillText(t('Ministry of War'), 60, 90, 600);
    g.font = '400 24px Michroma, sans-serif';
    g.fillText(t('Office of Admissions'), 60, 136, 600);
    g.fillRect(60, 172, 600, 3);
    const rows = [[t('NAME'), t('unknown')], [t('BORN'), t('presumably')], [t('DIED'), t('often')]];
    rows.forEach(([field, entry], k) => {
      const y = 300 + k * 190;
      g.font = '400 24px Michroma, sans-serif';
      g.fillStyle = '#6a6676';
      g.fillText(field, 60, y, 560);
      g.font = 'italic 500 58px Georgia, serif';
      g.fillStyle = '#1b2a6b';
      g.fillText(entry, 72, y + 68, 560);
      g.fillStyle = INK;
      g.fillRect(60, y + 108, 600, 2);
    });
  });
}

/** A folder's card: brown fibers, no two alike, soft creases. */
const kraft = () =>
  printedSheet(256, 256, '#a4835a', (g) => {
    const r = new Randomizer(SEED + 11);
    for (let k = 0; k < 2600; k++) {
      g.fillStyle = `rgba(${r.nextFloat() < 0.5 ? '70, 48, 26' : '214, 184, 140'}, ${r.range(0.05, 0.2).toFixed(3)})`;
      g.fillRect(r.range(0, 256), r.range(0, 256), r.range(1, 7), 1);
    }
  });
/** A thick file's edge: sheet upon sheet. */
const pages = () =>
  printedSheet(64, 256, '#d8cfb8', (g) => {
    const r = new Randomizer(SEED + 12);
    for (let y = 0; y < 256; y += 2) {
      g.fillStyle = `rgba(80, 68, 46, ${r.range(0.08, 0.4).toFixed(3)})`;
      g.fillRect(0, y, 64, 1);
    }
  });

/** A label of a file. */
const label = (text: string, high = 128) => printedLine(text, { ink: INK, ground: '#efe8d8', wide: 512, high, size: 0.46 });

/** The stamp's word, in the Ministry's red, its ink a little uneven. */
function stampPrint(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(512, 256);
  g.strokeStyle = g.fillStyle = '#b3121c';
  g.lineWidth = 14;
  g.strokeRect(16, 16, 480, 224);
  g.font = '700 92px Michroma, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText(t('VISIT'), 256, 136, 430);
  g.globalCompositeOperation = 'destination-out';
  for (let k = 0; k < 160; k++) {
    g.fillStyle = `rgba(0, 0, 0, ${0.2 + 0.4 * ((k * 7) % 10) / 10})`;
    g.fillRect((k * 197) % 512, (k * 89) % 256, 2 + (k % 5), 2 + (k % 3));
  }
  return toTexture(element);
}

/** The drawers' displays, one picture of them all: a name and how often its Host has died. */
const NAMES = { across: 6, down: 16 } as const;
function displays(): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [wide, high] = [256, 64];
  const [element, g] = canvas(wide * NAMES.across, high * NAMES.down);
  const r = new Randomizer(SEED + 8);
  const pick = (from: string) => from[Math.floor(r.range(0, from.length))];
  g.fillStyle = '#0a0602';
  g.fillRect(0, 0, element.width, element.height);
  g.textBaseline = 'middle';
  g.font = 'bold 30px monospace';
  for (let k = 0; k < NAMES.across * NAMES.down; k++) {
    const [x, y] = [(k % NAMES.across) * wide, Math.floor(k / NAMES.across) * high];
    const name = pick('ABDEFGHKLMNPRSTVW') + pick('AEIOU') + pick('LMNRSTK') + pick('AEIO') + pick('KNRSTX');
    g.fillStyle = '#ff9d00';
    g.fillText(name, x + 14, y + 33, 130);
    g.fillStyle = '#c86f00';
    g.textAlign = 'right';
    g.fillText(String(Math.floor(3 + 400 * r.nextFloat() * r.nextFloat())), x + wide - 14, y + 33, 80);
    g.textAlign = 'left';
  }
  return toTexture(element);
}

let built: THREE.Group | null = null;

/** The registry, built the first time; its `userData.play` sets it to a moment of the film. */
export function onepage(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const { window: pane, back, half, high } = REGISTRY;
  const long = back - pane;
  const mid = (back + pane) / 2;
  const { trim: gold } = brandFinish(SEED);
  const navy = coat(SEED + 1, 0x1d2740);
  const wood = coat(SEED + 3, 0x4a2c1c);
  const gilded: THREE.BufferGeometry[] = [];

  root.add(laid([box(long, 2, half * 2, mid, -1, 0)], resin(SEED + 4), 60));
  root.add(laid([box(long, 2, half * 2, mid, high + 1, 0), box(2, high, half * 2, back + 1, high / 2, 0), ...[-1, 1].map((side) => box(long, high, 2, mid, high / 2, side * (half + 1)))], navy, PANEL_TILE));

  // the files, wall to wall: a sealed drawer each, flush in its frame, a slot for the clerk's key, and in a small display whose it is
  const [fronts, slots]: THREE.BufferGeometry[][] = [[], []];
  const shown: THREE.BufferGeometry[] = [];
  const [columns, rows, wide, tall] = [9, 10, 9.6, 4.7];
  const r = new Randomizer(SEED + 9);
  for (const side of [-1, 1]) for (let c = 0; c < columns; c++) for (let row = 0; row < rows; row++) {
    const [x, y] = [-28 + c * (wide + 0.25), 4.4 + row * (tall + 0.25)];
    fronts.push(pad(wide, tall, 1.6, 0.22).translate(x, y, side * (half - 0.8)));
    slots.push(box(5.6, 1.5, 0.12, x - side * 1.2, y + 0.7, side * (half - 1.68)), box(0.3, 1.2, 0.12, x + side * 3.4, y + 0.1, side * (half - 1.68)), box(wide - 1.4, 0.18, 0.12, x, y - 1.5, side * (half - 1.68)));
    // here and there one is dark
    if (r.nextFloat() < 0.08) continue;
    const plane = new THREE.PlaneGeometry(5.2, 1.3);
    const uv = plane.attributes.uv;
    const cell = Math.floor(r.range(0, NAMES.across * NAMES.down));
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((cell % NAMES.across) + uv.getX(i)) / NAMES.across, (Math.floor(cell / NAMES.across) + uv.getY(i)) / NAMES.down);
    shown.push(plane.applyMatrix4(FACING[side > 0 ? '-z' : 'z']).translate(x - side * 1.2, y + 0.7, side * (half - 1.76)).toNonIndexed());
  }
  root.add(laid(fronts, coat(SEED + 2, 0x39435a), 30), laid(slots, coat(SEED + 7, 0x0b0d12), 14));
  root.add(new THREE.Mesh(joined(shown), new THREE.MeshBasicMaterial({ map: displays(), color: new THREE.Color().setScalar(0.85), toneMapped: false })));
  gilded.push(...[-1, 1].flatMap((side) => [box(long, 0.8, 0.6, mid, 1.2, side * (half - 0.4)), box(long, 0.8, 0.6, mid, 53.6, side * (half - 0.4))]));

  // the window over the ridge, and the desk under it
  gilded.push(...[-1, -0.34, 0.34, 1].map((share) => box(1.6, high - 12, 1, pane, 12 + (high - 12) / 2, share * (half - 0.5))), box(1.6, 1, half * 2, pane, 12, 0), box(1.6, 1, half * 2, pane, high - 0.5, 0));
  root.add(laid([box(2, 12, half * 2, pane - 1, 6, 0)], navy, PANEL_TILE));
  root.add(new THREE.Mesh(new THREE.PlaneGeometry(half * 2, high - 12).applyMatrix4(FACING_X).translate(pane - 0.4, 12 + (high - 12) / 2, 0), paneGlass({ color: 0x0c1016, opacity: 0.1, side: THREE.DoubleSide })));
  root.add(laid([box(DESK.deep * 2, 1.2, DESK.wide * 2, DESK.x, DESK.top - 0.6, 0), ...[-1, 1].map((side) => box(DESK.deep * 2 - 2, DESK.top - 1.2, 9, DESK.x, (DESK.top - 1.2) / 2, side * (DESK.wide - 6)))], wood, 24));
  gilded.push(box(0.3, 0.5, DESK.wide * 2, DESK.x + DESK.deep + 0.1, DESK.top - 0.6, 0));

  // the lamp on her desk: a foot of brass, an arm, a green shade over its bulb
  const { x: lx, y: ly, z: lz } = DESK_LAMP;
  gilded.push(new THREE.CylinderGeometry(2.4, 2.8, 0.8, 32).translate(lx - 3, DESK.top + 0.4, lz - 3).toNonIndexed(), ...tubeRun([v(lx - 3, DESK.top, lz - 3), v(lx - 3, ly + 1.4, lz - 3), v(lx, ly + 2.6, lz)], 0.35));
  const shade = lampshade(3.6, 3.2, 0xffdca4);
  shade.position.set(lx, ly + 0.9, lz);
  shade.material = coat(SEED + 10, 0x1c4a38).clone();
  (shade.material as THREE.MeshStandardMaterial).side = THREE.DoubleSide;
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(0.9, 20, 14).translate(lx, ly, lz), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffdca4).multiplyScalar(1.6), toneMapped: false })));

  // the seal at the registry's end
  const crest = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(30, 30), -Math.PI / 2).translate(back - 0.2, 32, 0), new THREE.MeshStandardMaterial({ map: seal(), transparent: true, roughness: 0.4, metalness: 0.6 }));
  root.add(crest);

  // the others' files: as thick as bricks, their names on their spines towards her
  const [covers, paper]: THREE.BufferGeometry[][] = [[], []];
  let top: number = DESK.top;
  const loosely = new Randomizer(SEED + 21);
  for (const [k, [name, thick]] of ([['PERIHELION', 3.4], ['HOLLOW JACK', 2.6], ['VEGA', 1.9]] as const).entries()) {
    const [x, z] = [-33 + k * 0.5, 14.5 - k * 0.4];
    covers.push(box(6.8, 0.22, 5.4, x, top + 0.11, z), box(6.8, 0.22, 5.4, x, top + thick - 0.11, z), box(0.22, thick, 5.4, x + 3.4, top + thick / 2, z));
    // bundle upon bundle, none lying quite on the one below, now and then a sheet that slipped out
    for (let y = top + 0.24; y < top + thick - 0.26; ) {
      const high = Math.min(loosely.range(0.07, 0.24), top + thick - 0.24 - y);
      const slipped = loosely.nextFloat() < 0.2;
      const bundle = rotateY(box(6, slipped ? 0.025 : high * 0.94, 4.9, 0, 0, 0), loosely.range(-0.02, 0.02));
      paper.push(bundle.translate(x - 0.15 - loosely.range(0, slipped ? 0.45 : 0.16), y + high / 2, z + loosely.range(-0.1, 0.1) * (slipped ? 3 : 1)));
      y += high;
    }
    root.add(new THREE.Mesh(new THREE.PlaneGeometry(4.6, 1.15).applyMatrix4(FACING_X).translate(x + 3.54, top + thick / 2, z), new THREE.MeshStandardMaterial({ map: label(name), roughness: 0.85 })));
    top += thick;
  }
  const card = new THREE.MeshStandardMaterial({ map: kraft(), roughness: 0.92 });
  root.add(laid(covers, card, 14), laid(paper, new THREE.MeshStandardMaterial({ map: pages(), roughness: 0.95 }), 6));

  // his: a back, a page, a cover, both turning about the hinge
  const { wide: broad, high: tallPage } = FILE;
  root.add(laid([box(tallPage + 0.5, 0.18, broad + 0.4, FILE.x, DESK.top + 0.09, FILE.hinge - broad / 2 - 0.1)], card, 14));
  const flat = (map: THREE.Texture | null, up: boolean, size: readonly [number, number]) => {
    // read from +x (she stands there), its lines running towards -z; from below its other side
    const plane = rotateX(new THREE.PlaneGeometry(size[0], size[1]), -Math.PI / 2);
    rotateY(plane, Math.PI / 2);
    if (!up) rotateX(plane, Math.PI);
    return new THREE.Mesh(plane.translate(0, up ? 0.02 : -0.02, -broad / 2), new THREE.MeshStandardMaterial({ map, color: map ? 0xffffff : 0xd2c9b4, roughness: 0.85 }));
  };
  const hinged = (lift: number, ...parts: THREE.Object3D[]) => {
    const leaf = new THREE.Group();
    leaf.position.set(FILE.x, PAPER + lift, FILE.hinge);
    leaf.add(...parts);
    root.add(leaf);
    return leaf;
  };
  const leaf = hinged(0, flat(page(), true, [broad, tallPage]), flat(null, false, [broad, tallPage]));
  const cover = hinged(0.12, laid([box(tallPage + 0.5, 0.12, broad + 0.3, 0, 0, -broad / 2)], card, 14), flat(label(t('HOST'), 200), true, [2.8, 1.1]).translateY(0.06));

  // the stamp and its print
  const stamp = new THREE.Group();
  const turnedWood = [[0, 0], [1.05, 0], [1.05, 0.5], [0.42, 1], [0.36, 2], [0.66, 2.7], [0.6, 3.3], [0, 3.6]].map(([r, y]) => new THREE.Vector2(r, y));
  stamp.add(new THREE.Mesh(boxUv(new THREE.LatheGeometry(turnedWood, 28), 10), wood), new THREE.Mesh(boxUv(new THREE.CylinderGeometry(1.1, 1.1, 0.3, 28).translate(0, 0.45, 0), GOLD_TILE), gold));
  root.add(stamp);
  const print = new THREE.Mesh(rotateY(rotateX(new THREE.PlaneGeometry(3, 1.5), -Math.PI / 2), Math.PI / 2 + 0.16), new THREE.MeshStandardMaterial({ map: stampPrint(), transparent: true, depthWrite: false, roughness: 0.7 }));
  print.position.copy(STAMPED_AT).setY(STAMPED_AT.y + 0.04);
  root.add(print, new THREE.Mesh(joined(gilded.map((part) => boxUv(part, GOLD_TILE))), gold));
  hangLamps(root, LAMPS);

  const hinge = v(1, 0, 0);
  root.userData.play = (now: number) => {
    // about +x from -z up and over to +z
    setFromAxisAngle(cover.quaternion, hinge, coverTurn(now));
    setFromAxisAngle(leaf.quaternion, hinge, pageTurn(now));
    stamp.position.copy(stampAt(now));
    print.visible = now >= COMES_DOWN + 0.1;
  };
  root.userData.play(0);
  return (built = placed(root, AT, [{ y: 0, rect: [pane, -half, back, half] }, { y: DESK.top, rect: [DESK.x - DESK.deep, -DESK.wide, DESK.x + DESK.deep, DESK.wide] }]));
}

/** Which way she stands (rad about y): at the desk, towards the window. */
export const CLERK_FACES = atan2(-1, 0);
