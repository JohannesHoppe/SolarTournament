import * as THREE from 'three';
import { FURNITURE_TILE, laid, onWall, tube, type Wall } from './fittings';

/**
 * What makes a box of sheet steel a cupboard and a bare wall one somebody ran cables along:
 * doors with a gap round them, hinges, a latch and louvres; drawers with a pull and a label's
 * holder; a kick strip; and the services every room of a ship or a station carries on its
 * walls, ducts in flanged lengths, junction boxes with their conduits, a valve on a pipe, a
 * switch cabinet. Each is laid on a face, a wall of the room or a piece of furniture's front
 * (see fittings, Wall), gathered by what it is made of and built as one mesh a material (see fit).
 */
export class Fixtures {
  /** Sheet steel in the furniture's or the wall's paint; bare metal; the dark of gaps, slots and holes. */
  readonly sheet: THREE.BufferGeometry[] = [];
  readonly metal: THREE.BufferGeometry[] = [];
  readonly dark: THREE.BufferGeometry[] = [];

  /** A door of `w` by `h` with its middle at `s` along `face` and its foot at `y`: `hinge` the side it hangs on, `louvres` how many slots it breathes through. */
  door(face: Wall, s: number, y: number, w: number, h: number, hinge: 1 | -1 = 1, louvres = 0) {
    const middle = y + h / 2;
    this.dark.push(onWall(face, w, h, 0.1, s, middle, 0.05));
    this.sheet.push(onWall(face, w - 0.5, h - 0.5, 0.5, s, middle, 0.3));
    // pressed in along its edge, so the sheet does not drum: a second, smaller plate on it
    if (h > 8) this.sheet.push(onWall(face, w - 3, h - 3 - (louvres ? louvres * 0.9 + 1 : 0), 0.25, s, middle - (louvres ? louvres * 0.45 + 0.5 : 0), 0.65));
    for (let k = 0; k < louvres; k++) this.dark.push(onWall(face, w * 0.5, 0.3, 0.1, s, y + h - 2 - k * 0.9, 0.56));
    for (const at of h > 24 ? [0.12, 0.5, 0.88] : [0.15, 0.85]) this.metal.push(onWall(face, 0.7, 1.4, 0.8, s + hinge * (w / 2 - 0.1), y + h * at, 0.4));
    const latch = s - hinge * (w / 2 - 1.5);
    this.metal.push(onWall(face, 1.2, 3, 0.2, latch, middle, 0.85), onWall(face, 0.5, 2.4, 0.5, latch, middle, 1.4), onWall(face, 0.4, 0.4, 0.6, latch, middle + 1, 1.1), onWall(face, 0.4, 0.4, 0.6, latch, middle - 1, 1.1));
  }

  /** A drawer's front of `w` by `h`, its middle at `s`, its foot at `y`: a cup pull, over it the holder for a card. */
  drawer(face: Wall, s: number, y: number, w: number, h: number) {
    const middle = y + h / 2;
    this.dark.push(onWall(face, w, h, 0.1, s, middle, 0.05));
    this.sheet.push(onWall(face, w - 0.4, h - 0.4, 0.5, s, middle, 0.3));
    this.metal.push(onWall(face, 3, 0.3, 0.9, s, middle - 0.1, 0.9), onWall(face, 3, 0.7, 0.2, s, middle - 0.4, 1.3), onWall(face, 2.6, 1.3, 0.15, s, middle + h * 0.26, 0.6));
    this.dark.push(onWall(face, 2.2, 0.9, 0.05, s, middle + h * 0.26, 0.7));
  }

  /** The strip at a cupboard's foot from `from` to `to`, set back in the dark, scuffed by boots. */
  kick(face: Wall, from: number, to: number, high = 1.8) {
    this.dark.push(onWall(face, to - from, high, 0.3, (from + to) / 2, high / 2, 0.1));
  }

  /** A flat edge of steel round a top's front, `thick` high, its middle at `y`. */
  edge(face: Wall, from: number, to: number, y: number, thick: number) {
    this.metal.push(onWall(face, to - from, thick, 0.3, (from + to) / 2, y, 0.1));
  }

  /** A duct along a wall, `w` deep and `h` high, its middle at `y`, in lengths flanged and bolted together, a grille in every other one. */
  duct(wall: Wall, y: number, w: number, h: number) {
    this.sheet.push(onWall(wall, wall.to - wall.from, h, w, (wall.from + wall.to) / 2, y, 2 + w / 2));
    for (let s = wall.from + 15, k = 0; s < wall.to; s += 30, k++) {
      this.metal.push(onWall(wall, 0.9, h + 1, w + 1, s, y, 2 + w / 2));
      if (k % 2 || s + 25 > wall.to) continue;
      for (let j = 0; j < 5; j++) this.dark.push(onWall(wall, 11, 0.35, 0.1, s + 15, y - 2 + j, 2 + w + 0.02));
    }
  }

  /** A switch cabinet of `w` by `h` on a wall, its foot at `y`: its door ajar in its paint, a row of lamps and switches, its conduits up to the ceiling. */
  cabinet(wall: Wall, s: number, y: number, w: number, h: number, deep = 5) {
    this.sheet.push(onWall(wall, w, h, deep, s, y + h / 2, deep / 2));
    const face = { ...wall, at: wall.at + wall.inward * deep };
    this.door(face, s, y + 0.5, w - 1, h - 1, -1, 4);
    for (let k = 0; k < 3; k++) {
      const at = s + (k - 1) * w * 0.28;
      this.run(wall, [[at, y + h], [at, wall.height - 4]], 0.45);
    }
  }

  /** A junction box, its lid screwed on. */
  box(wall: Wall, s: number, y: number) {
    this.sheet.push(onWall(wall, 4, 4, 1.8, s, y, 0.9), onWall(wall, 3.4, 3.4, 0.3, s, y, 1.9));
    for (const [ds, dy] of [[-1.4, -1.4], [1.4, -1.4], [-1.4, 1.4], [1.4, 1.4]] as const) this.metal.push(onWall(wall, 0.4, 0.4, 0.2, s + ds, y + dy, 2.1));
  }

  /** A conduit of `radius` along a wall through `points` (along it, up it), a clip on every stretch. */
  run(wall: Wall, points: readonly (readonly [number, number])[], radius = 0.35) {
    const out = wall.at + wall.inward * (radius + 0.3);
    const place = ([s, y]: readonly [number, number]) => (wall.along === 'x' ? new THREE.Vector3(s, y, out) : new THREE.Vector3(out, y, s));
    for (let k = 1; k < points.length; k++) {
      const [a, b] = [points[k - 1], points[k]];
      this.metal.push(tube(place(a), place(b), radius, 7), new THREE.SphereGeometry(radius * 1.25, 8, 6).translate(...place(b).toArray()));
      const flat = Math.abs(a[1] - b[1]) < 0.1;
      this.metal.push(onWall(wall, flat ? 0.8 : radius * 5, flat ? radius * 5 : 0.8, 0.3, (a[0] + b[0]) / 2, (a[1] + b[1]) / 2, radius * 2 + 0.4));
    }
  }

  /** A valve's wheel standing `out` from a wall (units) at (s, y), on its stem. */
  valve(wall: Wall, s: number, y: number, out: number) {
    const wheel = new THREE.TorusGeometry(1.7, 0.28, 6, 18);
    const at = wall.at + wall.inward * out;
    if (wall.along === 'z') wheel.applyMatrix4(QUARTER);
    this.metal.push(wall.along === 'x' ? wheel.translate(s, y, at) : wheel.translate(at, y, s));
    this.metal.push(onWall(wall, 3.2, 0.35, 0.35, s, y, out), onWall(wall, 0.35, 3.2, 0.35, s, y, out), onWall(wall, 0.7, 0.7, 2.4, s, y, out - 1.2));
  }
}

/** Builds what each of `all` gathered: its sheet steel in the paint given with it, the bare metal and the dark of all of them as one mesh each. */
export function fit(root: THREE.Object3D, metal: THREE.Material, all: readonly (readonly [Fixtures, THREE.Material])[]) {
  const add = (parts: THREE.BufferGeometry[], material: THREE.Material) => parts.length && root.add(laid(parts, material, FURNITURE_TILE));
  for (const [{ sheet }, paint] of all) add(sheet, paint);
  add(all.flatMap(([one]) => one.metal), metal);
  add(all.flatMap(([one]) => one.dark), DARK);
}

/** The dark of a gap, a slot, a hole: no light gets in there. */
const DARK = new THREE.MeshStandardMaterial({ color: 0x070605, roughness: 0.95, metalness: 0 });
/** A quarter turn about y. */
const QUARTER = new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1);
