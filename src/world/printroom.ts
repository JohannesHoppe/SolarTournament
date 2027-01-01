import * as THREE from 'three';
import { cos, exp, sin } from '../detmath';
import { rotateX } from '../detthree';
import { t } from '../i18n/i18n';
import type { Surface } from '../view/contact';
import type { Habit, Hold } from '../view/habits';
import { LOGO_LIGHT, logoSign } from '../view/surfaces';
import { canvas, smokeTexture, toTexture } from '../view/textures';
import { coat, enamel, FLOOR_TILE, lacquer, lidGlass, PANEL_TILE, resin, stainless, wool } from './clinic';
import { box, casing, FACING_X, joined, laid, pad, pipeRun, placed, roomWalls, sagging, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { PRINTER, printingRing, standPrinter } from './printpoint';

/**
 * The racers' print room at Stickney, where chapter 4 begins (docs/campaign/STORY.md, "How a chapter
 * begins"): one clone printer a racer along a wall, each with their name and how many clones it has
 * printed them. All of them are at work but the last, which stands dark under a sheet. The cleaner
 * of the night shift draws the sheet aside, dusts the screen (PERIHELION, 0), and lets it fall.
 * In its own frame: the floor's middle at the origin, y up, the printers along the wall at -x with
 * their doors towards +x, the one under the sheet at the end towards -z; what moves is a function of
 * the film's time.
 */
export const PRINTROOM = new THREE.Vector3(26000, -16000, 9000);
export const inPrintroom = (at: THREE.Vector3) => at.clone().add(PRINTROOM);

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const SEED = 7441;
/** The room's inner half extents (units: 4.6 m wide, 2.6 m high, 11 m long). */
const HALF = v(46, 26, 110);

/** The racers of the Stickney Grand (see campaign/missions, stickneyGrand), each with the clones printed so far, where along z their printer stands, and how much of the next one is printed as the film looks in (m from its soles up; Moth's is done). */
/** The floor of a printer's cradle, and a clone's size against its figure. */
export const CRADLE = { floor: 4, size: 0.95 } as const;
export const RACERS = [
  { name: 'VASQUEZ', prints: 212, z: 84, done: 1.12 },
  { name: 'MOTH', prints: 340, z: 42, done: 1.7 },
  { name: 'KADE', prints: 96, z: 0, done: 0.72 },
  { name: 'DRAY', prints: 158, z: -42, done: 1.38 },
  { name: 'PERIHELION', prints: 0, z: -84, done: 0 },
] as const;
/** Whose printer has just finished another one as the film looks at it, and the one never used. */
const BUSY = RACERS[1];
const UNUSED = RACERS[4];

/** What happens when (s of the film): Moth's printer counts one more; the sheet is drawn aside; the screen under it is dusted; the sheet falls back. */
export const COUNTED = 5.2;
export const DRAWN = 7.2;
export const DUSTED = [8.6, 12.2] as const;
export const DROPPED = 12.9;
export const PRINTROOM_SECONDS = 15;

/** A printer's screen, on the frame beside its door (units, in the printer's frame): its middle, its size. */
const SCREEN = { x: 17, y: 30, z: 12, wide: 11, high: 7 } as const;
/** A printer's screen in the room's frame. */
export const screenOf = ({ z }: { z: number }) => v(-HALF.x + SCREEN.x, SCREEN.y, z + SCREEN.z);

/** The cleaner before the last printer, facing it. */
export const CLEANER = v(-15.5, 0, UNUSED.z + 4);
/** The hand that holds the sheet aside (the right one, on -z), and the rag's on the screen. */
const HELD = { out: 0.16, up: 0.52, ahead: 0.4 } as const;
const aside: Hold = { at: [HELD.out, HELD.up, HELD.ahead], fingers: [-0.2, 0.55, 0.8], elbow: [0.9, -0.6, 0], palm: [-0.9, 0, 0.3], grip: 0.9, talking: 1 };
const dusting: Hold = { at: [0.36, 0.55, 0.57], fingers: [0, 0.75, 0.65], elbow: [0.9, -0.6, 0], palm: [0, -0.4, 0.9], grip: 0.12, talking: 1, rubs: { round: 0.07, rate: 0.9 } };
const down: Hold = { at: [0.2, -0.04, 0.16], fingers: [-0.1, -0.9, 0.4], elbow: [1, 0, -0.5], palm: [-1, 0, 0], grip: 0.4, talking: 1 };
export const CLEANER_HABIT: Habit = { L: down, R: down, thing: { what: 'rag', side: 'L', off: 0.02, under: 0, lean: 0 } };
export const cleanerHands = (t: number) => ({
  L: t > DUSTED[0] - 0.5 && t < DUSTED[1] ? dusting : down,
  R: t > DRAWN - 0.7 && t < DROPPED ? aside : down,
});

/** How far the sheet is drawn aside at `t` (0 hanging, 1 as far as it goes); let go it falls back past its place and swings out. */
export function drawnAside(t: number): number {
  if (t < DROPPED) return THREE.MathUtils.smoothstep(t, DRAWN, DRAWN + 1.1);
  const since = t - DROPPED;
  return since < 0.35 ? 1 - THREE.MathUtils.smoothstep(since, 0, 0.35) * 1.06 : -0.06 * exp(-3 * (since - 0.35)) * cos(7 * (since - 0.35));
}

/** The sheet over the last printer, in the printer's frame: how far it stands off it, how many points along its way round and down. */
const SHEET = { out: 19.5, half: 18.6, top: 47, foot: 1.5, round: 72, down: 30 } as const;
/** Its way round the printer, seen from above: along one side, the front, the other side. */
const SIDE = SHEET.out;
const WAY = 2 * SIDE + 2 * SHEET.half;

/** Lays the sheet's points for `open` (see drawnAside): it hangs from the printer's top in folds; what is drawn aside gathers towards the hand, most at its height and below. */
export function drape(points: THREE.BufferAttribute, open: number) {
  const middle = SIDE + SHEET.half - 2;
  for (let j = 0; j <= SHEET.down; j++) {
    const fall = j / SHEET.down;
    const y = SHEET.top - (SHEET.top - SHEET.foot) * fall;
    // the hand holds it at chest height; over it the cloth runs up to where it lies on the edge
    const gathered = open * THREE.MathUtils.lerp(0.25, 0.94, THREE.MathUtils.smoothstep(fall, 0, 0.36));
    for (let i = 0; i <= SHEET.round; i++) {
      const along = (i / SHEET.round) * WAY;
      const p = along > middle ? middle + (along - middle) * (1 - gathered) : along;
      // folds: shallow where it hangs, deep where it is gathered, deeper towards the hem
      const fold = sin(along * 0.62 + 0.6 * sin(along * 0.21)) * (0.25 + 1.1 * fall) + (along > middle ? (sin(along * 0.83 + 1.4 * sin(along * 0.31)) * 1.5 + sin(along * 1.9) * 0.4) * Math.abs(gathered) : 0);
      const [x, z, nx, nz] = p < SIDE ? [p, -SHEET.half, 0, -1] : p < SIDE + 2 * SHEET.half ? [SIDE, p - SIDE - SHEET.half, 1, 0] : [SIDE - (p - SIDE - 2 * SHEET.half), SHEET.half, 0, 1];
      const out = fold + 1.2 * fall + (along > middle ? 3 * Math.abs(gathered) : 0);
      points.setXYZ(j * (SHEET.round + 1) + i, x + nx * out, y + 0.4 * sin(along * 0.3) * fall, z + nz * out);
    }
  }
  points.needsUpdate = true;
}

const LAMPS: readonly Lamp[] = [
  // the one lamp left on for the night shift, over the last printer
  { at: [2, HALF.y * 2 - 3, UNUSED.z + 8], aim: [-26, 14, UNUSED.z + 2], color: 0xffe2bc, level: 1.35, angle: 0.95, penumbra: 0.8, soft: 6, reach: 150, rank: 0, air: 1.2e-4 },
];
const SPILLS: readonly Spill[] = RACERS.filter((racer) => racer.prints).map(({ z }) => ({ at: [-HALF.x + 20, 24, z] as const, color: 0x9fd4e6, level: 0.8, reach: 62 }));

/** Light and nothing else, `by` times as bright as its color. */
const alight = (color: number, by: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(by), toneMapped: false });

/** A printer's screen: the racer's name in a bar, and under it, large, how many clones it has printed them. */
function countTexture(name: string, prints: number): THREE.Texture {
  if (typeof document === 'undefined') return new THREE.Texture();
  const [element, g] = canvas(352, 224);
  g.fillStyle = '#04080f';
  g.fillRect(0, 0, 352, 224);
  g.fillStyle = '#4d91ff';
  g.fillRect(0, 0, 352, 56);
  g.textBaseline = 'middle';
  g.textAlign = 'center';
  g.fillStyle = '#04080f';
  g.font = 'bold 40px monospace';
  g.fillText(name, 176, 30, 330);
  g.fillStyle = '#a9c8ff';
  g.font = 'bold 104px monospace';
  g.fillText(String(prints), 176, 122, 330);
  g.fillStyle = '#4d91ff';
  g.font = 'bold 26px monospace';
  g.fillText(t('CLONES PRINTED'), 176, 196, 330);
  return toTexture(element);
}

let built: THREE.Group | null = null;

/** The room, built the first time; its `userData.play` sets it to a moment of the film. */
export function printroom(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;
  const { x: hx, y: hy, z: hz } = HALF;
  const high = hy * 2;
  const [metal, white, grey, dark, lit]: THREE.BufferGeometry[][] = [[], [], [], [], []];

  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], resin(SEED), FLOOR_TILE), laid([...roomWalls(HALF), box(hx * 2, 4, hz * 2, 0, high + 2, 0)], enamel(SEED + 1, 0x9aa2a6), PANEL_TILE));
  const facing: Wall = { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: high };
  grey.push(...wallTrim(facing), ...wallTrim({ along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: high }));
  metal.push(...pipeRun(facing, 5, [1.4, 0.8, 0.6]));
  // the printers' feed lines along the ceiling, one drop to each
  for (const [k, y] of [high - 3, high - 5.4].entries()) metal.push(tube(v(-hx + 4 + k * 3, y, -hz), v(-hx + 4 + k * 3, y, hz), 0.9 - k * 0.25, 12));

  const doors: THREE.BufferGeometry[] = [];
  const screens = new Map<string, THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>>();
  for (const racer of RACERS) {
    const machine = standPrinter(racer.prints ? [11] : [11, 34, 36.6], -hx, racer.z, { white, metal, grey, dark });
    (racer.prints ? lit : dark).push(machine.lit);
    doors.push(machine.door);
    metal.push(...tubeRun(sagging(v(-hx + 5, high - 4, racer.z - 6), v(-hx + 6, PRINTER.top, racer.z - 4), 0), 0.7, 3));
    // the screen on its arm
    const at = screenOf(racer);
    white.push(casing(1.2, SCREEN.high + 1.4, SCREEN.wide + 1.4, 0.4).translate(at.x - 0.8, at.y, at.z));
    metal.push(tube(v(-hx + 12, at.y, at.z), v(at.x - 1, at.y, at.z), 0.6, 10));
    const screen = new THREE.Mesh(new THREE.PlaneGeometry(SCREEN.wide, SCREEN.high).applyMatrix4(FACING_X).translate(at.x + 0.08, at.y, at.z), new THREE.MeshBasicMaterial({ map: countTexture(racer.name, racer.prints), color: new THREE.Color().setScalar(0.9), toneMapped: false }));
    screens.set(racer.name, screen);
    root.add(screen);
  }
  const glass = new THREE.Mesh(joined(doors), lidGlass(SEED + 2));
  glass.renderOrder = 1;
  root.add(glass, new THREE.Mesh(joined(lit), alight(0xa8dcec, 1)));

  // the rings at work, each pair up and down its racer's next clone
  const rings = RACERS.filter((racer) => racer.prints).map((racer, k) => {
    const pair = new THREE.Mesh(joined([printingRing(0), printingRing(2.6)]), alight(0xbfe6f2, 0.9));
    root.add(pair);
    return { pair, z: racer.z, at: CRADLE.floor + racer.done * CRADLE.size * 20, begun: k * 1.7 };
  });

  // cold vapor off the grates of the printers at work, in their light
  const vapor = smokeTexture();
  const puffs = rings.flatMap(({ z }, k) =>
    [0, 1, 2, 3].map((n) => {
      const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: vapor, color: 0x9fc8d8, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
      root.add(puff);
      return { puff, z, phase: n / 4 + k * 0.13, busy: z === BUSY.z };
    }),
  );
  /** The door's burst of it as a clone is done. */
  const burst = Array.from({ length: 6 }, (_, k) => {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: vapor, color: 0xbfe0ec, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }));
    root.add(puff);
    return { puff, side: k % 2 ? 1 : -1, up: 6 + k * 3.4 };
  });

  // the cleaner's cart: a bucket, a stack of cloths, the mop's handle
  const cart = v(14, 0, UNUSED.z - 2);
  white.push(pad(16, 1.2, 26, 0.4).translate(cart.x, 7, cart.z), pad(16, 1.2, 26, 0.4).translate(cart.x, 19, cart.z));
  for (const [dx, dz] of [[-7, -12], [7, -12], [-7, 12], [7, 12]]) metal.push(tube(v(cart.x + dx, 2.4, cart.z + dz), v(cart.x + dx, 24, cart.z + dz), 0.5, 8), rotateX(new THREE.TorusGeometry(1.1, 0.5, 8, 16), 0).translate(cart.x + dx, 1.6, cart.z + dz).toNonIndexed());
  for (const s of [-1, 1]) metal.push(tube(v(cart.x - 7, 24, cart.z + s * 12), v(cart.x + 7, 24, cart.z + s * 12), 0.5, 8));
  dark.push(new THREE.CylinderGeometry(5, 4, 9, 24, 1).translate(cart.x, 12.2, cart.z + 5).toNonIndexed());
  root.add(laid([0, 1, 2, 3].map((k) => pad(9 - k * 0.3, 1, 8, 0.4).translate(cart.x + 0.3 * k, 20.2 + k, cart.z - 6)), wool(SEED + 3, 0xa8a49a), 8));

  const strip = new THREE.Mesh(new THREE.PlaneGeometry(40, 10).applyMatrix4(FACING_X).applyMatrix4(new THREE.Matrix4().makeScale(-1, 1, -1)).translate(hx - 3.2, 38, 30), new THREE.MeshBasicMaterial({ map: logoSign('bodypress'), color: new THREE.Color().setScalar(LOGO_LIGHT * 0.6), toneMapped: false }));
  root.add(strip);
  // on a panel of its own before the wall's ribs
  white.push(casing(1.4, 12.4, 42.4, 0.4).translate(hx - 2.4, 38, 30));
  metal.push(pad(9, 1.4, 22, 0.4).translate(2, high - 0.7, UNUSED.z + 8));
  root.add(new THREE.Mesh(box(6.4, 0.3, 19, 2, high - 1.5, UNUSED.z + 8), alight(0xffe6c4, 1.6)));

  // the sheet
  const cloth = new THREE.PlaneGeometry(1, 1, SHEET.round, SHEET.down);
  const uv = cloth.attributes.uv;
  for (let k = 0; k < uv.count; k++) uv.setXY(k, uv.getX(k) * 9, uv.getY(k) * 5.5);
  const linen = wool(SEED + 4, 0xb4b0a6, 0.12).clone();
  linen.side = THREE.DoubleSide;
  const sheet = new THREE.Mesh(cloth, linen);
  sheet.position.set(-hx, 0, UNUSED.z);
  const top = laid([pad(SHEET.out + 0.6, 0.8, SHEET.half * 2 + 0.6, 0.35).translate(-hx + SHEET.out / 2, SHEET.top, UNUSED.z)], linen, 8);
  root.add(sheet, top);
  let laidAt = NaN;

  root.add(laid(metal, stainless(SEED + 5), 10), laid(white, lacquer(SEED + 6, 0xb9c0c2), PANEL_TILE), laid(grey, coat(SEED + 7, 0x6a7276), PANEL_TILE / 2), laid(dark, coat(SEED + 8, 0x1a1c20), PANEL_TILE / 2));
  hangLamps(root, LAMPS, SPILLS);

  const count = screens.get(BUSY.name)!.material;
  const counts = [count.map!, countTexture(BUSY.name, BUSY.prints + 1)];
  root.userData.play = (t: number) => {
    count.map = counts[t < COUNTED ? 0 : 1];
    // a blink as it counts
    count.color.setScalar(!still && t > COUNTED && t < COUNTED + 0.18 ? 1.6 : 0.9);
    for (const { pair, z, at, begun } of rings) {
      // over the layer they lay, trembling along it; done, they stand still at the top
      const done = z === BUSY.z && t > COUNTED - 0.6;
      pair.position.set(-hx, done ? 38 : at + 0.35 * sin((t + begun) * 5), z);
    }
    for (const { puff, z, phase } of puffs) {
      const life = (phase + t * 0.16) % 1;
      puff.position.set(-hx + 18 + life * 16, 2 + life * 9, z + 7 * sin(phase * 40));
      puff.scale.setScalar(16 + life * 26);
      puff.material.opacity = 0.3 * sin(Math.PI * life);
    }
    const since = t - (COUNTED - 0.5);
    for (const { puff, side, up } of burst) {
      puff.visible = since > 0 && since < 2.4;
      if (!puff.visible) continue;
      const go = 1 - exp(-1.6 * since);
      puff.position.set(-hx + 13 + go * 17, up + since * 2.5, BUSY.z + side * (9 + go * 8));
      puff.scale.setScalar(9 + go * 26);
      puff.material.opacity = 0.42 * exp(-1.3 * since);
    }
    const open = drawnAside(t);
    if (open === laidAt) return;
    laidAt = open;
    drape(cloth.attributes.position as THREE.BufferAttribute, open);
    cloth.computeVertexNormals();
    cloth.computeBoundingSphere();
  };
  const surfaces: Surface[] = [{ y: 0, rect: [-hx, -hz, hx, hz] }];
  return (built = placed(root, PRINTROOM, surfaces));
}
