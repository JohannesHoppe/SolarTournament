import * as THREE from 'three';
import { cos, sin, tan } from '../detmath';
import { rotateX, rotateY, rotateZ } from '../detthree';
import type { Surface } from '../view/contact';
import { messagesTexture, portholeNightTexture, quiltTexture } from '../view/homespun';
import { glintHeld } from '../view/skylight';
import { DECK_TILE, industrialSurface, surfaced } from '../view/surfaces';
import { mattress } from './bedding';
import { drape, wool } from './clinic';
import { box, deckPlate, FURNITURE_TILE, joined, laid, pad, paintedSteel, sagging, tube, tubeRun, upholstery } from './fittings';
import { frostOver } from './hoarfrost';
import { hangLamps, type Lamp, type Spill } from './lamps';

/**
 * The Wren's cabin (docs/campaign/STORY.md, "Good night, Ma"), a scene in person ('wren', see
 * campaign/scenes): the inside of a small Rockborn prospector's ship, eleven years adrift. A round
 * can of 3.4 by 2.8 m, painted by hand and looked after by somebody who loved it, holed once by
 * something no bigger than a nut, and otherwise whole: his bunk made under a quilt of his
 * mother's patches, her jars washed and stood in a row, his mug in its ring, his tools in their
 * straps. Everything lies under frost. He lies back in his seat, turned to the answering machine at
 * his side, in his suit (the figure `toma`, tools/people/rocketbox.py), torn open over the heart,
 * its visor broken open on nothing but dark; nothing of him is seen.
 * One small lamp is lit, on the machine. Built in its own frame (the floor's middle at the
 * origin, y up, the bow towards -x) and set at WREN_CABIN in the world.
 */

/** Where the cabin hangs: far over the field of the place it is visited from, clear of everything in it. */
export const WREN_CABIN = new THREE.Vector3(0, 90000, 0);
const SEED = 9480;
/** The can (units): its radius, its axis over the floor, its half length. */
const RADIUS = 28;
const AXIS = 20;
const HALF = 34;
/** Half the floor's width: the chord the can cuts at its height. */
const FLOOR = Math.sqrt(RADIUS * RADIUS - AXIS * AXIS);
/** Where the clone stands, just in from the hatch, its head bent under the ribs (units), and where it looks first. */
export const WREN_DOOR = new THREE.Vector3(25, 0, -5);
export const WREN_EYE = 32;
/** His seat (its middle, turned towards the machine and the hatch), and the seat's height, on which his figure sits. */
export const WREN_SEAT = new THREE.Vector3(-9, 9.4, 0);
export const WREN_SEAT_FACING = 0.55;
/** The machine, on the shelf by his side, and the hole in the hull across from it. */
export const MACHINE = new THREE.Vector3(1, 15, 20.5);
const HOLE = new THREE.Vector3(-2, 27, -26.5);
const SCREEN = { y: 25, radius: 14.5 } as const;

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/**
 * The cabin's light: what sun there is out here comes through the frosted screen at the bow, cold
 * and flat, and through the hole, a thin bright finger on his chest; the machine's lamp is the
 * only warm thing in the room.
 */
const LAMPS: readonly Lamp[] = [
  { at: [-HALF + 2, 34, -7], aim: [6, 6, 4], color: 0xb4cdf0, level: 1.25, angle: 1.15, penumbra: 0.9, soft: 8, reach: 110, rank: 0 },
  { at: [HOLE.x + 1, HOLE.y + 1, HOLE.z + 2.6], aim: [WREN_SEAT.x + 3.5, 18.5, 4], color: 0xfff2dc, level: 2.4, angle: 0.13, penumbra: 0.35, reach: 60, rank: 1 },
];
const SPILLS: readonly Spill[] = [{ at: [MACHINE.x - 2, MACHINE.y + 6, MACHINE.z - 5.5], color: 0xff9a34, level: 1.2, reach: 46 }];
const SURFACES: readonly Surface[] = [
  { y: 0, rect: [-HALF, -FLOOR, HALF, FLOOR] },
  { y: MACHINE.y, rect: [-20, 15, 14, 25] },
];


let built: THREE.Group | null = null;

/** The can's skin from inside, its paint laid on along and round it. */
function skin(): THREE.BufferGeometry {
  const can = new THREE.CylinderGeometry(RADIUS, RADIUS, HALF * 2, 72, 24, true);
  const uv = can.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (uv.getX(i) * Math.PI * 2 * RADIUS) / FURNITURE_TILE, (uv.getY(i) * HALF * 2) / FURNITURE_TILE);
  return rotateZ(can, Math.PI / 2).translate(0, AXIS, 0);
}

/** How far the seat's back is let down (rad): he lies in it. */
const RECLINED = 0.44;
/** A seat of welded tube and old upholstery on a turned foot, facing +z at no turn, its cushion's top at the origin. */
function seat(): { frame: THREE.BufferGeometry[]; pads: THREE.BufferGeometry[] } {
  const pads = [pad(10.4, 2, 10, 0.9).translate(0, -1, 0.6), ...[0, 1, 2].map((k) => rotateX(pad(10.2 - k * 0.7, 4.7, 1.9, 0.85).translate(0, 3 + k * 4.8, 0), -RECLINED).translate(0, 0.6, -5.4)), rotateX(pad(6.4, 3.4, 1.8, 0.85).translate(0, 18.6, -0.4), -RECLINED).translate(0, 0.6, -5.4), ...[-1, 1].map((s) => pad(1.8, 1.1, 8.6, 0.5).translate(s * 6.6, 4.9, 0.8))];
  const frame = [
    tube(v(0, -9.4, 0), v(0, -2, 0), 1.5, 16),
    new THREE.CylinderGeometry(5, 5.6, 0.8, 28).translate(0, -9, 0).toNonIndexed(),
    ...[-1, 1].flatMap((s) => [tube(v(s * 6.6, 4.3, 4.4), v(s * 6.2, -2, 4), 0.4), tube(v(s * 6.6, 4.3, -3), v(s * 6.2, -2, -4), 0.4), tube(v(s * 4.6, -2, -5.6), v(s * 4.4, 17.6, -6.6 - 17.6 * tan(RECLINED)), 0.5)]),
  ];
  return { frame, pads };
}

/** The room, built the first time. */
export function wrenCabin(): THREE.Group {
  if (built) return built;
  const root = new THREE.Group();
  const steel = glintHeld(new THREE.MeshStandardMaterial({ ...surfaced(industrialSurface(SEED, ['WREN', 'OCCATOR 3']), 0.6), color: 0x6a645a }), 0.4);
  const cream = paintedSteel(SEED + 1, 0xb09c74);
  const rust = paintedSteel(SEED + 2, 0x7a3322);
  const [metal, creamy, rusty]: THREE.BufferGeometry[][] = [[], [], []];

  // the can, its floor, its hoops and stringers; both its ends
  const wall = cream.clone();
  wall.side = THREE.BackSide;
  root.add(new THREE.Mesh(skin(), wall));
  root.add(laid([box(HALF * 2, 2, FLOOR * 2, 0, -1, 0)], deckPlate(SEED, 0x7e766a), DECK_TILE));
  const hoop = (x: number, thick: number) => rotateY(new THREE.TorusGeometry(RADIUS - 0.4, thick, 8, 64), Math.PI / 2).translate(x, AXIS, 0).toNonIndexed();
  for (const x of [-30, -15, 0, 15, 30]) rusty.push(hoop(x, 0.9));
  for (const a of [0.55, 1.15, 2, 2.6]) metal.push(box(HALF * 2, 0.7, 0.7, 0, AXIS + sin(a) * (RADIUS - 0.7), cos(a) * (RADIUS - 0.7)));
  const end = (inner: number, x: number, turn: number) => rotateY(new THREE.RingGeometry(inner, RADIUS + 1, 64, 3), turn).toNonIndexed().translate(x, inner ? SCREEN.y : AXIS, 0);
  creamy.push(end(SCREEN.radius, -HALF, Math.PI / 2), end(0.01, HALF, -Math.PI / 2));
  // the hatch behind the clone's back
  rusty.push(rotateZ(new THREE.CylinderGeometry(15, 15, 1.4, 40), Math.PI / 2).translate(HALF - 0.5, 19, 0).toNonIndexed());
  metal.push(rotateY(new THREE.TorusGeometry(15.4, 0.9, 8, 48), Math.PI / 2).translate(HALF - 0.8, 19, 0).toNonIndexed());

  // the screen at the bow, frosted over but for its middle, in a frame of two crossed struts
  root.add(new THREE.Mesh(rotateY(new THREE.CircleGeometry(SCREEN.radius + 0.4, 56), Math.PI / 2).translate(-HALF - 0.4, SCREEN.y, 0), new THREE.MeshBasicMaterial({ map: portholeNightTexture(), toneMapped: false })));
  metal.push(rotateY(new THREE.TorusGeometry(SCREEN.radius + 0.4, 1.1, 10, 56), Math.PI / 2).translate(-HALF + 0.2, SCREEN.y, 0).toNonIndexed());
  metal.push(box(0.8, SCREEN.radius * 2, 0.9, -HALF + 0.3, SCREEN.y, -5.4), box(0.8, SCREEN.radius * 2, 0.9, -HALF + 0.3, SCREEN.y, 5.4));

  // the board under it: dead gauges, a row of switches, the stick; its wood-brown top worn by his hands
  const tilt = (g: THREE.BufferGeometry) => rotateZ(g, -0.5).translate(-HALF + 7, 12.2, 0);
  rusty.push(tilt(box(9, 1.4, 30, 0, 0, 0)), box(4, 12, 26, -HALF + 2.5, 6, 0));
  const dials: THREE.BufferGeometry[] = [];
  for (const [x, z, out] of [[-1.6, -11, 1.9], [-1.6, -6.4, 1.9], [-1.4, 0, 2.7], [-1.6, 6.4, 1.9], [-1.6, 11, 1.9]]) {
    dials.push(tilt(new THREE.CylinderGeometry(out, out, 0.2, 28).translate(x, 0.78, z)).toNonIndexed());
    metal.push(tilt(rotateX(new THREE.TorusGeometry(out + 0.1, 0.24, 8, 28), Math.PI / 2).translate(x, 0.85, z)).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(dials), new THREE.MeshStandardMaterial({ color: 0x0c0e10, roughness: 0.25, metalness: 0 })));
  for (let k = 0; k < 11; k++) metal.push(tilt(rotateX(new THREE.CylinderGeometry(0.16, 0.24, 1.3, 8), k % 3 ? 0.4 : -0.4).translate(2.7, 1.2, -10 + k * 2)).toNonIndexed());
  metal.push(tube(v(-HALF + 13, 0, -9), v(-HALF + 13.6, 12, -9), 0.45), new THREE.SphereGeometry(1.1, 16, 12).translate(-HALF + 13.6, 12.6, -9).toNonIndexed());

  // his seat, turned to the machine
  const { frame, pads } = seat();
  const place = (g: THREE.BufferGeometry) => rotateY(g, WREN_SEAT_FACING).translate(WREN_SEAT.x, WREN_SEAT.y, WREN_SEAT.z);
  metal.push(...frame.map(place));
  root.add(laid(pads.map(place), upholstery(SEED + 3, 0x4a3226), 14));

  // the shelf along that side, and on it the machine: a low desk unit of graphite plastic whose
  // slanted face carries a glass display, a flush speaker behind slots, three flat keys and one
  // lit one; its wire to a battery strapped below
  creamy.push(box(36, 1, 10, -3, MACHINE.y - 0.5, 20.5));
  for (const x of [-18, -3, 12]) metal.push(tube(v(x, 0, 17.5), v(x, MACHINE.y - 1, 16.5), 0.5));
  const { x: mx, y: my, z: mz } = MACHINE;
  // built facing +z, then turned to the room
  const turned = (g: THREE.BufferGeometry) => rotateY(g.index ? g.toNonIndexed() : g, Math.PI).translate(mx, my, mz);
  const side = new THREE.Shape([[-2.6, 0.3], [2.6, 0.3], [2.6, 1.3], [-1.5, 5.5], [-2.6, 5.5]].map(([out, up]) => new THREE.Vector2(out, up)));
  const shell = new THREE.ExtrudeGeometry(side, { depth: 12, bevelEnabled: true, bevelThickness: 0.25, bevelSize: 0.25, bevelOffset: -0.25, bevelSegments: 3 });
  // its outline runs across the shelf, its length along it
  shell.applyMatrix4(new THREE.Matrix4().set(0, 0, -1, 6, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1));
  root.add(laid([turned(shell)], paintedSteel(SEED + 4, 0x2c3034), 9));
  // the slanted face's own frame: along the machine, up the slope, out of it
  const slope = new THREE.Vector3(0, 4.2, -4.1).normalize();
  const face = new THREE.Matrix4().makeBasis(new THREE.Vector3(1, 0, 0), slope, new THREE.Vector3(0, -slope.z, slope.y)).setPosition(0, 3.4, 0.55);
  const onFace = (g: THREE.BufferGeometry, x: number, y: number, out: number) => turned(g.translate(x, y, out).applyMatrix4(face));
  const slab = (w: number, h: number, thick: number) => new THREE.ExtrudeGeometry(new THREE.Shape([[-w / 2, -h / 2], [w / 2, -h / 2], [w / 2, h / 2], [-w / 2, h / 2]].map(([x, y]) => new THREE.Vector2(x, y))), { depth: thick, bevelEnabled: true, bevelThickness: 0.05, bevelSize: 0.07, bevelOffset: -0.07, bevelSegments: 2 });
  root.add(new THREE.Mesh(onFace(new THREE.PlaneGeometry(5.4, 2.7), -2.6, 0.95, 0.09), new THREE.MeshBasicMaterial({ map: messagesTexture(), color: new THREE.Color(1.35, 1.35, 1.35) })));
  const dark: THREE.BufferGeometry[] = [onFace(slab(5.8, 3.1, 0.02), -2.6, 0.95, 0.02)];
  // the speaker's slots, long in the middle and short at the ends
  for (let k = 0; k < 9; k++) dark.push(onFace(new THREE.PlaneGeometry([1.6, 2.4, 2.9, 3.1, 3.2, 3.1, 2.9, 2.4, 1.6][k], 0.13), 3.1, 0.95 + (k - 4) * 0.33, 0.015));
  root.add(new THREE.Mesh(joined(dark), new THREE.MeshStandardMaterial({ color: 0x08090a, roughness: 0.35 })));
  const keys = [-4.7, -3.2, -1.7].map((x) => onFace(slab(1.2, 0.8, 0.12), x, -1.75, 0.02));
  root.add(new THREE.Mesh(joined([...keys, onFace(slab(1.9, 0.8, 0.12), 0.3, -1.75, 0.02)]), new THREE.MeshStandardMaterial({ color: 0x565b60, roughness: 0.8 })));
  // the lamp: a thin bar along the wide key
  const lit = new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.55, 0.14).multiplyScalar(2.2), toneMapped: false });
  root.add(new THREE.Mesh(onFace(new THREE.PlaneGeometry(1.4, 0.12), 0.3, -1.75, 0.2), lit));
  rusty.push(box(7, 5, 4.4, mx - 1, 2.6, 18.6));
  metal.push(box(7.4, 0.5, 4.8, mx - 1, 4, 18.6));
  const cable = [...tubeRun(sagging(v(mx - 3, 5.2, 18.6), v(mx - 5, my + 0.6, mz + 2), 1.5, 12), 0.17), ...tubeRun(sagging(v(mx + 1, 5.2, 18.6), v(mx - 4, my + 0.6, mz + 2), 2.2, 12), 0.17)];
  root.add(new THREE.Mesh(joined(cable), new THREE.MeshStandardMaterial({ color: 0x1a1816, roughness: 0.7 })));

  // his mug in its ring on the shelf's rail, her jars in a row above, washed, their lids on
  const lathe = (points: readonly (readonly [number, number])[], x: number, y: number, z: number, sides = 24) => new THREE.LatheGeometry(points.map(([r, h]) => new THREE.Vector2(r, h)), sides).translate(x, y, z).toNonIndexed();
  root.add(new THREE.Mesh(joined([lathe([[0, 0], [1.3, 0], [1.4, 0.3], [1.35, 2.7], [1.2, 2.7], [1.2, 0.5]], -11, MACHINE.y + 0.1, 19), rotateY(new THREE.TorusGeometry(0.8, 0.2, 8, 16), 0.6).translate(-12.4, MACHINE.y + 1.5, 19.8).toNonIndexed()]), new THREE.MeshStandardMaterial({ color: 0x8a5a44, roughness: 0.5 })));
  creamy.push(box(26, 0.6, 4.6, -4, 29.6, 24));
  metal.push(tube(v(-17, 31.6, 21.9), v(9, 31.6, 21.9), 0.18, 6));
  // the shelf's brackets: an arm under the board to the hull, a strut below it, the rail on its posts
  const hull = (y: number) => Math.sqrt((RADIUS - 0.2) * (RADIUS - 0.2) - (y - AXIS) * (y - AXIS));
  for (const x of [-14.5, 6.5]) metal.push(tube(v(x, 29.1, 22), v(x, 29.1, hull(29.1)), 0.28, 6), tube(v(x, 29.1, 22.6), v(x, 24.6, hull(24.6)), 0.24, 6), tube(v(x, 29.6, 21.9), v(x, 31.6, 21.9), 0.16, 6));
  const jars: THREE.BufferGeometry[] = [];
  for (const [k, x] of [-15, -11.6, -8.2, -4.8].entries()) {
    const high = [3.8, 3.1, 4.3, 3.4][k];
    jars.push(lathe([[0, 0], [1.3, 0], [1.35, 0.4], [1.3, high * 0.82], [1.05, high]], x, 30, 23.8, 20));
    metal.push(new THREE.CylinderGeometry(1.12, 1.12, 0.5, 20).translate(x, 30.2 + high, 23.8).toNonIndexed());
  }
  root.add(new THREE.Mesh(joined(jars), glintHeld(new THREE.MeshStandardMaterial({ color: 0x5a4028, roughness: 0.3, metalness: 0 }), 0.5)));

  // the bunk on the other side, made: her quilt pulled smooth, his cap on the pillow; a net over it with his spare things
  const bunk = { from: -27, to: 14, z: -19.5, w: 13, top: 10 } as const;
  const middle = (bunk.from + bunk.to) / 2;
  const long = bunk.to - bunk.from;
  creamy.push(box(long, 7, bunk.w, middle, 4, bunk.z), box(long, 2.4, 0.9, middle, bunk.top - 0.6, bunk.z + bunk.w / 2));
  const lying = (g: THREE.BufferGeometry) => rotateY(g, Math.PI / 2).translate(middle, bunk.top, bunk.z);
  root.add(new THREE.Mesh(joined([lying(mattress(bunk.w - 1.4, -long / 2 + 0.6, long / 2 - 0.6, SEED + 5)), rotateY(mattress(bunk.w - 4, -3.6, 3.6, SEED + 6), Math.PI / 2).translate(bunk.to - 6, bunk.top + 1.7, bunk.z)]), wool(SEED + 7, 0xa89c84, 0.1)));
  const quilt = new THREE.MeshStandardMaterial({ map: quiltTexture().clone(), roughness: 0.95, metalness: 0, side: THREE.DoubleSide });
  quilt.map!.repeat.setScalar(8 / 26);
  root.add(new THREE.Mesh(lying(drape(bunk.w - 1, long - 12, (x, z) => 0.3 + 0.12 * sin(x * 0.6 + z * 0.2), 0.7).translate(0, 0, -5.6)), quilt));

  // the hole: no bigger than a nut where it came in, its lips bent into the room; it went on through him
  const lips: THREE.BufferGeometry[] = [];
  const inward = v(0, AXIS - HOLE.y, -HOLE.z).normalize();
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * Math.PI * 2;
    const across = v(cos(a), 0, 0).addScaledVector(v(0, inward.z, -inward.y), sin(a));
    const root0 = HOLE.clone().addScaledVector(across, 0.95);
    const tip = HOLE.clone().addScaledVector(across, 0.62 + 0.16 * (k % 3)).addScaledVector(inward, 0.6 + 0.22 * (k % 2));
    const beside = v(-sin(a), 0, 0).addScaledVector(v(0, inward.z, -inward.y), cos(a)).multiplyScalar(0.36);
    lips.push(new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute([root0.clone().sub(beside), root0.clone().add(beside), tip].flatMap((p) => p.toArray()), 3)));
  }
  for (const lip of lips) {
    lip.computeVertexNormals();
    lip.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  }
  const bent = new THREE.MeshStandardMaterial({ color: 0x9a9690, roughness: 0.45, metalness: 0.8, side: THREE.DoubleSide });
  root.add(new THREE.Mesh(joined(lips), bent));
  const through = new THREE.Mesh(new THREE.CircleGeometry(0.62, 18), new THREE.MeshBasicMaterial({ color: new THREE.Color(1, 0.95, 0.86).multiplyScalar(1.15), toneMapped: false }));
  through.position.copy(HOLE).addScaledVector(inward, 0.25);
  through.quaternion.setFromUnitVectors(v(0, 0, 1), inward);
  root.add(through);

  // his tools in their straps over the bunk, each in its place
  const grips: THREE.BufferGeometry[] = [];
  const hung = (g: THREE.BufferGeometry, k: number) => g.translate(-24 + k * 3.2, 28, -25);
  const jaw = (open: number, size: number, y: number) => rotateZ(new THREE.TorusGeometry(size, size * 0.38, 8, 20, Math.PI * 2 - open), Math.PI / 2 + open / 2).translate(0, y, 0).toNonIndexed();
  for (const [k, size] of [[0, 0.85], [1, 0.65]]) metal.push(hung(pad(size * 0.75, 6 * size + 1, 0.3, 0.12).translate(0, -1, 0), k), hung(jaw(1.5, size, 3 * size + 0.4), k), hung(jaw(0, size * 0.8, -3 * size - 2.2), k));
  // a hammer, its head waisted; two screwdrivers; a handsaw's blade under its grip
  metal.push(hung(rotateZ(new THREE.LatheGeometry([[0, -1.5], [0.62, -1.5], [0.62, -0.9], [0.42, -0.6], [0.5, 0.4], [0.2, 1.5], [0, 1.5]].map(([r, h]) => new THREE.Vector2(r, h)), 16), Math.PI / 2).translate(0, 2.4, 0).toNonIndexed(), 2));
  grips.push(hung(new THREE.CylinderGeometry(0.26, 0.36, 6.6, 12).translate(0, -1, 0).toNonIndexed(), 2));
  for (const k of [3, 4]) {
    grips.push(hung(new THREE.LatheGeometry([[0, 0], [0.42, 0.1], [0.5, 0.8], [0.4, 1.9], [0.22, 2.2], [0, 2.2]].map(([r, h]) => new THREE.Vector2(r, h)), 8).toNonIndexed(), k));
    metal.push(hung(new THREE.CylinderGeometry(0.1, 0.1, 3 + k * 0.4, 8).translate(0, -1.5 - k * 0.2, 0).toNonIndexed(), k));
  }
  grips.push(hung(pad(1.6, 2, 0.5, 0.2).translate(0, 1.4, 0), 5));
  metal.push(hung(new THREE.CylinderGeometry(0.75, 0.4, 7, 2).scale(1, 1, 0.06).translate(0, -3, 0).toNonIndexed(), 5));
  root.add(laid(grips, upholstery(SEED + 8, 0x6e2c20), 6));
  rusty.push(box(20, 1, 0.5, -16, 27.4, -25.6));

  root.add(laid(metal, steel, 30), laid(creamy, cream, FURNITURE_TILE), laid(rusty, rust, FURNITURE_TILE));
  frostOver(root);

  hangLamps(root, LAMPS, SPILLS);
  root.userData.surfaces = SURFACES;
  root.position.copy(WREN_CABIN);
  root.updateMatrixWorld(true);
  built = root;
  return root;
}

/** A point of the cabin (in its frame, on its floor) in the world. */
export const inWren = (local: THREE.Vector3, out = new THREE.Vector3()) => out.copy(local).add(WREN_CABIN);
