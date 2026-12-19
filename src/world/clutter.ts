import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { rotateX, rotateY, rotateZ } from '../detthree';
import { cos, sin } from '../detmath';
import { boxUv } from '../view/surfaces';
import { calendarTexture, coffeeRingTexture, furTexture, paperTexture, spineTexture, stickyTexture, tagTexture } from '../view/paper';
import { sparkTexture } from '../view/textures';
import { paintedSteel, tube, upholstery } from './fittings';

/**
 * What lies about in the rooms people live and work in (the office, the galley, the Gullet): the
 * clutter of a used-up system, each thing at its true size in a surface of its own, worn. A room
 * collects its things into a Clutter, which joins all of them of one material into one mesh, so
 * a room's clutter costs a draw call for each material, however much of it lies about.
 *
 * Units: 5 cm; every builder takes the point its thing stands on (its foot, on the floor or a
 * surface) and a turn about y (rad, 0 its front towards +z).
 */

/** The materials the clutter is drawn in, made once. */
const PAINTS = {
  red: 0x8a2a22,
  olive: 0x59603f,
  grey: 0x6a6c68,
  white: 0xc8c4b8,
  blue: 0x3c5068,
  rust: 0x7a4a2c,
} as const;
type Paint = keyof typeof PAINTS;
const steel = (paint: Paint) => paintedSteel(9100 + Object.keys(PAINTS).indexOf(paint), PAINTS[paint]);
const looks = new Map<string, THREE.Material>();
const look = (key: string, make: () => THREE.Material) => {
  let material = looks.get(key);
  if (!material) looks.set(key, (material = make()));
  return material;
};
/** Paper takes the room's light as paper does: a little grey, never glowing white under a lamp. */
const printed = (key: string, map: () => THREE.Texture, extra: THREE.MeshStandardMaterialParameters = {}) => look(key, () => new THREE.MeshStandardMaterial({ map: map(), roughness: 0.92, metalness: 0, color: 0xb4b0a8, ...extra }));

/** Bottles of thick, scratched glass: green, brown and clear-grey, glossy. */
const GLASS = [0x2f5a32, 0x5a3418, 0x8a9294] as const;

/** Bottles (75 cl wine, 70 cl spirits) at `spots`, standing or knocked over, `shade` an index into GLASS. */
export function bottles(clutter: Clutter, spots: readonly (readonly [number, number, number, boolean, number])[]) {
  const shape = [[0, 0], [1.6, 0], [1.6, 3.6], [1.3, 4.4], [0.55, 5.2], [0.5, 6.4], [0.6, 6.6], [0, 6.6]].map(([r, h]) => new THREE.Vector2(r * 0.85, h));
  for (const [x, y, z, down, shade] of spots) {
    const bottle = new THREE.LatheGeometry(shape, 10);
    const placedBottle = down ? rotateZ(bottle, Math.PI / 2).translate(x + 3, y + 1.36, z) : bottle.translate(x, y, z);
    clutter.add(look(`glass:${shade}`, () => new THREE.MeshStandardMaterial({ color: GLASS[shade % GLASS.length], roughness: 0.15, metalness: 0.1, transparent: true, opacity: 0.85 })), [placedBottle], 0);
  }
}

/** A room's clutter, its things gathered by material and joined at the end into one mesh each. */
export class Clutter {
  private readonly parts = new Map<THREE.Material, THREE.BufferGeometry[]>();
  private readonly tiles = new Map<THREE.Material, number>();

  /** Puts `geometries` (in the room's frame) in `material`, its surface laid at `tile` units (0: their own texture coordinates). */
  add(material: THREE.Material, geometries: THREE.BufferGeometry[], tile = 20) {
    const list = this.parts.get(material) ?? [];
    list.push(...geometries.map((g) => (g.index ? g.toNonIndexed() : g)));
    this.parts.set(material, list);
    this.tiles.set(material, tile);
  }

  /** The things joined, a mesh for each material, added to `root`. */
  build(root: THREE.Object3D) {
    for (const [material, list] of this.parts) {
      const tile = this.tiles.get(material) ?? 20;
      const geometries = list.map((g) => {
        if (tile) return boxUv(g, tile);
        return g;
      });
      const mesh = new THREE.Mesh(mergeGeometries(geometries), material);
      mesh.name = 'clutter';
      root.add(mesh);
    }
  }
}

/** A box of size (w, h, d) standing on (x, y, z) at its foot's middle, turned by `turn` about y. */
const placed = (geometry: THREE.BufferGeometry, x: number, y: number, z: number, turn: number) => rotateY(geometry, turn).translate(x, y, z);
const block = (w: number, h: number, d: number, x = 0, y = 0, z = 0) => new THREE.BoxGeometry(w, h, d).translate(x, y + h / 2, z);

/** A lever-arch file (32 cm high, 8 cm thick, 28 deep) in `color`, its labelled spine towards +z. */
export function binder(clutter: Clutter, at: THREE.Vector3, turn: number, color: number, label: string, seed: number, lying = false) {
  const body = block(1.6, 6.4, 5.6, 0, 0, -0.1);
  const spine = new THREE.PlaneGeometry(1.6, 6.4).translate(0, 3.2, 2.71);
  const pose = (g: THREE.BufferGeometry) => placed(lying ? rotateZ(g, Math.PI / 2).translate(3.2, 0.8, 0) : g, at.x, at.y, at.z, turn);
  clutter.add(upholstery(9200 + seed, color), [pose(body)], 10);
  const material = printed(`spine:${label}:${seed}`, () => spineTexture(label, seed), { color });
  clutter.add(material, [pose(spine)], 0);
}

/** A computer's screen on its foot (50 cm across), its picture `screen` towards +z, sticky notes on its frame. */
export function monitor(clutter: Clutter, at: THREE.Vector3, turn: number, screen: THREE.Texture) {
  const frame = [block(10, 6.6, 0.9, 0, 1.6, 0), block(1.2, 1.6, 0.8, 0, 0, -0.2), block(4, 0.3, 3, 0, 0, -0.4)];
  clutter.add(steel('grey'), frame.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
  clutter.add(look(`screen:${screen.uuid}`, () => new THREE.MeshBasicMaterial({ map: screen, toneMapped: false })), [placed(new THREE.PlaneGeometry(9, 5.6).translate(0, 4.9, 0.46), at.x, at.y, at.z, turn)], 0);
  const notes: [string, number, number, number][] = [
    ['#e8d84a', 4.6, 7.6, 0.2],
    ['#e85a9a', -4.4, 7.2, -0.15],
    ['#e8d84a', 4.9, 3.2, 0.1],
  ];
  notes.forEach(([tint, x, y, tilt], k) => {
    const note = rotateZ(new THREE.PlaneGeometry(1.5, 1.5), tilt).translate(x, y, 0.5);
    clutter.add(printed(`sticky:${tint}:${k}`, () => stickyTexture(tint, 8200 + k)), [placed(note, at.x, at.y, at.z, turn)], 0);
  });
}

/** A stack of paper (A4) on a surface, a wrench lying across it to hold it down. */
export function paperStack(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const sheets = [block(4.2, 1.2, 6, 0, 0, 0), block(4.1, 0.4, 5.9, 0.15, 1.2, -0.1)].map((g) => placed(rotateY(g, 0.05), at.x, at.y, at.z, turn));
  clutter.add(printed('paper', paperTexture), sheets, 6);
  const wrench = [block(0.5, 0.25, 5, 0, 1.6, 0), new THREE.CylinderGeometry(0.75, 0.75, 0.3, 10).translate(0, 1.75, 2.6), new THREE.CylinderGeometry(0.6, 0.6, 0.3, 10).translate(0, 1.75, -2.6)];
  clutter.add(steel('grey'), wrench.map((g) => placed(rotateY(g, 0.6), at.x, at.y, at.z, turn)), 4);
}

/** A houseplant in its pot long dead: the soil dried, its stems bent over and brown leaves hanging. */
export function deadPlant(clutter: Clutter, at: THREE.Vector3) {
  const pot = new THREE.LatheGeometry([[0, 0], [1.6, 0], [2.1, 3.6], [2.3, 3.8], [0, 3.8]].map(([r, h]) => new THREE.Vector2(r, h)), 14).translate(at.x, at.y, at.z);
  clutter.add(steel('rust'), [pot], 6);
  const stems: THREE.BufferGeometry[] = [];
  for (let k = 0; k < 7; k++) {
    const a = (k / 7) * Math.PI * 2 + 0.4;
    const out = new THREE.Vector3(cos(a), 0, sin(a));
    const p0 = at.clone().setY(at.y + 3.6);
    const p1 = p0.clone().addScaledVector(out, 0.8).setY(p0.y + 4 + (k % 3));
    const p2 = p1.clone().addScaledVector(out, 2.2).setY(p1.y - 1.4);
    const p3 = p2.clone().addScaledVector(out, 1.1).setY(p2.y - 2.6);
    stems.push(tube(p0, p1, 0.12, 5), tube(p1, p2, 0.1, 5), tube(p2, p3, 0.08, 5));
    // a leaf hanging limp off the bend, curled
    stems.push(rotateX(new THREE.ConeGeometry(0.5, 2.2, 4), Math.PI).scale(1, 1, 0.25).translate(p3.x, p3.y - 0.6, p3.z));
  }
  clutter.add(upholstery(9301, 0x5a4428), stems, 4);
}

/** A worn coat hanging off a hook on a wall at `at` (the hook), the wall's face towards `facing` (+z turned by it). */
export function coatOnHook(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const hook = [block(0.4, 0.4, 1.4, 0, 0, 0.7)];
  clutter.add(steel('grey'), hook.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
  const coat = new THREE.LatheGeometry([[0.5, 0], [1.8, -1.2], [3.6, -4], [3.4, -12], [4, -21], [0.2, -21.2]].map(([r, h]) => new THREE.Vector2(r, h)), 12).scale(1, 1, 0.38).translate(0, 0, 1.6);
  const sleeves = [tube(new THREE.Vector3(-3.2, -3.5, 1.6), new THREE.Vector3(-3.8, -15, 1.9), 0.9, 8), tube(new THREE.Vector3(3.2, -3.5, 1.6), new THREE.Vector3(3.6, -15, 2), 0.9, 8)];
  clutter.add(upholstery(9302, 0x4a3a2a), [coat, ...sleeves].map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
}

/** The pin-up calendar of PrintMe Bodies (see view/paper), 60 by 90 cm, hanging on a wall at `at` (its middle), facing +z turned by `turn`. */
export function calendar(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const page = rotateY(new THREE.PlaneGeometry(12, 18), turn).translate(at.x, at.y, at.z);
  clutter.add(printed('calendar', calendarTexture, { alphaTest: 0.5, side: THREE.DoubleSide }), [page], 0);
  clutter.add(steel('grey'), [placed(rotateX(new THREE.CylinderGeometry(0.15, 0.15, 0.6, 6), Math.PI / 2).translate(0, 9.1, -0.2), at.x, at.y, at.z, turn)], 4);
}

/** A coffee ring left on a surface at `at`. */
export function coffeeRing(clutter: Clutter, at: THREE.Vector3) {
  clutter.add(printed('coffee', coffeeRingTexture, { transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 }), [rotateX(new THREE.PlaneGeometry(3, 3), -Math.PI / 2).translate(at.x, at.y + 0.02, at.z)], 0);
}

/** A crate of steel (`w` by `h` by `d`), its lid lying askew on it, spare parts showing under it. */
export function crate(clutter: Clutter, at: THREE.Vector3, turn: number, w: number, h: number, d: number, paint: Paint = 'olive') {
  clutter.add(steel(paint), [placed(block(w, h, d), at.x, at.y, at.z, turn), placed(rotateY(block(w * 1.02, 0.4, d * 1.02, 0, h, 0), 0.18).translate(0.8, 0, -0.5), at.x, at.y, at.z, turn)], 20);
}

/** A toolbox in chipped red on the floor or a bench, its handle up. */
export function toolbox(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const box = [block(9, 4, 4), block(9.2, 0.5, 4.2, 0, 4, 0), tube(new THREE.Vector3(-2.5, 4.5, 0), new THREE.Vector3(-2.5, 5.8, 0), 0.2, 5), tube(new THREE.Vector3(2.5, 4.5, 0), new THREE.Vector3(2.5, 5.8, 0), 0.2, 5), tube(new THREE.Vector3(-2.5, 5.8, 0), new THREE.Vector3(2.5, 5.8, 0), 0.25, 6)];
  clutter.add(steel('red'), box.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
}

/** A jerrycan (20 l: 35 by 47 by 16 cm), its three handles on top. */
export function jerrycan(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const can = [block(7, 9.4, 3.2), block(1, 1.2, 1, 2.6, 9.4, 0), ...[-1.6, 0, 1.6].map((x) => block(0.5, 1.6, 0.4, x - 0.6, 9.4, 0))];
  clutter.add(steel('olive'), can.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
}

/** A fire extinguisher (60 cm), its hose and nozzle; in a bracket on a wall where `mounted`, or lying dented and tagged where `broken`. */
export function extinguisher(clutter: Clutter, at: THREE.Vector3, turn: number, broken = false) {
  const body = new THREE.CylinderGeometry(1.6, 1.6, 10, 12).translate(0, 5, 0);
  if (broken) body.scale(1, 1, 0.82).translate(0, 0, 0.2);
  const parts = [body, new THREE.SphereGeometry(1.6, 12, 6, 0, Math.PI * 2, 0, Math.PI / 2).translate(0, 10, 0), block(0.7, 1.6, 0.7, 0, 10.8, 0), tube(new THREE.Vector3(0, 12, 0), new THREE.Vector3(0.8, 12.2, 1.8), 0.25, 5), tube(new THREE.Vector3(0.8, 12.2, 1.8), new THREE.Vector3(1.6, 4, 1.8), 0.28, 6)];
  const pose = (g: THREE.BufferGeometry) => placed(broken ? rotateZ(g, Math.PI / 2).translate(6, 1.6, 0) : g, at.x, at.y, at.z, turn);
  clutter.add(steel('red'), parts.map(pose), 8);
  if (broken) clutter.add(printed('tag', tagTexture, { side: THREE.DoubleSide }), [pose(new THREE.PlaneGeometry(1.4, 2.1).translate(-0.6, 10, 1.75))], 0);
  else clutter.add(steel('grey'), [placed(block(3.6, 0.6, 1, 0, 3, -1.9), at.x, at.y, at.z, turn), placed(block(3.6, 0.6, 1, 0, 7, -1.9), at.x, at.y, at.z, turn)], 4);
}

/** A first-aid kit (40 by 30 by 12 cm) with its cross: on a wall, or lying open on the floor, its contents spilled round it. */
export function firstAid(clutter: Clutter, at: THREE.Vector3, turn: number, open = false) {
  const box = open ? [block(8, 1.8, 6)] : [block(8, 6, 2.4)];
  clutter.add(steel('white'), box.map((g) => placed(g, at.x, at.y, at.z, turn)), 10);
  const cross = open ? [] : [block(2.6, 0.8, 0.2, 0, 2.6, 1.25), block(0.8, 2.6, 0.2, 0, 1.7, 1.25)];
  if (open) {
    // the lid fallen back, the bandages and the packs spilled
    clutter.add(steel('white'), [placed(rotateX(block(8, 0.4, 6), -0.35).translate(0, 0, -6), at.x, at.y, at.z, turn)], 10);
    cross.push(rotateX(block(2.6, 0.2, 0.8, 0, 0, -5.4), -0.35), rotateX(block(0.8, 0.2, 2.6, 0, 0, -5.4), -0.35));
    const spilled = [rotateZ(new THREE.CylinderGeometry(0.7, 0.7, 1.6, 10), Math.PI / 2).translate(6.5, 0.7, 1.5), rotateZ(new THREE.CylinderGeometry(0.6, 0.6, 1.4, 10), Math.PI / 2).translate(-5.5, 0.6, 4), block(2, 0.5, 1.4, 4, 0, 5), block(1.6, 0.4, 2.2, -2, 0, 6.5)];
    clutter.add(upholstery(9303, 0xe0dccc), spilled.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
  }
  clutter.add(steel('red'), cross.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
}

/** Drink cans (33 cl) at `spots`, standing or knocked over, in Victory Cola's red. */
export function cans(clutter: Clutter, spots: readonly (readonly [number, number, number, boolean])[]) {
  const list = spots.map(([x, y, z, down]) => {
    const can = new THREE.CylinderGeometry(0.33, 0.33, 2.3, 10);
    return down ? rotateZ(can, Math.PI / 2).translate(x, y + 0.33, z) : can.translate(x, y + 1.15, z);
  });
  clutter.add(steel('red'), list, 2);
}

/** A mop in its bucket, leaning against a wall. */
export function mop(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const bucket = new THREE.LatheGeometry([[0, 0], [2.2, 0], [2.7, 5.4], [2.9, 5.6], [0, 5.6]].map(([r, h]) => new THREE.Vector2(r, h)), 14);
  clutter.add(steel('blue'), [placed(bucket, at.x, at.y, at.z, turn)], 6);
  clutter.add(steel('grey'), [placed(tube(new THREE.Vector3(0, 1, 0), new THREE.Vector3(0, 27, -4), 0.25, 6), at.x, at.y, at.z, turn)], 6);
  const strands = Array.from({ length: 10 }, (_, k) => {
    const a = (k / 10) * Math.PI * 2;
    return tube(new THREE.Vector3(0, 2, 0), new THREE.Vector3(1.3 * cos(a), 0.6, 1.3 * sin(a)), 0.25, 4);
  });
  clutter.add(upholstery(9304, 0x8a8270), strands.map((g) => placed(g, at.x, at.y, at.z, turn)), 4);
}

/** Coils of cable lying on the floor, black rubber. */
export function cableCoils(clutter: Clutter, at: THREE.Vector3, count: number) {
  const coils = Array.from({ length: count }, (_, k) => rotateX(new THREE.TorusGeometry(3 - k * 0.25, 0.3, 5, 20), Math.PI / 2).translate(at.x + k * 0.3, at.y + 0.3 + k * 0.55, at.z - k * 0.2));
  clutter.add(upholstery(9305, 0x1e1e1e), coils, 6);
}

/**
 * A dead rat lying on its side, a little flattened: a body of 22 cm and a tail as long, its fur
 * drawn (see view/paper), pale feet curled, a pointed snout. Rare: one in a corner here and there.
 */
export function deadRat(clutter: Clutter, at: THREE.Vector3, turn: number) {
  const body = new THREE.LatheGeometry([[0, -2.4], [0.9, -2], [1.4, -0.8], [1.5, 0.4], [1.2, 1.4], [0.7, 2], [0.4, 2.5], [0, 2.8]].map(([r, h]) => new THREE.Vector2(r, h)), 12);
  // along z, rolled onto its side and sagging flat under its own weight
  const lying = (g: THREE.BufferGeometry) => placed(rotateZ(rotateX(g, Math.PI / 2), Math.PI / 2).scale(1, 0.72, 1).translate(0, 1.08, 0), at.x, at.y, at.z, turn);
  const ears = [new THREE.SphereGeometry(0.4, 6, 4).scale(1, 0.4, 1).translate(0.55, 2.0, -0.9), new THREE.SphereGeometry(0.4, 6, 4).scale(1, 0.4, 1).translate(-0.55, 2.0, -0.9)];
  clutter.add(look('fur', () => new THREE.MeshStandardMaterial({ map: furTexture(), roughness: 0.95, metalness: 0 })), [body, ...ears].map(lying), 0);
  // its tail in a slack curve along the floor, and its feet
  const tail: THREE.BufferGeometry[] = [];
  let last = new THREE.Vector3(0, 0.25, -2.3);
  for (let k = 1; k <= 6; k++) {
    const next = new THREE.Vector3(0.9 * sin(k * 0.6), 0.2, -2.3 - k * 0.8);
    tail.push(tube(last, next, 0.2 - k * 0.025, 5));
    last = next;
  }
  const feet = [[0.8, -1.2], [0.8, 1.2], [0.4, -0.9], [0.4, 1.4]].map(([y, z]) => block(0.25, 0.25, 0.5, -1, y, z));
  clutter.add(upholstery(9306, 0xb8907a), [...tail, ...feet].map((g) => placed(g, at.x, at.y, at.z, turn)), 2);
}

/**
 * A cable torn loose, dangling from the ceiling at `top` down to `bottom`, its bare end throwing a
 * spark now and then (a sprite, flashing at random intervals; never where motion is to be
 * reduced). Nobody minds it.
 */
export function sparkingCable(clutter: Clutter, root: THREE.Object3D, top: THREE.Vector3, bottom: THREE.Vector3) {
  const middle = top.clone().lerp(bottom, 0.5).add(new THREE.Vector3(1.2, 0, 0.8));
  clutter.add(upholstery(9305, 0x1e1e1e), [tube(top, middle, 0.3, 6), tube(middle, bottom, 0.3, 6)], 6);
  clutter.add(steel('rust'), [tube(bottom, bottom.clone().add(new THREE.Vector3(0.3, -0.8, 0.1)), 0.12, 4)], 2);
  const spark = new THREE.Sprite(new THREE.SpriteMaterial({ map: sparkTexture(), color: new THREE.Color(1, 0.8, 0.45).multiplyScalar(3), blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, transparent: true }));
  spark.position.copy(bottom).add(new THREE.Vector3(0.3, -0.9, 0.1));
  spark.scale.setScalar(3);
  spark.visible = false;
  // its bursts' times kept on the sprite itself, so a copy of the room sparks as well (see sparkClock)
  spark.userData.spark = { until: 0, next: 2, shown: 2 };
  root.add(spark);
}
/** How long a burst of sparks lasts (s). */
const SPARK_BURST = 0.15;

/**
 * An object that steps the sparks of the room it is added to while it is drawn: a mesh with
 * nothing to show, never culled, stepping before it is drawn every sprite of its parent that
 * sparks, by the clock, so a frame drawn in several passes sparks no faster: a burst of
 * SPARK_BURST seconds every few seconds, at random. Where motion is to be reduced, none.
 */
export function sparkClock(): THREE.Object3D {
  const clock = new SparkClock(new THREE.BufferGeometry(), new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
  clock.frustumCulled = false;
  return clock;
}

/** The clock as a class of its own, its step a method, so a copy of the room (`clone`) steps too. */
class SparkClock extends THREE.Mesh {
  override onBeforeRender() {
    if (typeof matchMedia !== 'undefined' && matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    const now = performance.now() / 1000;
    for (const part of this.parent?.children ?? []) {
      const burst = part.userData.spark as { until: number; next: number; shown: number } | undefined;
      if (!burst) continue;
      if (now > burst.next) {
        burst.until = now + SPARK_BURST * (0.5 + Math.random());
        burst.next = burst.until + 2 + Math.random() * 12;
        burst.shown = 0;
      }
      // a burst shows for its time, and for two frames at least however slowly they come
      if (now < burst.until || burst.shown < 2) {
        part.visible = true;
        part.scale.setScalar(2 + Math.random() * 3);
        burst.shown++;
      } else part.visible = false;
    }
  }
}
