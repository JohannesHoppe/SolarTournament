import * as THREE from 'three';
import { exp, log2, pow } from '../detmath.ts';
import { celestial } from './celestial.ts';

/**
 * The real sky's stars (`public/assets/sky/stars.bin`, packed by tools/sky from what Wikidata
 * knows of them): how their table is read, how a star's magnitude and color index become its
 * brightness and color, and how they are packed. Shared by the tool that writes the file and the
 * game that reads it (see world/starmap).
 */

/**
 * A star in `stars.bin`, STAR_BYTES little-endian: its right ascension (uint16, a turn in 65 536
 * steps), its declination (uint16, -90° to +90° in 65 535 steps; both within 20″, far finer than
 * a pixel), its color (three bytes, linear, the brightest channel 255), and how bright it is
 * drawn (a byte, see starBrightnessCode). The brightest star first.
 */
export const STAR_BYTES = 8;

/** Pogson's ratio: a star one magnitude brighter sends 10^0.4 (about 2.512) times the light, five magnitudes a hundred times. */
export const POGSON = pow(10, 0.4);

/**
 * How bright a star is for its magnitude `v`, by Pogson's ratio: 1 at the sixth magnitude, the
 * limit of the eye under a dark sky. Sirius at -1.46 comes to about 960, a star of the first
 * magnitude 100, the faintest of them near 8 about 0.16. A screen shows no such range: where
 * a star is brighter than the screen's white, the sky draws the rest as glare (see world/starmap).
 */
export function magnitudeFlux(v: number): number {
  return pow(POGSON, 6 - v);
}

/** How much of a star's color the eye sees: the rest is white, since the eye takes the colors of stars paler than a camera does. */
const STAR_SATURATION = 0.75;

/** A star's color (linear, the brightest channel 1) for its color index B−V: its black body's (see blackBodyColor), as pale as the eye sees it. */
export function starColor(bv: number): [number, number, number] {
  const [r, g, b] = blackBodyColor(bvTemperature(bv));
  const pale = (c: number) => 1 - STAR_SATURATION + STAR_SATURATION * c;
  return [pale(r), pale(g), pale(b)];
}

/**
 * A star's brightness kept on a logarithmic scale in a byte, 16 steps to a doubling (some 0.05
 * magnitudes), from 1/64 (the magnitude 10.5) to about 980 (the magnitude -1.48, just past
 * Sirius's -1.46).
 */
export function starBrightnessCode(flux: number): number {
  return THREE.MathUtils.clamp(Math.round(16 * log2(flux * 64)), 0, 255);
}

/** The brightness a byte of starBrightnessCode stands for. */
export function starFlux(code: number): number {
  return pow(2, code / 16) / 64;
}

/**
 * The color index B−V of a star of a spectral class (its first letter), for the few stars whose
 * B−V is not known: the middle of each class's main sequence.
 */
const CLASS_BV: Record<string, number> = { O: -0.3, B: -0.15, A: 0.1, F: 0.4, G: 0.65, K: 1.1, M: 1.6, C: 2.5, S: 1.8, N: 2.5, R: 1.5 };

/** The color index B−V of a spectral type, from its class's first letter (0.65, the sun's, when there is none). */
export function spectralBV(type: string): number {
  return CLASS_BV[type.trim().replace(/^(sd|d|g|c|k|e)/, '')[0]?.toUpperCase() ?? ''] ?? 0.65;
}

/**
 * A star's surface temperature (kelvin) from its color index B−V, by Ballesteros's formula
 * (2012), which treats a star as a black body: about 10 000 K for Vega's 0, 5 800 K for the
 * sun's 0.65, 3 300 K for Betelgeuse's 1.85.
 */
export function bvTemperature(bv: number): number {
  return 4600 * (1 / (0.92 * bv + 1.7) + 1 / (0.92 * bv + 0.62));
}

/** The CIE 1931 color matching functions at a wavelength (nm), by the multi-lobe fit of Wyman, Sloan and Shirley (2013). */
export function colorMatching(nm: number): [number, number, number] {
  const lobe = (center: number, below: number, above: number) => {
    const t = (nm - center) * (nm < center ? below : above);
    return exp(-0.5 * t * t);
  };
  return [
    1.056 * lobe(599.8, 0.0264, 0.0323) + 0.362 * lobe(442.0, 0.0624, 0.0374) - 0.065 * lobe(501.1, 0.049, 0.0382),
    0.821 * lobe(568.8, 0.0213, 0.0247) + 0.286 * lobe(530.9, 0.0613, 0.0322),
    1.217 * lobe(437.0, 0.0845, 0.0278) + 0.681 * lobe(459.0, 0.0385, 0.0725),
  ];
}

/** Planck's second radiation constant c₂ = hc/k (m·K), to five figures (CODATA: 1.438 776 877 × 10⁻² exactly). */
export const SECOND_RADIATION = 0.014388;

/** CIE XYZ into linear sRGB (IEC 61966-2-1), by rows: red, green, blue. */
export const XYZ_TO_SRGB = [
  [3.2406, -1.5372, -0.4986],
  [-0.9689, 1.8758, 0.0415],
  [0.0557, -0.204, 1.057],
] as const;

/**
 * The color of a black body at `kelvin` as linear sRGB, the brightest channel 1: its spectrum
 * (Planck's law) seen through the eye's color matching functions, from 380 to 780 nm, taken into
 * sRGB's primaries (white D65 at about 6 500 K). A hot star is a pale blue, a cool one orange.
 */
export function blackBodyColor(kelvin: number): [number, number, number] {
  const xyz = [0, 0, 0];
  for (let nm = 380; nm <= 780; nm += 5) {
    const m = nm * 1e-9;
    // Planck's law, its constant factors dropped (the color is normalized)
    const radiance = 1 / (pow(m, 5) * (exp(SECOND_RADIATION / (m * kelvin)) - 1));
    const [x, y, z] = colorMatching(nm);
    xyz[0] += x * radiance;
    xyz[1] += y * radiance;
    xyz[2] += z * radiance;
  }
  const rgb = XYZ_TO_SRGB.map(([r, g, b]) => Math.max(0, r * xyz[0] + g * xyz[1] + b * xyz[2])) as [number, number, number];
  const peak = Math.max(...rgb);
  return [rgb[0] / peak, rgb[1] / peak, rgb[2] / peak];
}

/** A star as the game takes it: its place (right ascension and declination, degrees, J2000), its visual magnitude and its color index B−V. */
export interface TableStar {
  ra: number;
  dec: number;
  magnitude: number;
  bv: number;
}

/** The color indices stars have (the bluest near −0.35, a carbon star some 3): a difference outside them comes of two measurements that do not belong together. */
const BV_RANGE = [-0.4, 3.5];

/** How much fainter a star is in V than in the G band (Gaia's) and in the J band (near infrared), from its B−V: straight lines through the stars that have both, within some 0.15 magnitudes in G and 0.5 in J. */
const visualFromG = (g: number, bv: number) => g + 0.3 * bv;
const visualFromJ = (j: number, bv: number) => j + 1.75 * bv + 0.05;

/**
 * The stars of tools/sky/stars.csv (a header naming the fields, then one star a line), each field
 * found by its name. A star's color index is its B less its V, else the one given (which can
 * mean another pair of bands, so it comes second), else its spectral class's; its magnitude is its V, else reckoned from its G or its J.
 */
export function readStars(csv: string): TableStar[] {
  const [head, ...rows] = csv.trim().split('\n');
  const fields = head.split(',');
  const column = (name: string) => {
    const index = fields.indexOf(name);
    if (index < 0) throw new Error(`The table of stars has no field ${name}`);
    return index;
  };
  const [ra, dec, v, b, g, j, bv, type] = ['ra', 'dec', 'v', 'b', 'g', 'j', 'bv', 'type'].map(column);
  return rows.map((row) => {
    const cells = row.split(',');
    const value = (at: number) => (cells[at] === '' ? null : Number(cells[at]));
    const [visual, blue, gaia, near] = [v, b, g, j].map(value);
    const measured = blue !== null && visual !== null ? blue - visual : (value(bv) ?? NaN);
    const color = measured >= BV_RANGE[0] && measured <= BV_RANGE[1] ? measured : spectralBV(cells[type]);
    const magnitude = visual ?? (gaia !== null ? visualFromG(gaia, color) : near !== null ? visualFromJ(near, color) : null);
    if (magnitude === null) throw new Error(`A star has no magnitude: ${row}`);
    return { ra: Number(cells[ra]), dec: Number(cells[dec]), magnitude, bv: color };
  });
}

/** The stars packed as `stars.bin` holds them (see STAR_BYTES), the brightest first. */
export function packStars(table: readonly TableStar[]): Uint8Array {
  const stars = table.map((star) => ({ ...star, flux: magnitudeFlux(star.magnitude), color: starColor(star.bv) }));
  stars.sort((a, b) => b.flux - a.flux);
  const file = new DataView(new ArrayBuffer(stars.length * STAR_BYTES));
  stars.forEach((star, n) => {
    const at = n * STAR_BYTES;
    file.setUint16(at, Math.round((star.ra / 360) * 65536) % 65536, true);
    file.setUint16(at + 2, Math.round(((star.dec + 90) / 180) * 65535), true);
    star.color.forEach((c, k) => file.setUint8(at + 4 + k, Math.round(255 * c)));
    file.setUint8(at + 7, starBrightnessCode(star.flux));
  });
  return new Uint8Array(file.buffer);
}

/** The stars of `stars.bin`: per star its direction in the celestial frame (unit), color (linear, 0 to 1) and brightness (see magnitudeFlux). */
export interface StarList {
  count: number;
  directions: Float32Array;
  colors: Float32Array;
  fluxes: Float32Array;
}

export function decodeStars(buffer: ArrayBuffer): StarList {
  const view = new DataView(buffer);
  const count = Math.floor(buffer.byteLength / STAR_BYTES);
  const directions = new Float32Array(count * 3);
  const colors = new Float32Array(count * 3);
  const fluxes = new Float32Array(count);
  const direction = new THREE.Vector3();
  for (let i = 0; i < count; i++) {
    const at = i * STAR_BYTES;
    celestial((view.getUint16(at, true) / 65536) * 360, (view.getUint16(at + 2, true) / 65535) * 180 - 90, direction);
    directions.set([direction.x, direction.y, direction.z], i * 3);
    for (let c = 0; c < 3; c++) colors[i * 3 + c] = view.getUint8(at + 4 + c) / 255;
    fluxes[i] = starFlux(view.getUint8(at + 7));
  }
  return { count, directions, colors, fluxes };
}
