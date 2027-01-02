import * as THREE from 'three';
import { CentripetalCurve, setFromAxisAngle } from '../detthree';
import { cos, sin } from '../detmath';
import { Randomizer } from '../random';
import type { Surface } from '../view/contact';
import { boxUv, DECK_TILE, signTexture } from '../view/surfaces';
import { radialTexture, smokeTexture } from '../view/textures';
import { cladUv, painted } from './cladding';
import { ashtrays, bottles, cans, Clutter, empties, extinguisher, glasses, looseSheets, mop } from './clutter';
import { box, deckPlate, FACING_X, FURNITURE_TILE, joined, laid, onWall, paintedSteel, pipeRun, placed, roomSteel, roomWalls, sagging, tube, tubeRun, upholstery, type Wall, wallTrim } from './fittings';
import { fit, Fixtures } from './fixtures';
import { hangLamps, type Lamp, type Spill } from './lamps';
import { puddles } from './puddles';

/**
 * Warm Hands (docs/campaign/STORY.md, "Warm Hands"), the run-down red-light bar at the tug yards
 * over Ganymede, a scene in person nobody wins (see campaign/scenes): a low steel module lined
 * with buttoned vinyl, some of it torn off its wall, a short counter, two tables, a mirror ball
 * with gaps that wobbles on its hook and throws its spots round the walls, a curtain of beads
 * before the back rooms. Its neon sign has lost the W; the one under it shines without a flaw.
 * Each hostess hangs on a charging cable from a socket in the wall. Built in its own frame (the
 * floor's middle at the origin, y up, the signs towards -x), a room shut in the yards' ice.
 */

/** Where the bar lies: in the ice under the yards, out of every view. */
export const WARM_HANDS = new THREE.Vector3(24000, -14000, 0);
/** The room's inner half extents (units: 9.5 m long, 7 m wide, 2.7 m high). */
const HALF = new THREE.Vector3(95, 27, 70);
export const WARM_EYE = 34;
/** Where the clone stands, and the two hostesses before it. */
export const WARM_EYE_AT = new THREE.Vector3(54, 0, 6);
export const WARM_SPOTS = { velvet: new THREE.Vector3(3, 0, -28.6), satin: new THREE.Vector3(-4, 0, 22) } as const;
/** Where Velvet's body faces as she leans at the counter's end: along it, a little towards the guest; and how high its top is (m). */
export const WARM_ALONG = new THREE.Vector3(54, 0, -18);
export const WARM_COUNTER_TOP = 1;
/** The counter along the wall at -z (units), a stool before it, and the table where one sleeps. */
const COUNTER = { z: -46, from: -72, to: 10, deep: 14, high: 20 } as const;
export const WARM_STOOL = { x: -34, seat: 16.2, z: -29 } as const;
const TABLE = { x: -38, z: 46, top: 20.7 } as const;
export const WARM_SLEEPER = new THREE.Vector3(TABLE.x + 14, 14.7, TABLE.z + 4);
const SEED = 7390;
/** The mirror ball: beside the signs, never before them, over the sleeper's side. */
const BALL = { x: -30, y: 42, z: 44, radius: 6.5 } as const;

/** The light: one tired warm tube over the clone's side, so the hostesses' faces read, the sign's pink over everything behind them, and dark in the corners. */
const LAMPS: readonly Lamp[] = [
  { at: [30, 50, 4], aim: [0, 14, 6], color: 0xffb48a, level: 2.5, angle: 0.85, penumbra: 0.9, reach: 130, rank: 0, air: 3e-4, housing: { look: 'cage', off: 4 } },
  { at: [-30, 50, -40], aim: [-32, 0, -38], color: 0xff7a9a, level: 1.8, angle: 0.95, penumbra: 0.85, reach: 110, rank: 1, air: 3e-4, housing: { look: 'cage', off: 4 } },
  { at: [TABLE.x + 4, 50, TABLE.z], aim: [TABLE.x + 6, 0, TABLE.z], color: 0xffa070, level: 1.6, angle: 0.75, penumbra: 0.9, reach: 100, housing: { look: 'cage', off: 4 } },
  // by the way in, a bulkhead lamp behind dirty glass: the bare end of the room, never a black hole
  { at: [24, 50, 60], aim: [34, 0, 40], color: 0xff8a60, level: 1.2, angle: 1.05, penumbra: 0.95, reach: 110, housing: { look: 'cage', off: 4 } },
  // over the counter's end, on Velvet's face and the hand she leans on
  { at: [26, 50, -22], aim: [4, 22, -31], color: 0xffa488, level: 1.9, angle: 0.55, penumbra: 0.9, reach: 90, housing: { look: 'cage', off: 4 } },
  // the back door's, over the empties
  { at: [48, 50, -50], aim: [50, 12, -64], color: 0xff7a60, level: 0.9, angle: 1.05, penumbra: 0.95, reach: 100, housing: { look: 'cage', off: 4 } },
  // the can on the ball, whose light its mirrors throw round the walls
  { at: [BALL.x + 12.4, BALL.y + 7, BALL.z - 14], aim: [BALL.x, BALL.y, BALL.z], color: 0xffa8d0, level: 1.1, angle: 0.42, penumbra: 0.5, reach: 60, air: 2e-4, housing: { look: 'spot', off: 5 } },
];
const SPILLS: readonly Spill[] = [
  // the strip under the counter's rail: legs, stools and the cables across it stand out against the dark; far enough off the front that the vinyl takes it along the whole strip, never in a spot
  ...[-50, -28, -6].map((x): Spill => ({ at: [x, 13, COUNTER.z + 13], color: 0xff5aa8, level: 0.5, reach: 62 })),
  { at: [-84, 45, 6], color: 0xff3cac, level: 1.5, reach: 150 },
  { at: [-84, 32, 6], color: 0xff5a6a, level: 0.8, reach: 90 },
  { at: [-30, 16, -62], color: 0x8a5cff, level: 0.9, reach: 60 },
  // the sign's light on the mirror ball's near side
  { at: [-18, 44, 34], color: 0xffa0c8, level: 0.5, reach: 30 },
];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF.x, -HALF.z, HALF.x, HALF.z] },
  { y: COUNTER.high, rect: [COUNTER.from, COUNTER.z - 7, COUNTER.to, COUNTER.z + 9] },
  { y: TABLE.top, rect: [TABLE.x - 10, TABLE.z - 10, TABLE.x + 10, TABLE.z + 10] },
];

/** A panel of buttoned vinyl on a wall: cushions in a lattice of diamonds, drawn in to a button at every crossing. */
function buttoned(wall: Wall, from: number, to: number, low: number, high: number): { hide: THREE.BufferGeometry; buttons: THREE.BufferGeometry[] } {
  const [long, tall] = [to - from, high - low];
  const [across, up] = [Math.max(1, Math.round(long / 7)), Math.max(1, Math.round(tall / 9))];
  const sheet = new THREE.PlaneGeometry(long, tall, across * 8, up * 8);
  const at = sheet.attributes.position;
  const place = (s: number, y: number, d: number) => (wall.along === 'x' ? new THREE.Vector3(s, y, wall.at + wall.inward * d) : new THREE.Vector3(wall.at + wall.inward * d, y, s));
  const deep = (u: number, v: number) => {
    // the two families of the lattice's seams, the cushion full between them
    const [a, b] = [Math.abs(sin(Math.PI * (u + v))), Math.abs(sin(Math.PI * (u - v)))];
    const edge = Math.min(1, 9 * Math.min(u / across, 1 - u / across, v / up, 1 - v / up));
    return 0.5 + 1.5 * Math.sqrt(Math.min(a, b)) * Math.max(0, edge);
  };
  for (let i = 0; i < at.count; i++) {
    const [u, v] = [(at.getX(i) / long + 0.5) * across, (at.getY(i) / tall + 0.5) * up];
    at.setXYZ(i, ...place(from + (u / across) * long, low + (v / up) * tall, deep(u, v)).toArray());
  }
  // the plane faces +z: turned over where the wall looks the other way
  const flip = wall.along === 'x' ? wall.inward < 0 : wall.inward > 0;
  if (flip) {
    const index = sheet.index!;
    for (let i = 0; i < index.count; i += 3) {
      const b = index.getX(i + 1);
      index.setX(i + 1, index.getX(i + 2));
      index.setX(i + 2, b);
    }
  }
  sheet.computeVertexNormals();
  const buttons: THREE.BufferGeometry[] = [];
  for (let i = 1; i < across * 2; i++) for (let j = 1; j < up * 2; j++) if ((i + j) % 2 === 0) buttons.push(new THREE.SphereGeometry(0.42, 8, 6).translate(...place(from + (i / across / 2) * long, low + (j / up / 2) * tall, 0.75).toArray()).toNonIndexed());
  return { hide: sheet.toNonIndexed(), buttons };
}

/** A mirror's light on a wall: a square of it gone soft on the way, brightest in its middle. */
const spotTexture = () => radialTexture([[0, '#ffffff'], [0.3, '#d8d8d8'], [0.55, '#5a5a5a'], [1, '#000000']], 64);

const still = typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches;

/** The mirror ball on its bent hook, a fifth of its mirrors gone, and the spots it throws round the walls: turned and wobbling by `turn`. */
function mirrorBall(root: THREE.Group, r: Randomizer): (time: number) => void {
  const ball = new THREE.Group();
  ball.position.set(BALL.x, BALL.y, BALL.z);
  const mirrors: THREE.BufferGeometry[] = [];
  const facing: THREE.Vector3[] = [];
  const rows = 15;
  for (let row = 1; row < rows; row++) {
    const lat = Math.PI * (row / rows);
    const round = Math.max(4, Math.round(sin(lat) * 30));
    for (let k = 0; k < round; k++) {
      const a = ((k + 0.5 * (row % 2)) / round) * Math.PI * 2;
      const normal = new THREE.Vector3(sin(lat) * cos(a), cos(lat), sin(lat) * sin(a));
      // they went where hands and bottles reached it: in patches, mostly low on one side
      const patch = normal.dot(new THREE.Vector3(0.7, -0.5, 0.5)) > 0.72;
      if (r.nextFloat() < (patch ? 0.75 : 0.1)) continue;
      const tile = new THREE.PlaneGeometry(1.2, 1.2);
      // each glued on a little crooked, so each mirrors another bit of the room
      const crooked = new THREE.Vector3(normal.x + r.range(-0.12, 0.12), normal.y + r.range(-0.12, 0.12), normal.z + r.range(-0.12, 0.12)).normalize();
      tile.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 0, 1), crooked));
      mirrors.push(tile.translate(normal.x * BALL.radius, normal.y * BALL.radius, normal.z * BALL.radius).toNonIndexed());
      if (r.nextFloat() < 0.5) facing.push(normal);
    }
  }
  const core = new THREE.SphereGeometry(BALL.radius - 0.15, 28, 20).toNonIndexed();
  ball.add(
    new THREE.Mesh(joined(mirrors), new THREE.MeshStandardMaterial({ color: 0xd8dce4, metalness: 0.6, roughness: 0.3, envMapIntensity: 3, side: THREE.DoubleSide })),
    // under the lost ones the grey foam and the glue that held them
    laid([core], paintedSteel(SEED + 9, 0x3a3430), FURNITURE_TILE),
  );
  root.add(ball);
  const spots = new THREE.InstancedMesh(new THREE.PlaneGeometry(4.6, 4.6), new THREE.MeshBasicMaterial({ map: spotTexture(), color: 0xff9ad0, transparent: true, opacity: 0.2, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }), facing.length);
  spots.frustumCulled = false;
  root.add(spots);

  const [turn, sway] = [new THREE.Quaternion(), new THREE.Quaternion()];
  const [up, lean] = [new THREE.Vector3(0, 1, 0), new THREE.Vector3(0.6, 0, 0.8)];
  const beam = new THREE.Vector3(0.62, 0.35, -0.7).normalize();
  const [out, hit, wall] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3()];
  const [spin, size, matrix, forward] = [new THREE.Quaternion(), new THREE.Vector3(), new THREE.Matrix4(), new THREE.Vector3(0, 0, 1)];
  return (time) => {
    // it hangs beside its own middle, so it nods once a turn
    setFromAxisAngle(turn, up, time * 0.35);
    setFromAxisAngle(sway, lean, 0.09 + 0.05 * sin(time * 0.7));
    ball.quaternion.copy(sway).multiply(turn);
    facing.forEach((normal, k) => {
      out.copy(normal).applyQuaternion(ball.quaternion);
      const lit = out.dot(beam);
      size.setScalar(0);
      if (lit > 0.05) {
        out.multiplyScalar(2 * lit).sub(beam);
        // where the thrown light meets the room's box, just off its wall
        let far = Infinity;
        for (const axis of ['x', 'y', 'z'] as const) {
          const from = axis === 'y' ? BALL.y - HALF.y : BALL[axis];
          const reach = (HALF[axis] - 2.4 - Math.sign(out[axis]) * from) / Math.max(1e-4, Math.abs(out[axis]));
          if (reach < far) {
            far = reach;
            wall.set(0, 0, 0)[axis] = -Math.sign(out[axis]);
          }
        }
        hit.copy(out).multiplyScalar(far).add(ball.position);
        spin.setFromUnitVectors(forward, wall);
        size.setScalar(0.7 + far / 90);
      }
      spots.setMatrixAt(k, matrix.compose(hit, spin, size));
    });
    spots.instanceMatrix.needsUpdate = true;
  };
}

let built: THREE.Group | null = null;

/** The bar, built the first time. */
export function warmHands(): THREE.Group {
  if (built) return built;
  const { x: hx, y: hy, z: hz } = HALF;
  const root = new THREE.Group();
  const r = new Randomizer(SEED);
  const steel = roomSteel(SEED, 0x5a5450);
  const metal = (parts: THREE.BufferGeometry[]) => root.add(new THREE.Mesh(joined(parts.map((part) => boxUv(part, 40))), steel));
  const sign = (texture: THREE.Texture, width: number, height: number, y: number, z: number) => {
    // facing +x, off the wall
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(width, height).applyMatrix4(FACING_X).translate(-hx + 3.2, y, z), new THREE.MeshBasicMaterial({ map: texture, transparent: true, toneMapped: false }));
    root.add(mesh);
    return mesh;
  };

  // the shell: a deck of tread plate, painted steel walls and ceiling, all of it once plum
  root.add(laid([box(hx * 2, 4, hz * 2, 0, -2, 0)], deckPlate(SEED, 0x7a6460), DECK_TILE));
  const paint = painted({ seed: SEED, upper: [92, 48, 62], lower: [58, 26, 38], under: [104, 100, 92], line: 22 / (hy * 2), smoke: 0.9, damp: 0.7 });
  root.add(new THREE.Mesh(joined(roomWalls(HALF).map((part) => cladUv(part, hy * 2))), paint));
  root.add(new THREE.Mesh(cladUv(box(hx * 2, 4, hz * 2, 0, hy * 2 + 2, 0), hy * 2), painted({ seed: SEED + 1, upper: [52, 34, 42], lower: [52, 34, 42], under: [90, 86, 80], line: 0, smoke: 1, damp: 0.8, ceiling: true })));

  const back: Wall = { along: 'z', at: -hx, inward: 1, from: -hz, to: hz, height: hy * 2 };
  const bar: Wall = { along: 'x', at: -hz, inward: 1, from: -hx, to: hx, height: hy * 2 };
  const side: Wall = { along: 'x', at: hz, inward: -1, from: -hx, to: hx, height: hy * 2 };
  const door: Wall = { along: 'z', at: hx, inward: -1, from: -hz, to: hz, height: hy * 2 };
  metal([...[bar, side, door].flatMap(wallTrim), ...pipeRun(side, 5, [1.3, 0.8]), ...[-60, -10, 40].map((x) => box(4, 3, hz * 2, x, hy * 2 - 1.5, 0))]);

  // the vinyl between the ribs, up to a hand over the heads; three panels are torn off, one hangs by its foot
  const [hides, buttons]: THREE.BufferGeometry[][] = [[], []];
  const panel = (wall: Wall, from: number, to: number, high = 30) => {
    const { hide, buttons: some } = buttoned(wall, from, to, 3, high);
    hides.push(hide);
    buttons.push(...some);
  };
  for (const [wall, lost] of [[side, [2, 5]], [door, [1]], [bar, [0, 1, 2, 3, 6]]] as const) {
    let k = 0;
    for (let s = wall.from + 12; s + 24 <= wall.to - 10; s += 24, k++) if (!(lost as readonly number[]).includes(k)) panel(wall, s + 2.6, s + 21.4);
  }
  panel(back, -hz + 2, -34, 26);
  panel(back, -33, 34, 26);
  root.add(laid(hides, upholstery(SEED + 2, 0x6a1a34), FURNITURE_TILE / 2));
  metal(buttons);

  // the signs: the W dead, the second one new
  sign(signTexture('WARM HANDS', '#ff3cac', [0]), 74, 18.5, 43.5, 6);
  sign(signTexture('REAL GIRLS', '#ff5a6a'), 40, 10, 30.6, 6);

  // the way to the back rooms: a dark door's hole behind a curtain of beads, some strings short of beads;
  // each bead a little larger or smaller than the next, sitting where it slid to on its string
  const beads: THREE.BufferGeometry[] = [];
  const strings: THREE.BufferGeometry[] = [];
  const slid = new Randomizer(2590);
  root.add(new THREE.Mesh(box(0.6, 38, 24, -hx + 0.4, 19, 52), new THREE.MeshStandardMaterial({ color: 0x080506, roughness: 0.95, metalness: 0 })));
  metal([box(2.4, 2.4, 28, -hx + 2, 39, 52), box(2.4, 38, 2, -hx + 2, 19, 39), box(2.4, 38, 2, -hx + 2, 19, 65)]);
  for (let z = 41; z < 64; z += 1.5) {
    const length = r.nextFloat() < 0.2 ? r.range(8, 24) : r.range(32, 36);
    const hang = z + slid.range(-0.25, 0.25);
    strings.push(box(0.14, length + 0.8, 0.14, -hx + 3.4, 38.2 - length / 2, hang));
    for (let y = slid.range(0, 1); y < length; y += slid.range(1.15, 1.6)) beads.push(new THREE.SphereGeometry(slid.range(0.46, 0.62), 8, 6).translate(-hx + 3.4, 37.6 - y, hang).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(strings), new THREE.MeshStandardMaterial({ color: 0x3a2c2c, roughness: 0.9, metalness: 0 })));
  root.add(new THREE.Mesh(joined(beads), new THREE.MeshStandardMaterial({ color: 0x8a2a4a, roughness: 0.18, metalness: 0 })));

  // the counter, its front in the same vinyl, a till on it, a shelf of bottles behind
  const [long, middle] = [COUNTER.to - COUNTER.from, (COUNTER.to + COUNTER.from) / 2];
  const front: Wall = { along: 'x', at: COUNTER.z + COUNTER.deep / 2, inward: 1, from: COUNTER.from, to: COUNTER.to, height: COUNTER.high };
  root.add(laid([box(long, COUNTER.high - 1.6, COUNTER.deep, middle, (COUNTER.high - 1.6) / 2, COUNTER.z), box(long + 3, 1.6, COUNTER.deep + 4, middle, COUNTER.high - 0.8, COUNTER.z + 1)], paintedSteel(SEED + 3, 0x3c2a30), FURNITURE_TILE));
  const face = buttoned(front, COUNTER.from + 1, COUNTER.to - 1, 3, COUNTER.high - 2.4);
  root.add(laid([face.hide], upholstery(SEED + 4, 0x4a1428), FURNITURE_TILE / 2));
  metal([...face.buttons, onWall(front, long, 0.9, 0.5, middle, COUNTER.high - 1.2, 2.6), tube(new THREE.Vector3(COUNTER.from, 4, front.at + 4), new THREE.Vector3(WARM_SPOTS.velvet.x - 10, 4, front.at + 4), 0.8, 10)]);
  metal([22, 32].flatMap((y) => [box(56, 0.9, 7, -32, y, -hz + 4), box(56, 0.5, 0.5, -32, y + 3.6, -hz + 7.6), box(1, 5, 6, -58, y - 2.8, -hz + 3.4), box(1, 5, 6, -6, y - 2.8, -hz + 3.4)]));
  root.add(new THREE.Mesh(joined([22, 32].map((y) => box(54, 0.5, 0.6, -32, y - 0.8, -hz + 7.4))), new THREE.MeshBasicMaterial({ color: new THREE.Color(0.6, 0.42, 1).multiplyScalar(0.9), toneMapped: false })));
  // the strip of light under the rail, a length of it dead
  root.add(new THREE.Mesh(joined([[COUNTER.from + 2, -30], [-22, COUNTER.to - 2]].map(([a, b]) => box(b - a, 0.5, 0.5, (a + b) / 2, COUNTER.high - 2.6, front.at + 2.6))), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.3, 0.62).multiplyScalar(0.9), toneMapped: false })));
  // the stools and the tables
  const [legs, seats]: THREE.BufferGeometry[][] = [[], []];
  const post = (top: number, foot: number, high: number, x: number, y: number, z: number, sides = 24) => new THREE.CylinderGeometry(top, foot, high, sides).translate(x, y, z).toNonIndexed();
  const stool = (x: number, z: number, seat: number) => {
    legs.push(post(0.7, 0.9, seat - 2, x, (seat - 2) / 2, z, 14), post(3.2, 3.6, 0.8, x, 0.4, z), post(3.6, 3.4, 0.6, x, seat - 1.9, z));
    seats.push(new THREE.LatheGeometry([[0, 0], [3.7, 0], [4, 0.35], [4, 1], [3.7, 1.35], [2.4, 1.55], [0, 1.6]].map(([out, up]) => new THREE.Vector2(out, up)), 28).translate(x, seat - 1.6, z).toNonIndexed());
  };
  for (const x of [-58, WARM_STOOL.x, -10]) stool(x, WARM_STOOL.z, WARM_STOOL.seat);
  const tops: THREE.BufferGeometry[] = [];
  for (const [x, z] of [[TABLE.x, TABLE.z], [46, 48]] as const) {
    tops.push(post(10, 10, 1.4, x, TABLE.top - 0.7, z, 48), post(1.4, 3.5, 19.4, x, 9.7, z), post(6, 6, 0.6, x, 0.3, z, 40));
    for (const [dx, dz] of [[14, 4], [-12, -8]] as const) stool(x + dx, z + dz, 14.7);
  }
  metal(legs);
  root.add(laid(seats, upholstery(SEED + 5, 0x6a1a34), FURNITURE_TILE / 4), laid(tops, paintedSteel(SEED + 6, 0x4a3438), FURNITURE_TILE));

  // what keeps the hostesses going: a charging socket each in the back wall, its lamp, and the cable across the floor and up to the small of the back
  const cable: THREE.BufferGeometry[] = [];
  const worn: THREE.BufferGeometry[] = [];
  const lamps: THREE.BufferGeometry[] = [];
  for (const [k, spot] of [WARM_SPOTS.velvet, WARM_SPOTS.satin].entries()) {
    const z = k ? 28 : -24;
    const socket = new THREE.Vector3(-hx + 5, 11, z);
    metal([onWall(back, 7, 9, 3, z, 11, 3.4), onWall(back, 3.4, 3.4, 1.4, z, 11, 5.4)]);
    lamps.push(new THREE.SphereGeometry(0.5, 10, 8).translate(-hx + 5, 14, z + 2).toNonIndexed());
    const plug = new THREE.Vector3(spot.x - 3.6, 21, spot.z);
    const down = new THREE.Vector3(-hx + 14, 0.6, z + 3);
    const near = new THREE.Vector3(spot.x - 13, 0.6, spot.z + 2);
    const floor = new CentripetalCurve([down, new THREE.Vector3(-66, 0.6, z - 7), new THREE.Vector3(-46, 0.6, z + 6), new THREE.Vector3(-28, 0.6, (z + spot.z) / 2 - 4), near]).getPoints(48);
    cable.push(...tubeRun(sagging(socket, down, 3), 0.6, 8), ...tubeRun(floor, 0.6, 8));
    worn.push(...tubeRun(sagging(near, plug, 4), 0.6, 8), tube(plug, plug.clone().add(new THREE.Vector3(2, 0.2, 0)), 1.1, 12));
  }
  const rubber = paintedSteel(SEED + 7, 0xa8622a);
  // the end each one wears is part of her, nothing she stands in
  const plugged = laid(worn, rubber, FURNITURE_TILE / 4);
  plugged.userData.worn = true;
  root.add(laid(cable, rubber, FURNITURE_TILE / 4), plugged);
  const charging = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 1, 0.5).multiplyScalar(0.7), toneMapped: false });
  root.add(new THREE.Mesh(joined(lamps), charging));

  // services on the bare stretches, the floor sticky with what was spilt, and the night's leavings
  const services = new Fixtures();
  services.box(bar, 40, 34);
  services.run(bar, [[40, hy * 2 - 4], [40, 34], [62, 34], [62, 8]]);
  services.cabinet(side, 28, 14, 16, 22);
  services.box(side, -33, 24);
  services.run(side, [[-33, hy * 2 - 9], [-33, 24]]);
  fit(root, steel, [[services, paintedSteel(SEED + 8, 0x5a5048)]]);
  root.add(puddles([{ x: 24, z: 24, radius: 6 }, { x: -18, z: -20, radius: 5 }, { x: -54, z: 30, radius: 7 }, { x: 34, z: -34, radius: 8 }], 'water', () => 0, 0.05), puddles([{ x: -20, z: 8, radius: 4 }, { x: -62, z: -16, radius: 5 }], 'oil', () => 0, 0.05));
  const clutter = new Clutter();
  bottles(clutter, [
    ...Array.from({ length: 22 }, (_, k) => [-57 + 4.7 * (k % 11) + r.range(-0.8, 0.8), k < 11 ? 22.45 : 32.45, -hz + 4.4, false, k % 4] as const),
    [-44, COUNTER.high, COUNTER.z - 2, false, 1], [-4, COUNTER.high, COUNTER.z + 3, true, 0], [TABLE.x - 3, TABLE.top, TABLE.z + 6, false, 2], [TABLE.x - 6, TABLE.top, TABLE.z - 3, true, 1], [-8, 0, 52, true, 0], [20, 0, -26, true, 2], [48, TABLE.top, 44, false, 0],
  ]);
  glasses(clutter, [[-34, COUNTER.high, COUNTER.z + 5, false], [-52, COUNTER.high, COUNTER.z + 3, false], [-14, COUNTER.high, COUNTER.z + 1, false], [TABLE.x - 1, TABLE.top, TABLE.z - 6, false], [TABLE.x - 7, TABLE.top, TABLE.z + 2, false], [44, TABLE.top, 52, true]]);
  cans(clutter, [[-20, COUNTER.high, COUNTER.z + 4, false], [10, 0, 44, true], [-70, 0, 12, true], [50, TABLE.top, 50, false]]);
  ashtrays(clutter, [[-28, COUNTER.high, COUNTER.z + 4], [TABLE.x - 4, TABLE.top, TABLE.z - 1], [43, TABLE.top, 46]]);
  empties(clutter, new THREE.Vector3(24, 0, -58), 0.2, 1);
  empties(clutter, new THREE.Vector3(25, 5.5, -58), -0.1, 0);
  mop(clutter, new THREE.Vector3(44, 0, -62), 0.4);
  extinguisher(clutter, new THREE.Vector3(70, 0, -62), 0.5, true);
  looseSheets(clutter, new THREE.Vector3(-60, 0, 44), 10, 4, SEED);
  clutter.build(root);

  // the ball on its bent hook, and its chain
  metal([tube(new THREE.Vector3(BALL.x + 1.6, hy * 2 - 1, BALL.z), new THREE.Vector3(BALL.x, BALL.y + BALL.radius, BALL.z), 0.3, 8), post(1.4, 1.4, 1.4, BALL.x, BALL.y + BALL.radius + 0.2, BALL.z, 14)]);
  const turn = mirrorBall(root, r);
  turn(0);
  if (!still) {
    let time = 0;
    root.userData.animate = (dt: number) => turn((time += dt));
  }

  // smoke where it was breathed out, in the sign's light
  const smoke = smokeTexture();
  for (const [x, y, z, size, tint] of [[-50, 34, 0, 70, 0xff7ac0], [TABLE.x + 4, 30, TABLE.z, 50, 0xffa080], [-30, 33, -34, 50, 0xb08cff]] as const) {
    const puff = new THREE.Sprite(new THREE.SpriteMaterial({ map: smoke, color: tint, opacity: 0.16, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false }));
    puff.position.set(x, y, z);
    puff.scale.setScalar(size);
    root.add(puff);
  }

  hangLamps(root, LAMPS, SPILLS);
  built = placed(root, WARM_HANDS, SURFACES);
  return built;
}

/** A point of the bar (in its frame, on its floor) in the world. */
export const inWarmHands = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(WARM_HANDS);
