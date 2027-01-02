import * as THREE from 'three';
import { cos, sin } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { signTexture, boxUv, DECK_TILE } from '../view/surfaces';
import { hangPicture, radialTexture } from '../view/textures';
import { cladUv, painted } from './cladding';
import { drape, wool } from './clinic';
import { binder, Clutter, coatOnHook, fileStack } from './clutter';
import { box, deckPlate, FACING_X, FURNITURE_TILE, joined, laid, lampshade, onWall, paintedSteel, pipeRun, placed, RIB_DEPTH, roomSteel, roomWalls, sagging, tube, tubeRun, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { chair, spoon } from './hearth';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * The old dock office at Stickney (docs/campaign/STORY.md, "Table for Twelve"), a scene in person
 * (see campaign/scenes, 'party'): the room where the dock clerk logged ships for forty-one years,
 * cleared out for one evening. A long table laid for twelve under white paper, a plate, a cup and
 * a paper hat at every place, a cake with one candle, a string of colored bulbs with two dead
 * ones, and on the wall a photograph of every guest he ever had, each at this same table. Built
 * in its own frame (the floor's middle at the origin, y up, the guest's seat at the table's end
 * towards +x), a room shut in Phobos's rock.
 */

/** Where the office lies: in the rock under the docks, out of every view. */
export const PARTY = new THREE.Vector3(-24000, -14000, 0);
/** The room's inner half extents (units: 6.8 m long, 4.4 m wide, 2.5 m high). */
const HALF = new THREE.Vector3(68, 25, 44);
const SEED = 5180;
/** The table (units: 3.3 m by 90 cm, 75 cm high), five places on each side and one at each end. */
const TABLE = { from: -36, to: 30, z: 3, half: 9, top: 15 } as const;
const PLACES = [-29, -16.5, -4, 8.5, 21] as const;
/** The guest's seat at the table's end, and the eyes of whoever sits there over the floor. */
export const PARTY_SEAT = new THREE.Vector3(39, 0, TABLE.z);
export const PARTY_EYE = 24.4;
/** Where Abel stands: at the table's long side, behind the first chair, his guest on his left. */
export const PARTY_SPOTS = { abel: new THREE.Vector3(12, 0, TABLE.z - 27) } as const;
const CAKE = { x: 9, z: TABLE.z } as const;

/** The light: the office's one lamp hung over the table, warm, the paper bright under it and the walls falling away; the candle and the bulbs their own small glow. */
const LAMP = new THREE.Vector3(-1, 43, TABLE.z);
const LAMPS: readonly Lamp[] = [
  { at: [LAMP.x, LAMP.y - 1.5, LAMP.z], aim: [LAMP.x, 0, LAMP.z - 3], color: 0xffc88a, level: 1.5, angle: 1.15, penumbra: 0.75, soft: 7, reach: 150, rank: 0, air: 1.2e-4, wide: 0.6 },
];
const SPILLS: readonly Spill[] = [
  { at: [CAKE.x, 26, CAKE.z], color: 0xffa040, level: 2.2, reach: 75 },
  { at: [20, 40, -34], color: 0xff8a50, level: 0.35, reach: 60 },
  { at: [-40, 40, -34], color: 0x6f9fff, level: 0.25, reach: 50 },
];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: TABLE.top + 0.4, rect: [TABLE.from, TABLE.z - TABLE.half, TABLE.to, TABLE.z + TABLE.half] },
];
/** Crepe paper as the depot's store had it: the hats' and the pennants' colors. */
const CREPE = [0xb03a2a, 0xc08a2c, 0x3f6f8c, 0x5a7a48, 0x8a4a6a] as const;

/** The guests' photographs on their one sheet (public/assets/memories/guests.jpg), the oldest first. */
const SHEET = { across: 5, down: 3 } as const;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
const lathe = (points: readonly (readonly [number, number])[], sides = 28) => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), sides).toNonIndexed();
const glowing = (color: number, by: number) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(by), toneMapped: false });
const paper = (color: number) => new THREE.MeshStandardMaterial({ color, roughness: 0.96, metalness: 0, side: THREE.DoubleSide });

/** A paper hat put down at (x, z): a crumpled band cut into points, pressed a little oval. */
function hat(x: number, z: number, turn: number, r: Randomizer): THREE.BufferGeometry {
  const [n, points] = [54, 9];
  const g = new THREE.CylinderGeometry(1, 1, 1, n, 3, true);
  const at = g.attributes.position;
  const bent = Math.floor(r.range(0, points));
  for (let i = 0; i < at.count; i++) {
    const a = ((i % (n + 1)) / n) * Math.PI * 2;
    const t = at.getY(i) + 0.5;
    const part = ((i % (n + 1)) / n) * points;
    const saw = 1 - Math.abs((part % 1) * 2 - 1);
    const out = 1.9 + 0.06 * sin(a * 21) + t * (Math.floor(part) === bent ? 0.7 * t : 0.12);
    at.setXYZ(i, cos(a) * out * 1.12, t * (0.65 + 0.75 * saw), sin(a) * out * 0.92);
  }
  g.computeVertexNormals();
  return rotateY(g, turn).translate(x, TABLE.top + 0.5, z).toNonIndexed();
}

let built: THREE.Group | null = null;

/** The room, built the first time. */
export function party(): THREE.Group {
  if (built) return built;
  const r = new Randomizer(SEED);
  const root = new THREE.Group();
  const { x: hx, y: hy, z: hz } = HALF;
  const top = hy * 2;
  const steel = roomSteel(SEED, 0x5c5a52);
  const [metal, boards, cushions]: THREE.BufferGeometry[][] = [[], [], []];

  // the office: tread plate, walls in the Navy's green under cream gone yellow
  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], deckPlate(SEED, 0x6e6c64), DECK_TILE));
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, top))), painted({ seed: SEED, upper: [150, 138, 108], lower: [62, 78, 66], under: [104, 100, 92], line: 20 / top, smoke: 0.35, damp: 0.4 })));
  root.add(new THREE.Mesh(cladUv(box(hx * 2, 4, hz * 2, 0, top + 2, 0), top), painted({ seed: SEED + 1, upper: [128, 118, 94], lower: [128, 118, 94], under: [90, 86, 80], line: 0, smoke: 0.6, damp: 0.5, ceiling: true })));
  const far: Wall = { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: top };
  const long: Wall = { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: top };
  const near: Wall = { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: top };
  const services = [...wallTrim(far), ...wallTrim(long), ...wallTrim(near), ...pipeRun(near, 5, [1.2, 0.7])];

  // the table: trestles pushed together under one length of white paper, hanging over all round
  const [middle, length] = [(TABLE.from + TABLE.to) / 2, TABLE.to - TABLE.from];
  for (const x of [TABLE.from + 4, middle, TABLE.to - 4]) for (const s of [-1, 1]) metal.push(tube(v(x, 0, TABLE.z + s * 7.4), v(x, TABLE.top - 1, TABLE.z + s * 6.4), 0.5));
  boards.push(box(length, 0.9, TABLE.half * 2, middle, TABLE.top - 0.5, TABLE.z));
  const creased = (x: number, z: number) => 0.12 + 0.05 * sin(x * 0.9) * sin(z * 0.8 + 1) + (Math.abs((x + 200) % 14) < 0.3 ? 0.1 : 0);
  root.add(new THREE.Mesh(drape(length + 0.6, TABLE.half * 2 + 0.6, creased, 0.3).translate(middle, TABLE.top, TABLE.z), paper(0xb8b2a2)));

  // twelve places: the guest's at this end, his own at the other, five on each side, every chair pushed in
  const places: (readonly [number, number, number])[] = [...PLACES.flatMap((x) => [[x, TABLE.z - 6, 0], [x, TABLE.z + 6, Math.PI]] as const), [TABLE.from + 3.4, TABLE.z, Math.PI / 2], [TABLE.to - 3.4, TABLE.z, -Math.PI / 2]];
  const [plates, cups, spoons]: THREE.BufferGeometry[][] = [[], [], []];
  const hats: THREE.BufferGeometry[][] = CREPE.map(() => []);
  places.forEach(([x, z, turn], k) => {
    // out from the table's middle at this place, and along its edge
    const [ox, oz] = [-sin(turn), -cos(turn)];
    if (k < places.length - 1) chair(x + ox * 7.4, z + oz * 7.4, turn + r.range(-0.06, 0.06), metal, boards, cushions);
    const [ax, az] = [oz, -ox];
    plates.push(lathe([[0, 0], [1.9, 0], [2.7, 0.3], [2.8, 0.42], [2.6, 0.36], [1.8, 0.14], [0, 0.14]]).translate(x, TABLE.top + 0.3, z));
    cups.push(lathe([[0, 0], [0.85, 0], [1.15, 2.3], [1.22, 2.35], [1.1, 2.3], [0.8, 0.15], [0, 0.15]], 20).translate(x + ax * 4.2 - ox * 2, TABLE.top + 0.3, z + az * 4.2 - oz * 2));
    spoons.push(spoon(x - ax * 3.7, TABLE.top + 0.3, z - az * 3.7, turn + r.range(-0.08, 0.08)));
    // his own hat is on his head
    if (k !== places.length - 2) hats[k % CREPE.length].push(hat(x, z, turn + r.range(-0.4, 0.4), r));
  });
  const ware = new THREE.MeshStandardMaterial({ color: 0x8f8b80, roughness: 0.5, metalness: 0 });
  root.add(new THREE.Mesh(joined(plates), ware), new THREE.Mesh(joined(cups), new THREE.MeshStandardMaterial({ color: 0xb7a184, roughness: 0.6, metalness: 0, side: THREE.DoubleSide })));
  root.add(new THREE.Mesh(joined(spoons), new THREE.MeshStandardMaterial({ color: 0x8a8880, metalness: 0.85, roughness: 0.42, side: THREE.DoubleSide })));
  hats.forEach((some, k) => root.add(new THREE.Mesh(joined(some), paper(CREPE[k]))));

  // the cake out of a tin, iced by hand, one candle on it
  root.add(new THREE.Mesh(lathe([[0, 0.4], [3.9, 0.4], [4.1, 0.55], [0, 0.6]], 36).translate(CAKE.x, TABLE.top, CAKE.z), ware));
  const icing = new THREE.LatheGeometry([[0, 0.6], [2.9, 0.6], [3, 0.8], [3, 1.6], [3, 2.4], [2.98, 2.9], [2.88, 3.2], [2.7, 3.38], [2.2, 3.44], [1.2, 3.42], [0, 3.45]].map(([r, h]) => new THREE.Vector2(r, h)), 64);
  const iced = icing.attributes.position;
  for (let i = 0; i < iced.count; i++) {
    const [x, y, z] = [iced.getX(i), iced.getY(i), iced.getZ(i)];
    const wave = 1 + 0.018 * sin(x * 3.1 + y * 2.3) * sin(z * 2.7 - y * 1.9);
    iced.setXYZ(i, x * wave, y + (y > 3 ? 0.09 * sin(x * 2.2 + z * 3.4) : 0), z * wave);
  }
  icing.computeVertexNormals();
  root.add(new THREE.Mesh(icing.translate(CAKE.x, TABLE.top, CAKE.z), new THREE.MeshStandardMaterial({ color: 0xa8997c, roughness: 0.6, metalness: 0 })));
  root.add(new THREE.Mesh(new THREE.CylinderGeometry(0.22, 0.24, 2.4, 12).translate(CAKE.x, TABLE.top + 4.6, CAKE.z), new THREE.MeshStandardMaterial({ color: 0x9c4a3a, roughness: 0.55, metalness: 0 })));
  const flame = new THREE.Mesh(new THREE.SphereGeometry(0.3, 14, 12).scale(1, 2.3, 1), glowing(0xffb040, 2.2));
  flame.position.set(CAKE.x, TABLE.top + 6.5, CAKE.z);
  root.add(flame);

  // the small present at the guest's place, in an old chart, tied with string
  const gift = v(TABLE.to - 5, TABLE.top + 1.2, TABLE.z - 6);
  root.add(new THREE.Mesh(rotateY(box(3.6, 1.7, 2.8, 0, 0, 0), 0.3).translate(gift.x, gift.y, gift.z), new THREE.MeshStandardMaterial({ color: 0x5f7280, roughness: 0.9, metalness: 0 })));
  root.add(new THREE.Mesh(joined([box(3.7, 1.8, 0.14, 0, 0, 0), box(0.14, 1.8, 2.9, 0, 0, 0), rotateY(new THREE.TorusGeometry(0.5, 0.08, 6, 16), 0.5).translate(0.45, 1.15, 0).toNonIndexed(), rotateY(new THREE.TorusGeometry(0.5, 0.08, 6, 16), -0.5).translate(-0.45, 1.15, 0).toNonIndexed()]).applyMatrix4(new THREE.Matrix4().makeTranslation(gift.x, gift.y, gift.z).multiply(new THREE.Matrix4().makeBasis(v(cos(0.3), 0, -sin(0.3)), v(0, 1, 0), v(sin(0.3), 0, cos(0.3))))), new THREE.MeshStandardMaterial({ color: 0x8a7a5a, roughness: 1, metalness: 0 })));

  // the bulbs on their cord along the wall and across to the lamp, two of them dead; pennants cut from what crepe was left
  const lit: THREE.BufferGeometry[][] = CREPE.map(() => []);
  const dead: THREE.BufferGeometry[] = [];
  const cord: THREE.BufferGeometry[] = [];
  const flags: THREE.BufferGeometry[][] = CREPE.map(() => []);
  let k = 0;
  for (const [from, to] of [[v(-62, 45, -hz + 3), v(-22, 46, -hz + 3)], [v(-22, 46, -hz + 3), v(20, 45, -hz + 3)], [v(20, 45, -hz + 3), v(62, 46, -hz + 3)], [v(-hx + 3, 45, -34), v(-hx + 3, 46, 34)]]) {
    const line = sagging(from, to, 5, 25);
    cord.push(...tubeRun(line, 0.16));
    for (let i = 2; i < line.length - 1; i += 3, k++) {
      const p = line[i];
      metal.push(new THREE.CylinderGeometry(0.4, 0.5, 0.9, 10).translate(p.x, p.y - 0.5, p.z).toNonIndexed());
      (k === 5 || k === 16 ? dead : lit[k % CREPE.length]).push(new THREE.SphereGeometry(0.6, 14, 10).scale(1, 1.35, 1).translate(p.x, p.y - 1.6, p.z).toNonIndexed());
      const q = line[i - 1];
      const along = p.clone().sub(q).setY(0).normalize();
      const flag = new THREE.BufferGeometry().setFromPoints([q.clone().addScaledVector(along, -1.4), q.clone().addScaledVector(along, 1.4), q.clone().add(v(0, -3.6 + r.range(-0.3, 0.3), 0))]);
      flag.setAttribute('uv', new THREE.Float32BufferAttribute([0, 1, 1, 1, 0.5, 0], 2));
      flag.computeVertexNormals();
      flags[(k + 2) % CREPE.length].push(flag);
    }
  }
  const halo = radialTexture([[0, 'rgba(255,255,255,1)'], [0.25, 'rgba(255,255,255,0.42)'], [0.6, 'rgba(255,255,255,0.1)'], [1, 'rgba(255,255,255,0)']]);
  const tones = [0xff5a30, 0xffb040, 0x5aa0ff, 0x70e070, 0xff70b0];
  lit.forEach((some, i) => {
    // a bulb of colored glass and the filament burning in it
    const glass = glowing(tones[i], 0.62);
    Object.assign(glass, { transparent: true, opacity: 0.6, depthWrite: false });
    root.add(new THREE.Mesh(joined(some), glass));
    const hot = new THREE.Color(tones[i]).lerp(new THREE.Color(0xfff0d0), 0.55);
    root.add(new THREE.Mesh(joined(some.map((bulb) => {
      bulb.computeBoundingBox();
      const { x, y, z } = bulb.boundingBox!.getCenter(new THREE.Vector3());
      return new THREE.SphereGeometry(0.3, 10, 8).scale(1, 1.3, 1).translate(x, y + 0.1, z).toNonIndexed();
    })), glowing(hot.getHex(), 2.2)));
    // and what each throws on the wall behind it
    const pools = some.map((bulb) => {
      bulb.computeBoundingBox();
      const { x, y, z } = bulb.boundingBox!.getCenter(new THREE.Vector3());
      const pool = new THREE.PlaneGeometry(15, 15);
      return x < -hx + 6 ? pool.applyMatrix4(FACING_X).translate(-hx + 0.25, y - 1, z) : pool.translate(x, y - 1, -hz + 0.25);
    });
    root.add(new THREE.Mesh(joined(pools), new THREE.MeshBasicMaterial({ map: halo, color: tones[i], blending: THREE.AdditiveBlending, transparent: true, opacity: 0.32, depthWrite: false })));
  });
  flags.forEach((some, i) => root.add(new THREE.Mesh(joined(some), paper(CREPE[i]))));
  root.add(new THREE.Mesh(joined(dead), new THREE.MeshStandardMaterial({ color: 0x3a3c40, roughness: 0.25, metalness: 0 })), laid(cord, paintedSteel(SEED + 2, 0x24221f), FURNITURE_TILE / 4));

  // on the long wall his guests, one photograph a year, all at this table, in frames of cable duct screwed to the ribs
  const prints: THREE.BufferGeometry[] = [];
  for (let year = 0; year < 14; year++) {
    const [x, y] = [-44 + (year % 7) * 11 + r.range(-0.3, 0.3), year < 7 ? 34.6 : 26.2];
    const tilt = r.range(-0.03, 0.03);
    const place = (g: THREE.BufferGeometry, out: number) => rotateZ(g, tilt).translate(x, y, -hz + out);
    const print = new THREE.PlaneGeometry(7.6, 5.7);
    const uv = print.getAttribute('uv');
    for (let i = 0; i < uv.count; i++) uv.setXY(i, ((year % SHEET.across) + uv.getX(i)) / SHEET.across, (SHEET.down - 1 - Math.floor(year / SHEET.across) + uv.getY(i)) / SHEET.down);
    prints.push(place(print, RIB_DEPTH + 0.5).toNonIndexed());
    services.push(...[box(8.6, 0.5, 0.7, 0, 3.1, 0), box(8.6, 0.5, 0.7, 0, -3.1, 0), box(0.5, 6.7, 0.7, 4.05, 0, 0), box(0.5, 6.7, 0.7, -4.05, 0, 0)].map((bar) => place(bar, RIB_DEPTH + 0.4)));
  }

  const photographs = new THREE.MeshStandardMaterial({ color: 0x2e2418, roughness: 0.55, metalness: 0 });
  hangPicture(photographs, '/assets/memories/guests.jpg');
  root.add(new THREE.Mesh(joined(prints), photographs));

  // his counter pushed back to the far wall, the logs of forty-one years on it, the berths' numbers over it on their hooks, one hook empty
  boards.push(box(9, 17, 46, -hx + 5.5, 8.5, 6), box(10.5, 1, 48, -hx + 6, 17.5, 6));
  const clutter = new Clutter();
  for (let i = 0; i < 9; i++) binder(clutter, v(-hx + 5 + r.range(-0.4, 0.4), 18, -12 + i * 2.3), Math.PI / 2, [0x4a5a4c, 0x5a4636, 0x3f4a56][i % 3], `LOG ${2543 + i * 5}`, SEED + i);
  fileStack(clutter, v(-hx + 6, 18, 20), 0.2, 5, SEED + 20);
  coatOnHook(clutter, v(46, 37, -hz), 0);
  clutter.build(root);
  services.push(onWall(far, 44, 1, 0.8, 6, 38, 0.4));
  for (let i = 0; i < 12; i++) {
    const z = -14 + i * 3.6;
    services.push(box(1.2, 0.3, 0.3, -hx + 1.2, 37.2, z));
    if (i < 11) metal.push(rotateX(new THREE.CylinderGeometry(1.1, 1.1, 0.2, 20), Math.PI / 2).applyMatrix4(FACING_X).translate(-hx + 1.5, 35.6, z).toNonIndexed());
  }
  const berth = new THREE.Mesh(new THREE.PlaneGeometry(26, 6.5).applyMatrix4(FACING_X).translate(-hx + 0.8, 43, 6), new THREE.MeshBasicMaterial({ map: signTexture('DOCK 2', '#4d91ff', [0, 1, 2, 3, 5]), transparent: true, toneMapped: false }));
  root.add(berth);

  const fixtures = new Fixtures();
  fixtures.cabinet(near, -40, 14, 14, 22);
  fixtures.box(near, 30, 28);
  fixtures.run(near, [[30, top - 4], [30, 28]]);
  fixtures.valve(near, 10, 8, 3);
  fixtures.door(near, -8, 2, 17, 38);
  fit(root, steel, [[fixtures, paintedSteel(SEED + 3, 0x4c5a50)]]);

  // the lamp over the table on its cord
  metal.push(tube(v(LAMP.x, LAMP.y + 2, LAMP.z), v(LAMP.x, top, LAMP.z), 0.14, 6));
  const shade = lampshade(5.4, 4);
  shade.position.copy(LAMP);
  root.add(shade, new THREE.Mesh(new THREE.SphereGeometry(1, 16, 12).translate(LAMP.x, LAMP.y - 0.9, LAMP.z), glowing(0xffc070, 2)));

  root.add(new THREE.Mesh(joined([...metal, ...services].map((part) => boxUv(part, 30))), steel), laid(boards, paintedSteel(SEED + 4, 0x5e5242), FURNITURE_TILE), new THREE.Mesh(joined(cushions), wool(SEED + 5, 0x4a5a5e, 0.2)));
  hangLamps(root, LAMPS, SPILLS);
  if (typeof matchMedia === 'undefined' || !matchMedia('(prefers-reduced-motion: reduce)').matches) {
    let time = 0;
    root.userData.animate = (dt: number) => {
      time += dt;
      const breath = 0.06 * sin(time * 5.3) * sin(time * 2.1);
      flame.scale.set(1 - breath, 1 + breath * 1.6, 1 - breath);
      flame.position.x = CAKE.x + 0.05 * sin(time * 1.7);
    };
  }
  built = placed(root, PARTY, SURFACES);
  return built;
}

/** A point of the office (in its frame, on its floor) in the world. */
export const inParty = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(PARTY);
