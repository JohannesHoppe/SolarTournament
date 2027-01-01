import * as THREE from 'three';
import { Randomizer } from '../random';
import { cos, hypot, sin } from '../detmath';
import { glintHeld } from '../view/skylight';
import { Noise } from './noise';

/**
 * What stands behind the ribs of a room people live and work in (Rask's office, Patience's
 * galley, the Gullet). A room's wall is no hull: it is lined with large sheets, painted by hand
 * in two colors, dark below where boots and crates knock against it and light above, and it
 * knows where its floor and its ceiling are. Dirt climbs from the floor, smoke yellows it from
 * the ceiling down, water runs down it from the pipes, hands grease it at hip height, and where
 * damp got behind the paint it blisters and peels to an older coat and to rusty steel. The
 * picture is as high as the room and WALL_RUN long, so nothing of it repeats up the wall. Rock
 * a room was cut into is hewn: its faces broken along the picks' blows, cracked, seeping. Each
 * is computed pixel by pixel from a seed, the same everywhere, and kept once made.
 */

/** A lining's map (px): along the wall and up it. */
export const CLAD_WIDTH = 1024;
export const CLAD_HEIGHT = 512;
/** How long a stretch of wall the map covers before it comes again (units, 7.2 m: six bays between the ribs of world/fittings). */
export const WALL_RUN = 144;

type Rgb = readonly [number, number, number];
/** A room's paint: above and below the line, where the line runs (a share of the height), the coat under it, how much smoke has yellowed it from above and how much damp has got behind it (0 to 1); `ceiling`: it lies overhead, where nothing runs down, knocks or leans against it and the smoke lies even. */
export interface Paint {
  seed: number;
  upper: Rgb;
  lower: Rgb;
  under: Rgb;
  line: number;
  smoke: number;
  damp: number;
  ceiling?: boolean;
}

/** A map's pixels, its first row at the floor: color (sRGB), roughness in green and metalness in blue, the surface's normal. */
export interface CladPixels {
  width: number;
  height: number;
  color: Uint8Array;
  orm: Uint8Array;
  normal: Uint8Array;
}

/** 0 at `from`, 1 at `to` (either way round), smooth between. */
export const smooth = (from: number, to: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - from) / (to - from)));
  return t * t * (3 - 2 * t);
};

/** The noise fields' grid: coarse, read between its points. */
const FIELD = [256, 128] as const;

/** A field of noise over a map, closed along the wall: `along` features round it, `up` over its height, read at a pixel's shares (u, v). */
function field(noise: Noise, along: number, up: number, octaves: number): (u: number, v: number) => number {
  const [w, h] = FIELD;
  const grid = new Float32Array(w * (h + 1));
  const radius = along / (Math.PI * 2);
  for (let i = 0; i < w; i++) {
    const a = (i / w) * Math.PI * 2;
    const [x, z] = [cos(a) * radius, sin(a) * radius];
    for (let j = 0; j <= h; j++) grid[j * w + i] = noise.fractal(x, (j / h) * up, z, octaves);
  }
  return (u, v) => {
    const [x, y] = [u * w, Math.min(h - 1e-4, Math.max(0, v * h))];
    const [i, j] = [Math.floor(x), Math.floor(y)];
    const [s, t] = [x - i, y - j];
    const [i0, i1] = [i % w, (i + 1) % w];
    const low = grid[j * w + i0] * (1 - s) + grid[j * w + i1] * s;
    return low * (1 - t) + (grid[(j + 1) * w + i0] * (1 - s) + grid[(j + 1) * w + i1] * s) * t;
  };
}

/** The same closed up the map as along it: its last eighth faded into the stretch before its foot. */
function closed(noise: Noise, along: number, octaves: number): (u: number, v: number) => number {
  const plain = field(noise, along, along * 1.125, octaves);
  return (u, v) => {
    const t = smooth(0.875, 1, v);
    return plain(u, (v + 0.125) / 1.125) * (1 - t) + (t ? plain(u, (v - 0.875) / 1.125) * t : 0);
  };
}

/** A map being painted: colors and roughness as numbers, heights in units of the relief. */
class Sheet {
  readonly color: Float32Array;
  readonly rough: Float32Array;
  readonly metal: Float32Array;
  readonly rise: Float32Array;
  constructor(readonly width: number, readonly height: number) {
    const n = width * height;
    this.color = new Float32Array(n * 3);
    this.rough = new Float32Array(n);
    this.metal = new Float32Array(n);
    this.rise = new Float32Array(n);
  }
  /** Every pixel, row by row: its index and its shares (u, v) of the map. */
  each(paint: (i: number, u: number, v: number) => void) {
    for (let y = 0; y < this.height; y++) for (let x = 0; x < this.width; x++) paint(y * this.width + x, (x + 0.5) / this.width, (y + 0.5) / this.height);
  }
  /** The pixel at (x, y), wrapping along the wall; -1 over or under it. */
  at(x: number, y: number) {
    const row = Math.floor(y);
    return row < 0 || row >= this.height ? -1 : row * this.width + (((Math.floor(x) % this.width) + this.width) % this.width);
  }
  /** Takes a pixel `share` of the way to `rgb` (and to `rough`, where given). */
  stain(i: number, rgb: Rgb, share: number, rough = -1) {
    if (i < 0) return;
    for (let c = 0; c < 3; c++) this.color[i * 3 + c] += (rgb[c] - this.color[i * 3 + c]) * share;
    if (rough >= 0) this.rough[i] += (rough - this.rough[i]) * share;
  }
  /** The finished map, its relief as normals of `slope`; `closed`: it wraps up the wall too. */
  finish(slope: number, closed = false): CladPixels {
    const { width, height } = this;
    const n = width * height;
    const out = { width, height, color: new Uint8Array(n * 4), orm: new Uint8Array(n * 4), normal: new Uint8Array(n * 4) };
    const row = (y: number) => (closed ? (y + height) % height : Math.min(height - 1, Math.max(0, y)));
    for (let y = 0; y < height; y++) {
      for (let x = 0; x < width; x++) {
        const i = y * width + x;
        const nx = -(this.rise[y * width + ((x + 1) % width)] - this.rise[y * width + ((x + width - 1) % width)]) * slope;
        const ny = -(this.rise[row(y + 1) * width + x] - this.rise[row(y - 1) * width + x]) * slope;
        const long = hypot(nx, ny, 1);
        const byte = (value: number) => Math.min(255, Math.max(0, Math.round(value)));
        out.color.set([byte(this.color[i * 3]), byte(this.color[i * 3 + 1]), byte(this.color[i * 3 + 2]), 255], i * 4);
        out.orm.set([255, byte(this.rough[i] * 255), byte(this.metal[i] * 255), 255], i * 4);
        out.normal.set([byte((nx / long / 2 + 0.5) * 255), byte((ny / long / 2 + 0.5) * 255), byte((1 / long / 2 + 0.5) * 255), 255], i * 4);
      }
    }
    return out;
  }
}

/** What dirt is made of (sRGB, 0..255). */
const GRIME: Rgb = [38, 32, 25];
const TAR: Rgb = [112, 78, 34];
const RUST: Rgb = [88, 60, 38];
const BARE: Rgb = [92, 88, 82];

/** A painted wall (see the module's head). */
export function wallPixels({ seed, upper, lower, under, line, smoke, damp, ceiling = false }: Paint, width = CLAD_WIDTH, height = CLAD_HEIGHT): CladPixels {
  // a height in units here would paint the whole wall in its lower color
  if (line > 1) throw new RangeError(`a wall's line is a share of its height, not ${line}`);
  const sheet = new Sheet(width, height);
  const r = new Randomizer(seed);
  const noise = new Noise(seed);
  const tone = field(noise, 5, 3, 3);
  const cloud = field(new Noise(seed + 1), 11, 6, 4);
  const peel = field(new Noise(seed + 2), 16, 8, 5);
  const fine = field(new Noise(seed + 3), 60, 30, 3);
  const scale = width / CLAD_WIDTH;
  for (let y = 0; y < height; y++) {
    const v = (y + 0.5) / height;
    for (let x = 0; x < width; x++) {
      const u = (x + 0.5) / width;
      const i = y * width + x;
      const grain = r.range(-1, 1);
      // painted by hand: the line between the colors wavers by a finger, a fine edge of the upper one shows
      const edge = line + 0.006 * cloud(u, 0.5);
      const paint = v < edge ? lower : upper;
      const shade = 1 + 0.13 * tone(u, v) + 0.012 * grain;
      for (let c = 0; c < 3; c++) sheet.color[i * 3 + c] = paint[c] * shade;
      sheet.rough[i] = (v < edge ? 0.5 : 0.62) + 0.14 * cloud(u, v) + 0.02 * grain;
      // the sheet a little dented, most below, the roller's stipple over it
      sheet.rise[i] = 3.5 * tone(u, v) * (v < line ? 1.6 : 1) + 0.05 * grain;
      // smoke and years from above, dirt from the floor
      sheet.stain(i, TAR, smoke * (ceiling ? 0.7 + 0.6 * cloud(u, v) : smooth(0.45, 1.05, v + 0.25 * cloud(u, v))) * 0.62, 0.45);
      sheet.stain(i, GRIME, (ceiling ? 0 : 0.85 * smooth(0.17, 0, v + 0.1 * cloud(u, v))) + 0.18 * smooth(0.05, 0.5, cloud(u, v)), 0.85);
      // where damp got behind it the paint is off: the old coat, and in its middle the steel
      const off = peel(u, v) + 0.22 * damp * (smooth(0.4, 0, v) + 0.4 * smooth(0.8, 1, v)) + 0.2 * fine(u, v) - (0.47 - 0.16 * damp);
      if (off > 0) {
        const deep = off > 0.07;
        const rusty = smooth(-0.1, 0.25, fine(u, v) + 0.3 * tone(u, v));
        for (let c = 0; c < 3; c++) sheet.color[i * 3 + c] = deep ? (BARE[c] + (RUST[c] - BARE[c]) * rusty) * (1 + 0.1 * grain) : under[c] * shade;
        sheet.rough[i] = deep ? 0.6 + 0.3 * rusty : 0.75;
        sheet.metal[i] = deep ? 0.3 * (1 - rusty) : 0;
        sheet.rise[i] -= deep ? 0.8 : 0.45;
      } else if (off > -0.012) {
        // its lip stands up, a dark line of dirt under it
        sheet.rise[i] += 0.5;
        sheet.stain(i, GRIME, 0.3);
      }
    }
  }
  // the sheets' butt joints: one along the wall over the line, one up it in every third bay, screwed down either side
  const joint = (x: number, y: number, down: boolean) => {
    for (let k = -2; k <= 2; k++) {
      const i = down ? sheet.at(x + k, y) : sheet.at(x, y + k);
      if (i < 0) continue;
      sheet.rise[i] -= k === 0 ? 1.6 : 0.4;
      if (Math.abs(k) < 2) sheet.stain(i, GRIME, k === 0 ? 0.75 : 0.25);
    }
  };
  const level = Math.round(height * 0.72);
  for (let x = 0; x < width; x++) joint(x, level, false);
  const ups = [width / 12, width * (7 / 12)];
  for (const x of ups) for (let y = 0; y < height; y++) joint(Math.round(x), y, true);
  const screw = (x: number, y: number) => {
    for (let dy = -3; dy <= 3; dy++)
      for (let dx = -3; dx <= 3; dx++) {
        const d = hypot(dx, dy);
        const i = sheet.at(x + dx, y + dy);
        if (d > 3.2 || i < 0) continue;
        sheet.rise[i] = d > 2.4 ? sheet.rise[i] - 0.5 : sheet.rise[i] + 0.7;
        sheet.stain(i, d > 2.4 ? GRIME : BARE, 0.6);
      }
  };
  for (let x = 12; x < width; x += width / 24) for (const off of [-9, 9]) screw(x, level + off);
  for (const x of ups) for (let y = 14; y < height; y += height / 9) for (const off of [-9, 9]) screw(x + off, y);
  if (ceiling) return sheet.finish(0.9);
  // water run down from the pipes and the joint, thinning out, rust in some of it
  for (let k = 0; k < 34; k++) {
    let x = r.range(0, width);
    const top = r.nextFloat() < 0.6 ? height - 1 : level - 2;
    const long = r.range(0.12, 0.75) * height;
    const wide = r.range(1, 5) * scale;
    const [run, strong] = [r.nextFloat() < 0.45 ? RUST : GRIME, r.range(0.18, 0.5)];
    for (let step = 0; step < long; step++) {
      x += r.range(-0.22, 0.22);
      const left = 1 - step / long;
      const half = Math.max(0.7, wide * (0.4 + 0.6 * left));
      for (let dx = -Math.ceil(half); dx <= half; dx++) sheet.stain(sheet.at(x + dx, top - step), run, strong * left * (1 - Math.abs(dx) / (half + 1)), 0.5);
    }
  }
  // what knocks against it below the line: dark skids along it, scrapes to the bare steel
  for (let k = 0; k < 60; k++) {
    const [x0, y0, long, lean] = [r.range(0, width), r.range(0.03, line + 0.08) * height, r.range(8, 110) * scale, r.range(-0.12, 0.12)];
    const bare = r.nextFloat() < 0.35;
    const strong = r.range(0.2, 0.65);
    for (let step = 0; step < long; step++) {
      const i = sheet.at(x0 + step, y0 + lean * step);
      sheet.stain(i, bare ? BARE : GRIME, strong, bare ? 0.45 : 0.8);
      if (bare && i >= 0) sheet.rise[i] -= 0.35;
    }
  }
  // the grease of hands, over the line where people hold on
  for (let k = 0; k < 26; k++) {
    const [x0, y0, size] = [r.range(0, width), r.range(line, line + 0.2) * height, r.range(5, 16) * scale];
    for (let dy = -size; dy <= size; dy++) for (let dx = -size; dx <= size; dx++) sheet.stain(sheet.at(x0 + dx, y0 + dy), GRIME, 0.16 * smooth(1, 0.2, hypot(dx, dy * 0.7) / size), 0.35);
  }
  return sheet.finish(0.9);
}

/** One tile of hewn rock (units, 3 m), its map (px). */
export const HEWN_TILE = 60;
export const HEWN_SIZE = 512;

/**
 * Broken stone: the unit square, closed every way, in `cells` by `cells` faces round scattered
 * points, each a flat face leaning its own way; at (u, v) the face's height, how far the point
 * lies from the face's edge (0 on it, in cells) and the face's own number (0 to 1).
 */
function brokenFaces(cells: number, seed: number) {
  const r = new Randomizer(seed);
  const points = Array.from({ length: cells * cells }, () => [r.nextFloat(), r.nextFloat(), r.range(-1, 1), r.range(-1, 1), r.nextFloat()] as const);
  const out = { height: 0, edge: 0, own: 0 };
  return (u: number, v: number) => {
    const [x, y] = [u * cells, v * cells];
    const [cx, cy] = [Math.floor(x), Math.floor(y)];
    let [first, second] = [Infinity, Infinity];
    for (let j = -1; j <= 1; j++) {
      for (let i = -1; i <= 1; i++) {
        const [px, py, tx, ty, own] = points[((((cy + j) % cells) + cells) % cells) * cells + ((((cx + i) % cells) + cells) % cells)];
        const [dx, dy] = [x - (cx + i + px), y - (cy + j + py)];
        // squarer than round: rock breaks along beds and joints
        const d = Math.max(Math.abs(dx) * 1.15, Math.abs(dy)) * 0.6 + 0.4 * Math.sqrt(dx * dx + dy * dy);
        if (d < first) {
          second = first;
          first = d;
          out.height = own + 0.55 * (tx * dx + ty * dy);
          out.own = own;
        } else if (d < second) second = d;
      }
    }
    out.edge = second - first;
    return out;
  };
}

/** `rise` (`size` px a side, wrapping every way) with its steps let down over some `reach` px to either side. */
function eased(rise: Float32Array, size: number, reach: number): Float32Array {
  let from = rise;
  for (const step of [1, size]) {
    const to = new Float32Array(from.length);
    for (let i = 0; i < from.length; i++) {
      const at = step === 1 ? i % size : Math.floor(i / size);
      const line = i - at * step;
      let sum = 0;
      for (let d = -reach; d <= reach; d++) sum += from[line + ((at + d + size) % size) * step] * (reach + 1 - Math.abs(d));
      to[i] = sum / ((reach + 1) * (reach + 1));
    }
    from = to;
  }
  return from;
}
/** How far a break's edge runs down to the face below it (px): over a single one, a low light would draw it as a black flight of stairs. */
const BREAK = 5;

/** Rock as picks and drills left it: dark, broken in slanting faces with smaller ones on them, the blows' grooves across it in patches, hairline cracks, damp in its hollows. Wraps every way. */
export function hewnPixels(seed: number, size = HEWN_SIZE): CladPixels {
  const sheet = new Sheet(size, size);
  const r = new Randomizer(seed);
  const broad = closed(new Noise(seed), 4, 4);
  const warp = closed(new Noise(seed + 1), 12, 4);
  const grit = closed(new Noise(seed + 2), 60, 3);
  const [large, small] = [brokenFaces(5, seed + 3), brokenFaces(15, seed + 4)];
  const faces = new Float32Array(size * size);
  sheet.each((i, u, v) => {
    const [b, w, g] = [broad(u, v), warp(u, v), grit(u, v)];
    // edges ragged, never ruled
    const [wu, wv] = [u + 0.05 * w + 0.008 * g, v + 0.05 * warp(v, u) - 0.008 * g];
    const face = large(wu, wv);
    const [high, own, rim] = [face.height, face.own, face.edge];
    const chip = small(wu, wv);
    faces[i] = 16 * high + 6.5 * chip.height;
    // a break shows as an edge the light catches, here and there as a dark seam: an outline round every face would be dried mud
    const crease = (0.6 * smooth(0.09, 0, rim) + 0.3 * smooth(0.12, 0, chip.edge)) * smooth(0.05, 0.55, w + 0.6 * b);
    const damp = smooth(0.5, 0.15, high + 0.5 * b);
    const lum = (74 + 16 * own + 12 * chip.own + 34 * b + 16 * w + 34 * g + r.range(-9, 9)) * (1 - 0.3 * damp) * (1 - 0.2 * crease);
    sheet.color.set([lum * 1.04, lum * 0.98, lum * 0.91], i * 3);
    sheet.rough[i] = 0.92 - 0.4 * damp;
    sheet.rise[i] = 6 * b + 2.2 * w + 2.6 * g - 1.1 * crease;
  });
  eased(faces, size, BREAK).forEach((height, i) => (sheet.rise[i] += height));
  const wrap = (x: number, y: number) => sheet.at(x, ((y % size) + size) % size);
  // the picks' blows: short parallel grooves, a patch of them wherever somebody stood
  for (let k = 0; k < 26; k++) {
    const [cx, cy, lean] = [r.range(0, size), r.range(0, size), r.range(-0.5, 0.5)];
    for (let j = 0; j < 9; j++) {
      const [x0, y0, long] = [cx + j * r.range(6, 10), cy + r.range(-9, 9), r.range(18, 46)];
      for (let s = 0; s < long; s++) {
        const deep = 1.6 * smooth(0, 0.3, s / long) * smooth(1, 0.7, s / long);
        for (let d = -1; d <= 1; d++) {
          const i = wrap(x0 + lean * s + d, y0 - s);
          sheet.rise[i] -= deep * (d ? 0.4 : 1);
          sheet.stain(i, [150, 142, 130], d ? 0.05 : 0.16);
        }
      }
    }
  }
  for (let k = 0; k < 5; k++) {
    let [x, y, a] = [r.range(0, size), r.range(0, size), r.range(0, Math.PI * 2)];
    const long = r.range(60, 260);
    for (let s = 0; s < long; s++) {
      // a hair at its ends and wider between, laid over the pixels it crosses by its share of each: a row of whole pixels would show as stairs
      const deep = Math.min(1, s / 25, (long - s) / 40) * (0.6 + 0.4 * sin(s * 0.13 + k));
      const [left, low] = [Math.floor(x), Math.floor(y)];
      for (let c = 0; c < 16; c++) {
        const [cx, cy] = [left - 1 + (c & 3), low - 1 + (c >> 2)];
        const share = deep * Math.max(0, 1 - hypot(x - cx, y - cy) / 1.9);
        const i = wrap(cx, cy);
        // each pixel is met by some four steps: together they make a dark hair, never a black cord
        sheet.rise[i] -= 0.2 * share;
        sheet.stain(i, [30, 27, 24], 0.09 * share);
      }
      a += r.range(-0.14, 0.14);
      x += cos(a);
      y += sin(a);
    }
  }
  return sheet.finish(0.5, true);
}

/** One tile of sheet steel's map (px). */
export const SHEET_SIZE = 512;

/**
 * Painted sheet steel as furniture and cabinets are made of: one coat over one sheet, no seam and
 * no rivet in it (a door's gap and a drawer's are built, see world/fixtures), dulled in clouds,
 * scratched, knocked down to the steel in small chips, a stain run dry on it here and there. Pale,
 * for its material to give it its paint. Wraps every way.
 */
export function sheetPixels(seed: number, size = SHEET_SIZE): CladPixels {
  const sheet = new Sheet(size, size);
  const r = new Randomizer(seed);
  const [tone, cloud, chips, fine] = [closed(new Noise(seed), 4, 3), closed(new Noise(seed + 1), 9, 4), closed(new Noise(seed + 2), 26, 4), closed(new Noise(seed + 3), 70, 2)];
  sheet.each((i, u, v) => {
    const dirt = smooth(-0.1, 0.6, cloud(u, v));
    const lum = 214 * (1 + 0.14 * tone(u, v)) * (1 - 0.2 * dirt) + r.range(-3, 3);
    sheet.color.set([lum, lum * (1 - 0.03 * dirt), lum * (1 - 0.09 * dirt)], i * 3);
    sheet.rough[i] = 0.56 + 0.16 * cloud(u, v) + 0.18 * dirt;
    sheet.rise[i] = 1.6 * tone(u, v) + 0.12 * fine(u, v);
    const off = chips(u, v) + 0.25 * fine(u, v) - 0.56;
    if (off > 0) {
      sheet.color.set([96, 88, 78], i * 3);
      sheet.rough[i] = 0.6;
      sheet.metal[i] = 0.4;
      sheet.rise[i] -= 0.5;
    }
  });
  const wrap = (x: number, y: number) => sheet.at(x, ((y % size) + size) % size);
  for (let k = 0; k < 90; k++) {
    const [x0, y0, a, long] = [r.range(0, size), r.range(0, size), r.range(-0.5, 0.5) + (k % 3 ? 0 : Math.PI / 2), r.range(8, 90)];
    const [dark, strong] = [r.nextFloat() < 0.5, r.range(0.12, 0.45)];
    const [c, s] = [cos(a), sin(a)];
    for (let step = 0; step < long; step++) sheet.stain(wrap(x0 + c * step, y0 + s * step), dark ? GRIME : [236, 232, 224], strong * (1 - step / long), dark ? 0.8 : 0.5);
  }
  return sheet.finish(0.8, true);
}

/** A map's data as a texture, wrapping along the wall, and up it where `tiled`. */
function texture(data: Uint8Array, { width, height }: CladPixels, srgb: boolean, tiled: boolean): THREE.DataTexture {
  const map = new THREE.DataTexture(data, width, height, THREE.RGBAFormat);
  map.wrapS = THREE.RepeatWrapping;
  map.wrapT = tiled ? THREE.RepeatWrapping : THREE.ClampToEdgeWrapping;
  map.magFilter = THREE.LinearFilter;
  map.minFilter = THREE.LinearMipmapLinearFilter;
  map.generateMipmaps = true;
  map.anisotropy = 8;
  if (srgb) map.colorSpace = THREE.SRGBColorSpace;
  map.needsUpdate = true;
  return map;
}

/** The most a lamp glints on a lining or a piece of furniture (linear): these are dull things, no lamp blinds from them. */
export const LAMP_GLINT = 0.5;
const materials = new Map<string, THREE.MeshStandardMaterial>();
function material(key: string, pixels: () => CladPixels, tiled: boolean, tint: number): THREE.MeshStandardMaterial {
  let made = materials.get(key);
  if (!made) {
    const p = pixels();
    const orm = texture(p.orm, p, false, tiled);
    made = glintHeld(new THREE.MeshStandardMaterial({ color: tint, map: texture(p.color, p, true, tiled), roughnessMap: orm, metalnessMap: orm, normalMap: texture(p.normal, p, false, tiled), roughness: 1, metalness: 1 }), LAMP_GLINT);
    materials.set(key, made);
  }
  return made;
}

/** A room's painted wall (see wallPixels), its picture as high as the wall (see cladUv). */
export const painted = (paint: Paint) => material(`wall:${paint.seed}`, () => wallPixels(paint), false, 0xffffff);
/** Hewn rock in `tint` (see hewnPixels), laid at HEWN_TILE. */
export const hewn = (seed: number, tint = 0xffffff) => material(`rock:${seed}:${tint}`, () => hewnPixels(seed), true, tint);

/** How many different sheets the furniture is cut from. */
const SHEETS = 3;
/** Painted sheet steel in `color` (see sheetPixels), from one of a few sheets by its `seed`, for furniture at FURNITURE_TILE. */
export const sheetSteel = (seed: number, color: number) => material(`sheet:${seed % SHEETS}:${color}`, () => sheetOf(seed % SHEETS), true, color);
const sheets = new Map<number, CladPixels>();
const sheetOf = (seed: number) => {
  let made = sheets.get(seed);
  if (!made) sheets.set(seed, (made = sheetPixels(7400 + seed)));
  return made;
};

/** Lays a wall's picture on its parts: along it from its own place in the room, up it from the floor (y 0) to `height`; what lies flat (a ceiling, in a paint of its own) along x and across the room, from -`side` to `side` in z. */
export function cladUv(part: THREE.BufferGeometry, height: number, side = 100): THREE.BufferGeometry {
  const { position, normal } = part.attributes;
  const uv = new Float32Array(position.count * 2);
  for (let i = 0; i < position.count; i++) {
    const [x, y, z] = [position.getX(i), position.getY(i), position.getZ(i)];
    const [nx, ny, nz] = [normal.getX(i), normal.getY(i), normal.getZ(i)];
    if (Math.abs(ny) > 0.7) uv.set([x / WALL_RUN, 0.5 + z / (2 * side)], i * 2);
    else uv.set([(Math.abs(nx) > Math.abs(nz) ? -Math.sign(nx) * z + 37 : Math.sign(nz) * x) / WALL_RUN, y / height], i * 2);
  }
  return part.setAttribute('uv', new THREE.BufferAttribute(uv, 2));
}

/** Turns a plane facing +z to face +x, -z or -x (a quarter, half or three quarters about y, no trigonometry). */
export const FACING = {
  x: new THREE.Matrix4().set(0, 0, 1, 0, 0, 1, 0, 0, -1, 0, 0, 0, 0, 0, 0, 1),
  '-z': new THREE.Matrix4().set(-1, 0, 0, 0, 0, 1, 0, 0, 0, 0, -1, 0, 0, 0, 0, 1),
  '-x': new THREE.Matrix4().set(0, 0, -1, 0, 0, 1, 0, 0, 1, 0, 0, 0, 0, 0, 0, 1),
  z: new THREE.Matrix4(),
} as const;

/**
 * A face of hewn rock, `length` by `height` (units), in the xy plane about its middle, facing +z:
 * broken into humps and hollows that lie behind that plane, `deep` at most (units), so it never
 * comes through what hangs on it; it reaches `deep` past its size all round, so two faces meet
 * in a corner without a gap.
 */
export function hewnFace(length: number, height: number, deep: number, seed: number, step = 3): THREE.BufferGeometry {
  const noise = new Noise(seed);
  const face = new THREE.PlaneGeometry(length + 2 * deep, height + 2 * deep, Math.ceil(length / step), Math.ceil(height / step));
  const at = face.attributes.position;
  for (let i = 0; i < at.count; i++) {
    const [x, y] = [at.getX(i), at.getY(i)];
    // broken faces: the noise cut into slanting steps
    const swell = 0.5 + 0.75 * noise.fractal(x / 34, y / 34, 0.3, 3);
    const level = Math.floor(swell * 5) / 5;
    at.setZ(i, -deep * Math.min(1, Math.max(0, level + (swell - level) * 0.6)));
  }
  face.computeVertexNormals();
  const uv = face.attributes.uv;
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / HEWN_TILE, at.getY(i) / HEWN_TILE);
  return face;
}
