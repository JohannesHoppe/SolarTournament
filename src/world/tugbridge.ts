import * as THREE from 'three';
import { rotateX, rotateY, rotateZ, setFromAxisAngle, setFromEuler } from '../detthree';
import { paneGlass } from '../view/glass';
import { boxUv, screenTexture } from '../view/surfaces';
import { iceTug } from './barge';
import { macroUv, patchedPlating, PLATING_TILE } from './boneyard';
import { cladUv, type Paint, painted, sheetSteel } from './cladding';
import { box, casing, deckPlate, FURNITURE_TILE, joined, laid, pad, tube, tubeRun, type Wall } from './fittings';
import { fit, Fixtures } from './fixtures';
import type { Spill } from './lamps';

/**
 * The bridge of the lanes' ice tugs (world/barge, `iceTug`) as the films see it from outside and
 * from within (world/holdup, world/tanker): a box on the can's back over the bow, in a frame of its
 * own (the floor's middle at the origin, the bow towards +x).
 */

/** Its inner half size (units: 3.4 m long, 4.6 m wide, 2.6 m high). */
export const BRIDGE_ROOM = { x: 34, z: 46, high: 52 } as const;
/** Its window forward: half its width, its sill and its head over the floor (units). */
export const BRIDGE_WINDOW = { half: 40, sill: 14, head: 45 } as const;
/** Where its floor's middle stands on a tug whose bow points to +x, from the tug's middle (units): over the hoops of the crew's can, which stand 210 high. */
export const BRIDGE_ON_TUG = new THREE.Vector3(1555, 214, 0);
/** The console under the window: its top's middle (units), rising from whoever stands at it to the sill. */
const CONSOLE = { x: BRIDGE_ROOM.x - 9, y: 13, slope: 0.3 } as const;
/** The light of its screens on whoever stands before them, for a room to hang with its lamps. */
export const CONSOLE_GLOW: Spill = { at: [CONSOLE.x - 3, CONSOLE.y + 6, 0], color: 0x7fb4d8, level: 0.5, reach: 40 };

const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** The bridge: patched plating outside in `tint`, one room behind a wide window, its walls painted as `wall` says, the tug's name on its hull; its rails and frames of `steel`. */
export function tugBridge(steel: THREE.Material, { name, seed, tint, wall, tug }: { name: string; seed: number; tint: number; wall: Paint; tug: string }): THREE.Group {
  const root = new THREE.Group();
  const { x: hx, z: hz, high } = BRIDGE_ROOM;
  const { half, sill, head } = BRIDGE_WINDOW;
  // the wall with the window's hole in it, `out` before the room's own
  const front = (out: number, thick: number, wide: number, low: number, top: number) => [
    box(thick, sill - low, wide * 2, hx + out, (low + sill) / 2, 0),
    box(thick, top - head, wide * 2, hx + out, (head + top) / 2, 0),
    ...[-1, 1].map((side) => box(thick, head - sill, wide - half, hx + out, (sill + head) / 2, (side * (wide + half)) / 2)),
  ];
  const [ox, oz, top] = [hx + 4, hz + 6, high + 6];
  const shell = [...front(3, 3, oz, -10, top), box(3, top + 10, oz * 2, -ox, top / 2 - 5, 0), ...[-1, 1].map((side) => box(ox * 2 + 3, top + 10, 3, 0, top / 2 - 5, side * oz)), box(ox * 2 + 10, 4, oz * 2 + 6, 1, top + 1, 0), box(ox * 2, 14, oz * 2, 0, -13, 0)];
  root.add(new THREE.Mesh(macroUv(joined(shell.map((part) => boxUv(part, PLATING_TILE / 4))), 0.4), patchedPlating(name, { seed, tint, texts: [tug, 'BRIDGE', 'NO STEP'], even: 0.6 })));
  // the room
  const walls = [...front(0.5, 2, hz, 0, high), box(2, high, hz * 2, -hx - 1, high / 2, 0), ...[-1, 1].map((side) => box(hx * 2, high, 2, 0, high / 2, side * (hz + 1))), box(hx * 2, 2, hz * 2, 0, high + 1, 0)];
  root.add(new THREE.Mesh(joined(walls.map((part) => cladUv(part, high, hz))), painted(wall)));
  root.add(laid([box(hx * 2, 2, hz * 2, 0, -1, 0)], deckPlate(seed - 1, 0x77736a), 60));
  // the console under the window with its grab rail, its instruments towards whoever flies her
  const console = [rotateZ(box(16, 3, 76, 0, 0, 0), CONSOLE.slope).translate(CONSOLE.x, CONSOLE.y, 0), box(12, 12, 74, hx - 7, 6, 0)];
  root.add(laid(console, sheetSteel(seed + 2, 0x4a5358), FURNITURE_TILE), instruments(steel, seed, tug));
  // the lockers behind, their doors shut, and the services along the walls
  const [stowage, services] = [new Fixtures(), new Fixtures()];
  const wallOf = (along: 'x' | 'z', at: number, inward: 1 | -1, half: number): Wall => ({ along, at, inward, from: -half, to: half, height: high });
  const [back, left, right] = [wallOf('z', -hx, 1, hz), wallOf('x', -hz, 1, hx), wallOf('x', hz, -1, hx)];
  for (const [k, s] of [-36, -20, 28].entries()) {
    stowage.sheet.push(box(9, 38, 15, -hx + 4.5, 19, s));
    stowage.door({ ...back, at: -hx + 9 }, s, 2, 14, 35, k ? 1 : -1, 4);
    stowage.kick({ ...back, at: -hx + 9 }, s - 7.5, s + 7.5, 1.7);
  }
  services.cabinet(left, -12, 16, 14, 20);
  services.box(right, 6, 26);
  services.run(right, [[6, 28], [6, 40], [-26, 40]]);
  services.box(back, 6, 30);
  services.run(back, [[6, 32], [6, 41]]);
  fit(root, steel, [[stowage, sheetSteel(seed + 3, 0x6b4a34)], [services, sheetSteel(seed + 4, 0x5f686b)]]);
  root.add(chair(steel, seed));
  const metal = [
    ...tubeRun([v(hx - 15, 11, -34), v(hx - 17, 19, -34), v(hx - 17, 19, 34), v(hx - 15, 11, 34)], 0.6),
    ...[43, 46].flatMap((y, k) => tubeRun([v(-hx + 2, y, -hz), v(-hx + 2, y, hz), v(hx, y, hz - 2)], 0.9 - 0.3 * k)),
    ...[sill, head].map((y) => box(3, 2, half * 2 + 6, hx + 4.5, y, 0)),
    ...[-half, half].map((z) => box(3, head - sill + 4, 2, hx + 4.5, (sill + head) / 2, z)),
    box(3, 1.4, 20, 24, high - 0.6, -14),
  ];
  root.add(new THREE.Mesh(joined(metal.map((part) => boxUv(part, 30))), steel));
  root.add(new THREE.Mesh(box(2, 0.8, 18, 24, high - 1.8, -14), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffd9a6).multiplyScalar(1.7), toneMapped: false })));
  const pane = new THREE.Mesh(rotateY(new THREE.PlaneGeometry(half * 2, head - sill), Math.PI / 2).translate(hx + 3, (sill + head) / 2, 0), paneGlass({ color: 0x20262a, opacity: 0.08, reflection: 0.4, glint: 0.05 }));
  root.add(pane);
  return root;
}

/** What stands on the console: three screens tilted up at whoever flies her, rows of guarded switches between them, two levers in their slots, a few lamps. */
function instruments(steel: THREE.Material, seed: number, tug: string): THREE.Group {
  const root = new THREE.Group();
  root.position.set(CONSOLE.x, CONSOLE.y, 0);
  setFromEuler(root.quaternion, 0, 0, CONSOLE.slope);
  const [cases, metal, dark]: THREE.BufferGeometry[][] = [[], [], []];
  const screens: readonly (readonly [number, readonly string[], string])[] = [
    [-24, [tug, 'ICE    412 T', 'DRIVE    2 G', 'HEAT    61 %'], '#5f9fe0'],
    [0, ['GROUND', 'RIDE     5 M', 'SPEED   11 M', 'SLOPE    3 D'], '#58c090'],
    [24, ['LANE 4', 'NEXT  VALHALLA', 'TRAFFIC   0', 'ESCORT  NONE'], '#5f9fe0'],
  ];
  const tilt = (part: THREE.BufferGeometry, z: number) => rotateZ(part, -0.62).translate(1.5, 4.6, z);
  for (const [z, lines, tint] of screens) {
    cases.push(tilt(casing(1.6, 8.4, 12.6, 0.4), z));
    metal.push(tube(v(3, 1, z), v(2, 4.4, z), 0.8, 10));
    const glass = new THREE.PlaneGeometry(11, 6.9).applyMatrix4(new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1)).translate(-1.2, 0, 0);
    root.add(new THREE.Mesh(tilt(glass, z), new THREE.MeshBasicMaterial({ map: screenTexture(lines, tint), color: new THREE.Color().setScalar(0.8), toneMapped: false })));
  }
  // switches in rows between the screens, each between the two ribs that guard it
  for (const middle of [-12, 12]) {
    dark.push(box(7, 0.12, 9, -2.5, 1.55, middle));
    for (let row = 0; row < 3; row++) {
      for (let k = 0; k < 5; k++) {
        const [x, z] = [-4.8 + row * 2.3, middle + (k - 2) * 1.7];
        const up = (k * 7 + row * 5 + seed) % 3 ? 0.35 : -0.35;
        metal.push(rotateZ(new THREE.CylinderGeometry(0.16, 0.2, 1.3, 8), up).translate(x, 2.1, z).toNonIndexed(), box(1.5, 0.7, 0.14, x, 1.9, z - 0.62));
      }
    }
  }
  // the levers of the drive and of the hover field
  for (const [z, lean] of [[33, 0.35], [35.5, -0.1]] as const) {
    dark.push(box(8, 0.12, 0.8, -1, 1.55, z));
    metal.push(rotateZ(new THREE.CylinderGeometry(0.28, 0.28, 6, 10), lean).translate(-1, 4.2, z).toNonIndexed());
    cases.push(rotateX(new THREE.CapsuleGeometry(0.75, 1, 6, 14), Math.PI / 2).translate(-1 - lean * 3, 7.2, z).toNonIndexed());
  }
  root.add(laid(cases, sheetSteel(seed + 5, 0x23272a), FURNITURE_TILE), laid(dark, sheetSteel(seed + 6, 0x121415), FURNITURE_TILE), new THREE.Mesh(joined(metal.map((part) => boxUv(part, 30))), steel));
  return root;
}

/** The flyer's chair, bolted to the deck behind the console and turned aside: a worn seat and back on a column. */
function chair(steel: THREE.Material, seed: number): THREE.Group {
  const root = new THREE.Group();
  root.position.set(-10, 0, -15);
  setFromEuler(root.quaternion, 0, 0.7, 0);
  root.add(
    laid([pad(10, 2.2, 10, 0.9).translate(0, 9.4, 0), rotateZ(pad(2.2, 15, 9.4, 0.9), 0.14).translate(-5.4, 18.4, 0), pad(1.8, 4, 6, 0.8).translate(-7, 28.2, 0)], sheetSteel(seed + 7, 0x2c2a27), FURNITURE_TILE),
    new THREE.Mesh(joined([tube(v(0, 0, 0), v(0, 8.4, 0), 1.3, 16), new THREE.CylinderGeometry(4.4, 4.8, 0.8, 24).translate(0, 0.4, 0).toNonIndexed(), tube(v(-4.6, 8.8, 0), v(-7, 26.4, 0), 0.5), ...[-1, 1].flatMap((side) => tubeRun([v(-4.8, 14, side * 5.4), v(2.4, 14.4, side * 5.4), v(3.4, 13.2, side * 5.4), v(3.4, 9, side * 5)], 0.45))].map((part) => boxUv(part, 30))), steel),
  );
  return root;
}

/** An ice tug at `at` (the film's frame), its bow towards +x: it is built with it towards -x. */
export function tugAt(at: THREE.Vector3): THREE.Object3D {
  const tug = iceTug().root.clone();
  tug.position.copy(at);
  setFromAxisAngle(tug.quaternion, new THREE.Vector3(0, 1, 0), Math.PI);
  return tug;
}
