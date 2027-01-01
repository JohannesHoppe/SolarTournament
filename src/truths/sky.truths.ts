import * as THREE from 'three';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { asin, atan2, cos, log10, sin } from '../detmath';
import { angleTo } from '../detthree';
import { celestial, cubeDirection, cubeTexel, ecliptic, fromGalactic, galactic, GALACTIC_POLE, OBLIQUITY } from '../world/celestial';
import {
  bvTemperature,
  colorMatching,
  decodeStars,
  magnitudeFlux,
  packStars,
  readStars,
  SECOND_RADIATION,
  spectralBV,
  starBrightnessCode,
  starFlux,
  XYZ_TO_SRGB,
  type TableStar,
} from '../world/starfile';
import { CLOUDS, COALSACK, faintStars, SMALL_SAGITTARIUS_CLOUD } from '../world/milkyway';
import {
  EUROPA_POLE,
  JUPITER_ORBIT,
  MERCURY_ORBIT,
  MERCURY_POLE,
  SATURN_ORBIT,
  SATURN_POLE,
  skyTurn,
  sunLatitude,
  sunLongitude,
  type Ground,
  type Orbit,
  type Pole,
} from '../world/starmap';
import { SUN_DIRECTION } from '../world/space';
import { CALORIS_GROUND } from '../world/mercury';
import { CRACK_GROUND } from '../world/crack';
import { PLACES, TOURNAMENT_ARENAS } from '../world/arenas';
import { type Body, MOONS, polar, positionOf } from '../campaign/orrery';
import { ALL, type Truth } from './truth';

/** Where a world stands on the star map, as Horizons would write it. */
const standing = (variant: string) => {
  const { longitude, distance } = polar(positionOf(variant.toLowerCase() as Body));
  return `${longitude.toFixed(1)}°, ${distance.toFixed(2)} AU`;
};

const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;
const angle = (a: THREE.Vector3, b: THREE.Vector3) => angleTo(a, b) / DEG;

/**
 * A few rows of tools/sky/stars.csv: Sirius, a star without V but with G, one with neither, one
 * without B, two whose B and V do not belong together and the fastest proper motion.
 */
const SAMPLE_ROWS: Record<string, string>[] = [
  { hr: '2491', ra: '101.2872', dec: '-16.7161', v: '-1.46', b: '-1.46', g: '', j: '-1.36', bv: '', type: 'A0mA1 Va' },
  { hr: '9072', ra: '359.8279', dec: '6.8633', v: '', b: '', g: '3.924175', j: '3.505', bv: '', type: 'F4V' },
  { hr: '3485', ra: '131.1759', dec: '-54.7088', v: '', b: '', g: '', j: '1.777', bv: '', type: 'A2IV+A4V+F8V' },
  { hr: '8476', ra: '332.9870', dec: '59.0846', v: '6.282', b: '', g: '5.9767', j: '4.9', bv: '', type: 'K0III' },
  { hr: '936', ra: '47.0422', dec: '40.9556', v: '2.12', b: '2.07', g: '4.3404', j: '2.16', bv: '-0.37', type: 'B8V' },
  { hr: '868', ra: '43.4699', dec: '-49.8896', v: '3.92', b: '9.15', g: '6.117247', j: '0.717', bv: '', type: 'M5-7e' },
  { hr: '4550', ra: '178.2449', dec: '37.7187', v: '6.45', b: '7.2', g: '6.182', j: '4.937', bv: '', type: 'K1V Fe-1.5' },
];

/** The sample as a table whose header names its fields in `fields`' order. */
const table = (fields: readonly string[]) => [fields.join(','), ...SAMPLE_ROWS.map((row) => fields.map((field) => row[field]).join(','))].join('\n');

const FIELDS = Object.keys(SAMPLE_ROWS[0]);
const SAMPLE = readStars(table(FIELDS));
/** A sample star by its number. */
const star = (hr: string): TableStar | undefined => SAMPLE[SAMPLE_ROWS.findIndex((row) => row.hr === hr)];
/** The numbers of the shipped table's stars. */
const numbered = () => readFileSync(join(import.meta.dirname, '../../tools/sky/stars.csv'), 'utf8').split('\n').map((line) => line.split(',')[0]);

/** The shipped stars (public/assets/sky/stars.bin). */
function shipped() {
  const file = readFileSync(join(import.meta.dirname, '../../public/assets/sky/stars.bin'));
  return decodeStars(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer);
}

/** The world's direction of a place of the sky (right ascension, declination) for a sun in `sun`. */
const inWorld = (ra: number, dec: number, sun: THREE.Vector3) => celestial(ra, dec).applyMatrix4(skyTurn(sun));
/** Degrees above the world's plane of a direction. */
const height = (d: THREE.Vector3) => asin(d.y / d.length()) / DEG;

/** The planet whose orbital plane a sun stands on, by its orbit. */
const PLANET = new Map<Orbit, string>([
  [MERCURY_ORBIT, 'Mercury'],
  [JUPITER_ORBIT, 'Jupiter'],
  [SATURN_ORBIT, 'Saturn'],
]);
/** A body's name by its pole. */
const BODY = new Map<Pole, string>([
  [SATURN_POLE, 'Saturn'],
  [MERCURY_POLE, 'Mercury'],
  [EUROPA_POLE, 'Europa'],
]);

/**
 * How the real sky stands in the world for a sun (and a place's ground): what stands up (Saturn's
 * pole in free space, else the zenith and how far from its body's pole), where the sun stands
 * against its planet's orbital plane, a turn and no mirror.
 */
function orientation(sun: THREE.Vector3, ground?: Ground): string {
  const turn = skyTurn(sun, ground);
  const back = turn.clone().invert();
  const up = new THREE.Vector3(0, 1, 0).applyMatrix4(back);
  const pole = ground ? ground.pole : SATURN_POLE;
  const fromPole = angle(up, celestial(pole.ra, pole.dec));
  const top = ground ? `zenith up ${fromPole.toFixed(2)}° from ${BODY.get(pole)}'s pole` : fromPole < 1e-6 ? "Saturn's pole up" : `Saturn's pole ${fromPole.toFixed(2)}° off up`;
  // the sun taken back into the celestial frame, in ecliptic longitude and latitude, against its planet's orbital plane there
  const s = sun.clone().normalize().applyMatrix4(back);
  const e = OBLIQUITY * DEG;
  const latitude = asin(-s.y * sin(e) + s.z * cos(e)) / DEG;
  const longitude = atan2(s.y * cos(e) + s.z * sin(e), s.x) / DEG;
  const orbit = ground ? ground.orbit : SATURN_ORBIT;
  const off = latitude - sunLatitude(orbit, longitude);
  const plane = Math.abs(off) < 1e-6 ? `sun on ${PLANET.get(orbit)}'s orbital plane` : `sun ${off.toFixed(2)}° off ${PLANET.get(orbit)}'s orbital plane`;
  return [top, plane, Math.abs(turn.determinant() - 1) < 1e-9 ? 'a turn' : 'a mirror'].join(', ');
}

/** Every sun an arena or a place of the campaign sets, with the ground its sky is turned to. */
const SUNS = [...TOURNAMENT_ARENAS, ...PLACES].map((arena) => ({ id: arena.id, sun: arena.sun.direction ?? SUN_DIRECTION, ground: arena.sun.ground }));
const sunOf = (id: string) => SUNS.find((s) => s.id === id) ?? { sun: new THREE.Vector3(), ground: undefined };

/** A cube map's face, as the GPU names it, and the texel a direction reads there, read back by cubeDirection. */
function texel(x: number, y: number, z: number): string {
  const direction = new THREE.Vector3(x, y, z);
  const { face, s, t } = cubeTexel(direction);
  const back = angle(cubeDirection(face, s, t), direction) < 1e-9 ? 'read back alike' : 'read back elsewhere';
  return `face ${['+x', '-x', '+y', '-y', '+z', '-z'][face]}, s ${s}, t ${t}, ${back}`;
}

const SIMBAD = { lmc: celestial(80.89416667, -69.75611111), smc: celestial(13.15833333, -72.80027778) };
const within = (off: number, limit: number) => (off <= limit ? `within ${limit}°` : `${off.toFixed(2)}° off`);

export const TRUTHS: Truth[] = [
  {
    id: 'SKY-01',
    requirement: "the stars' data under a license that allows the game, sold too",
    source: 'wikidata.org, the foot of every page: "All structured data from the main, Property, Lexeme, and EntitySchema namespaces is available under the Creative Commons CC0 License" (read 2026-12-29)',
    expected: { [ALL]: 'license' },
    external: "a legal judgment, approved by Johannes on 2026-12-29: everything stars.bin holds is structured data of Wikidata's main namespace, released under CC0",
  },
  {
    id: 'SKY-02',
    requirement: 'the fields of the table found by the names in its header',
    source: "the repo's format (tools/sky/fetch.ts writes it)",
    expected: { 'fields in any order': 'alike', 'a field missing': 'throws: The table of stars has no field bv' },
    check: (variant) => {
      if (variant === 'a field missing') {
        try {
          readStars(table(FIELDS.filter((field) => field !== 'bv')));
          return 'read';
        } catch (error) {
          return `throws: ${(error as Error).message}`;
        }
      }
      return JSON.stringify(readStars(table([...FIELDS].reverse()))) === JSON.stringify(SAMPLE) ? 'alike' : 'differ';
    },
  },
  {
    id: 'SKY-03',
    requirement: 'the place from right ascension and declination, degrees',
    source: 'Wikidata P6257 (right ascension), P6258 (declination), on Q13415844 (Sirius): 101.287155333, -16.716115861',
    expected: { [ALL]: 'ra 101.2872, dec -16.7161' },
    check: () => `ra ${star('2491')?.ra}, dec ${star('2491')?.dec}`,
  },
  {
    id: 'SKY-04',
    requirement: 'entries that are no stars left out, every other with a place and a magnitude kept',
    source: 'the numbers of novae, clusters and galaxies among the stars: HR 92, 95, 182, 1057, 1841, 2472, 2496, 3515, 3671, 6309, 6515, 7189, 7539 and 8296',
    expected: { 'HR 92 (a nova)': 'left out', 'a star': 'kept', 'the shipped stars.bin': '8876 stars' },
    check: (variant) => {
      if (variant === 'the shipped stars.bin') return `${shipped().count} stars`;
      return numbered().includes(variant === 'a star' ? '2491' : '92') ? 'kept' : 'left out';
    },
  },
  {
    id: 'SKY-05',
    requirement: 'the magnitude in V; without it reckoned from G or J and the color',
    source: 'Wikidata P1215 (apparent magnitude) by its P1227 (astronomical filter): Q4892529 (V band), Q66659648 (G band), Q15991308 (J band); the reckoning UNBELEGT, lines laid through the stars that have both',
    expected: { 'V given (HR 2491)': 'magnitude -1.46', 'G alone (HR 9072)': 'magnitude 4.04', 'J alone (HR 3485)': 'magnitude 2.00' },
    check: (variant) => `magnitude ${star(/HR (\d+)/.exec(variant)![1])?.magnitude.toFixed(2)}`,
  },
  {
    id: 'SKY-06',
    requirement: "the color index B less V, before the one given, which can mean another pair of bands; without either the spectral class's",
    source: 'Wikidata P1215 in Q6746395 (B band) and Q4892529 (V band); P1458 (color index), on Algol (HR 936) -0.37, which is its U−B; P215 (spectral class)',
    expected: { 'B and V (HR 936)': 'B−V -0.05', 'no B, type K0III (HR 8476)': 'B−V 1.10' },
    check: (variant) => `B−V ${star(/HR (\d+)/.exec(variant)![1])?.bv.toFixed(2)}`,
  },
  {
    id: 'SKY-07',
    requirement: "a spectral class's B−V, the middle of its main sequence",
    source: 'UNBELEGT: no source names these values; the game\'s own table (for the stars without B−V)',
    expected: { 'class letter': 'O -0.3, B -0.15, A 0.1, F 0.4, G 0.65, K 1.1, M 1.6', "a giant's prefix (gK0)": '1.1', 'no class letter after the prefix (g:G9)': '0.65' },
    check: (variant) => {
      if (variant === 'class letter') return [...'OBAFGKM'].map((c) => `${c} ${spectralBV(`${c}5V`)}`).join(', ');
      return `${spectralBV(variant.startsWith('a giant') ? 'gK0' : 'g:G9')}`;
    },
  },
  {
    id: 'SKY-08',
    requirement: "a star's brightness by its magnitude: Pogson's ratio, 10^0.4 a magnitude, 1 at the sixth (the dark-adapted eye's limit)",
    source: 'Pogson\'s ratio, as Wikipedia "Apparent magnitude" gives it: "F2/F1 = 100^(Δm/5) = 10^(0.4 Δm) ≈ 2.512^Δm"',
    expected: { [ALL]: '2.512 a magnitude, 1 at magnitude 6' },
    check: () => `${(magnitudeFlux(5) / magnitudeFlux(6)).toFixed(3)} a magnitude, ${magnitudeFlux(6)} at magnitude 6`,
  },
  {
    id: 'SKY-09',
    requirement: 'B−V to temperature by Ballesteros (2012), eq. (14)',
    source: 'arXiv:1201.1809, eq. (14): "T = 4600 [1/(0.92(B−V)+1.7) + 1/(0.92(B−V)+0.62)]"',
    expected: { [ALL]: '10125 K, 5778 K, 3333 K' },
    check: () => [0, 0.65, 1.85].map((bv) => `${Math.round(bvTemperature(bv))} K`).join(', '),
  },
  {
    id: 'SKY-10',
    requirement: 'the CIE 1931 color matching functions by the multi-lobe fit of Wyman, Sloan and Shirley',
    source: 'JCGT 2(2) 2013, Table 1 and Listing 1 (xFit_1931, yFit_1931, zFit_1931)',
    expected: { '450 nm': 'x 0.3438, y 0.0334, z 1.7814', '550 nm': 'x 0.4337, y 0.9945, z 0.0088', '600 nm': 'x 1.0559, y 0.6341, z 0.0000' },
    check: (variant) => {
      const [x, y, z] = colorMatching(Number.parseInt(variant)).map((v) => Math.abs(v).toFixed(4));
      return `x ${x}, y ${y}, z ${z}`;
    },
  },
  {
    id: 'SKY-11',
    requirement: "Planck's second radiation constant c₂ = hc/k, to five figures",
    source: 'NIST CODATA, second radiation constant: "1.438 776 877... x 10^-2 m K" (exact)',
    expected: { [ALL]: '0.014388 m K' },
    check: () => `${SECOND_RADIATION} m K`,
  },
  {
    id: 'SKY-12',
    requirement: 'CIE XYZ to linear sRGB',
    source: 'IEC 61966-2-1, as Wikipedia "sRGB" quotes it: "+3.2406 −1.5372 −0.4986 / −0.9689 +1.8758 +0.0415 / +0.0557 −0.2040 +1.0570"',
    expected: { [ALL]: '3.2406 -1.5372 -0.4986 / -0.9689 1.8758 0.0415 / 0.0557 -0.204 1.057' },
    check: () => XYZ_TO_SRGB.map((row) => row.join(' ')).join(' / '),
  },
  {
    id: 'SKY-13',
    requirement: 'the obliquity of the ecliptic at J2000 (IAU 2006: 84381.406″ = 23.43928°), to four decimals',
    source: 'ERFA src/obl06.c line 59: "eps0 = (84381.406 + ..." (IAU 2006 precession, Hilton et al. 2006)',
    expected: { [ALL]: '23.4393' },
    check: () => OBLIQUITY.toFixed(4),
  },
  {
    id: 'SKY-14',
    requirement: 'the ecliptic in the celestial frame: tilted by the obliquity about the equinox direction (x)',
    source: 'follows from SKY-13: ecliptic longitude 90° at (0, cos ε, sin ε)',
    expected: { [ALL]: '(0.0000, 0.9175, 0.3978)' },
    check: () => {
      const e = ecliptic(90);
      return `(${[e.x, e.y, e.z].map((v) => (Math.abs(v) < 5e-5 ? 0 : v).toFixed(4)).join(', ')})`;
    },
  },
  {
    id: 'SKY-15',
    requirement: 'the galactic frame (IAU, J2000): its north pole, and the north celestial pole at galactic longitude 122.93192°',
    source: 'astropy galactic.py lines 100-101: "_ngp_J2000 = FK5(ra=192.8594812065348, dec=27.12825118085622)", "_lon0_J2000 = Angle(122.9319185680026)"',
    expected: { 'north galactic pole': 'ra 192.85948, dec 27.12825, b 90.0000', 'north celestial pole': 'l 122.9319' },
    check: (variant) =>
      variant === 'north galactic pole'
        ? `ra ${GALACTIC_POLE.ra}, dec ${GALACTIC_POLE.dec}, b ${galactic(celestial(192.8594812065348, 27.12825118085622)).b.toFixed(4)}`
        : `l ${galactic(celestial(0, 90)).l.toFixed(4)}`,
  },
  {
    id: 'SKY-16',
    requirement: 'the galactic center (l 0, b 0) where the IAU frame of SKY-15 puts it',
    source: "derived from astropy's pole and longitude of SKY-15: RA 266.4049962°, Dec −28.9361724°",
    expected: { [ALL]: 'within 0.1″' },
    check: () => {
      const off = angleTo(fromGalactic(0, 0), celestial(266.4049962, -28.9361724)) / ARCSEC;
      return off < 0.1 ? 'within 0.1″' : `${off.toFixed(2)}″ off`;
    },
  },
  {
    id: 'SKY-17',
    requirement: "galactic coordinates as HEASARC's table BSC5P gives them (lii longitude, bii latitude, per the tdat header; the HTML page swaps the two)",
    source: 'tdat header: "field[lii] = ... [pos.galactic.lon] ... // Galactic Longitude", "field[bii] = ... [pos.galactic.lat] ... // Galactic Latitude"; row HR 2491: ra 101.2871, dec -16.7161, lii 227.23, bii -8.8903',
    expected: { 'Sirius (HR 2491)': 'l 227.23, b -8.89' },
    check: () => {
      const { l, b } = galactic(celestial(101.2872, -16.7161));
      return `l ${l.toFixed(2)}, b ${b.toFixed(2)}`;
    },
  },
  {
    id: 'SKY-18',
    requirement: "Saturn's north pole (IAU WGCCRE 2015, ICRF, J2000), its drift of 0.036° and 0.004° a century left out",
    source: 'NAIF pck00011.tpc lines 1392-1393: "BODY699_POLE_RA = ( 40.589 -0.036 0. )", "BODY699_POLE_DEC = ( 83.537 -0.004 0. )"',
    expected: { [ALL]: 'ra 40.589, dec 83.537' },
    check: () => `ra ${SATURN_POLE.ra}, dec ${SATURN_POLE.dec}`,
  },
  {
    id: 'SKY-19',
    requirement: "the arenas' sun over the ring's plane: as high as SUN_DIRECTION, on Saturn's orbital plane at the longitude nearest the sun's from Saturn in mid-2023 where it stands that high",
    source: 'JPL Horizons, Saturn (699) from the sun: 2023-Jul-01 hEcl-Lon 331.6760, hEcl-Lat -1.5342 (the sun from Saturn at 151.68°, 1.53° off the ecliptic: the ring open 9.66°); 2023-Oct-01 sub-solar latitude 8.405° planetocentric; Saturn\'s orbital plane SKY-33',
    expected: { [ALL]: "8.28° over the ring's plane, ecliptic longitude 154.9°, 1.64° north of the ecliptic" },
    check: () => {
      const longitude = sunLongitude(SUN_DIRECTION);
      return `${height(SUN_DIRECTION).toFixed(2)}° over the ring's plane, ecliptic longitude ${longitude.toFixed(1)}°, ${sunLatitude(SATURN_ORBIT, longitude).toFixed(2)}° north of the ecliptic`;
    },
  },
  {
    id: 'SKY-20',
    requirement: "the sky turned, never mirrored: up Saturn's pole in free space and a place's zenith on its ground (90° less its latitude from its body's pole), the sun on its planet's orbital plane where the arena's sun stands",
    source: "the sun seen from a planet stands on that planet's orbital plane (SKY-33, SKY-34); Saturn's pole SKY-18, Mercury's and Europa's SKY-35; the places' latitudes SKY-36; a zenith stands 90° less the latitude from the pole",
    expected: {
      'SUN_DIRECTION (every arena without a sun of its own)': "Saturn's pole up, sun on Saturn's orbital plane, a turn",
      'Caloris (mercury, its sun on the horizon)': "zenith up 58.35° from Mercury's pole, sun on Mercury's orbital plane, a turn",
      'the Crack (crack, its sun 15.6° up)': "zenith up 78.30° from Europa's pole, sun on Jupiter's orbital plane, a turn",
      'every arena and place': 'each as its own row says',
    },
    check: (variant) => {
      if (variant.startsWith('SUN_DIRECTION')) return orientation(SUN_DIRECTION);
      if (variant.startsWith('every')) {
        // a place on a ground: its zenith up at its latitude, its sun on its planet's plane; every other arena the Rings' sky
        const rule = (ground?: Ground) =>
          ground ? `zenith up ${(90 - ground.latitude).toFixed(2)}° from ${BODY.get(ground.pole)}'s pole, sun on ${PLANET.get(ground.orbit)}'s orbital plane, a turn` : orientation(SUN_DIRECTION);
        const wrong = SUNS.filter(({ sun, ground }) => orientation(sun, ground) !== rule(ground));
        return wrong.length ? `off: ${wrong.map(({ id }) => id).join(', ')}` : 'each as its own row says';
      }
      const { sun, ground } = sunOf(variant.startsWith('Caloris') ? 'mercury' : 'crack');
      return orientation(sun, ground);
    },
  },
  {
    id: 'SKY-21',
    requirement: "a cube map's face and texel as the GPU reads them (sc, tc by the major axis; s = (sc/|ma| + 1)/2, t likewise)",
    source: 'OpenGL ES 3.0.6, 3.8.9 "Cube Map Texture Selection", Table 3.21: "+rx: −rz −ry; −rx: rz −ry; +ry: rx rz; −ry: rx −rz; +rz: rx −ry; −rz: −rx −ry"',
    expected: {
      '+x (1, 0.5, -0.5)': 'face +x, s 0.75, t 0.25, read back alike',
      '-x (-1, 0.5, -0.5)': 'face -x, s 0.25, t 0.25, read back alike',
      '+y (0.5, 1, 0.5)': 'face +y, s 0.75, t 0.75, read back alike',
      '-y (0.5, -1, 0.5)': 'face -y, s 0.75, t 0.25, read back alike',
      '+z (0.5, 0.5, 1)': 'face +z, s 0.75, t 0.25, read back alike',
      '-z (0.5, 0.5, -1)': 'face -z, s 0.25, t 0.25, read back alike',
    },
    check: (variant) => {
      const [x, y, z] = /\((.*)\)/.exec(variant)![1].split(',').map(Number);
      return texel(x, y, z);
    },
  },
  {
    id: 'SKY-22',
    requirement: 'the Magellanic Clouds where SIMBAD puts them',
    source: 'SIMBAD via Sesame: "NAME LMC" 80.89416667 -69.75611111; "NAME SMC" 13.15833333 -72.80027778',
    expected: { 'Large Magellanic Cloud': 'within 0.1°', 'Small Magellanic Cloud': 'within 0.1°' },
    check: (variant) => (variant.startsWith('Large') ? within(angle(CLOUDS[0].at, SIMBAD.lmc), 0.1) : within(angle(CLOUDS[1].at, SIMBAD.smc), 0.1)),
  },
  {
    id: 'SKY-23',
    requirement: 'the Coalsack where SIMBAD puts it, within the dark patch that stands for it',
    source: 'SIMBAD via Sesame: "NAME Coalsack Nebula" 187.82916667 -63.74333333',
    expected: { [ALL]: 'within 1.9°' },
    check: () => within(angle(fromGalactic(COALSACK.l, COALSACK.b), celestial(187.82916667, -63.74333333)), COALSACK.width),
  },
  {
    id: 'SKY-24',
    requirement: 'the Small Sagittarius Star Cloud (M24) where SIMBAD puts it, within the patch that stands for it',
    source: 'SIMBAD via Sesame: "M 24" 274.2 -18.55',
    expected: { [ALL]: 'within 2°' },
    check: () => within(angle(fromGalactic(SMALL_SAGITTARIUS_CLOUD.l, SMALL_SAGITTARIUS_CLOUD.b), celestial(274.2, -18.55)), SMALL_SAGITTARIUS_CLOUD.width),
  },
  {
    id: 'SKY-25',
    requirement: 'the places of the Great Rift, the large Sagittarius, Scutum, Cygnus, Carina and Norma star clouds and the dark clouds of Ophiuchus',
    source: "UNBELEGT: Sesame resolves no object named 'Great Rift', 'Scutum Star Cloud' or 'Large Sagittarius Star Cloud'; no other source read",
    expected: { [ALL]: 'places' },
    external: 'UNBELEGT: no source gives these places, so nothing can be compared; checked by hand once a source is found (their shapes are made up, README "The stars in the sky")',
  },
  {
    id: 'SKY-26',
    requirement: 'the stars at their J2000 places, proper motion not applied (by 2584 the fastest, HR 4550, moves 1.1°)',
    source: 'Wikidata Q1154100 (HR 4550), P10752 and P10751 (proper motion): 4002.567 and -5817.856 thousandths of a second of arc a year',
    expected: { 'HR 4550': 'ra 178.2449, dec 37.7187' },
    check: () => `ra ${star('4550')?.ra}, dec ${star('4550')?.dec}`,
  },
  {
    id: 'SKY-27',
    requirement: 'the shipped stars.bin: every star of the table, the brightest first, each color with its brightest channel full',
    source: "the repo's format (src/world/starfile.ts, public/assets/sky/README.md) over tools/sky/stars.csv; Sirius, HR 2491, at 101.2872 -16.7161",
    expected: { [ALL]: 'brightest first, Sirius first, brightest channel 255' },
    check: () => {
      const stars = shipped();
      const ordered = stars.fluxes.every((flux, i) => i === 0 || flux <= stars.fluxes[i - 1]);
      const sirius = angle(new THREE.Vector3().fromArray(stars.directions, 0), celestial(101.2872, -16.7161)) < 0.01;
      let full = true;
      for (let i = 0; i < stars.count; i++) full &&= Math.max(...stars.colors.slice(i * 3, i * 3 + 3)) === 1;
      return [ordered ? 'brightest first' : 'out of order', sirius ? 'Sirius first' : 'Sirius elsewhere', full ? 'brightest channel 255' : 'a channel short'].join(', ');
    },
  },
  {
    id: 'SKY-28',
    requirement: "the faint stars generated beside the known ones: their count growing about 2.5 times a magnitude",
    source: 'UNBELEGT: no source names the growth; the game\'s own model (src/world/milkyway.ts, faintStars)',
    expected: { [ALL]: '2.5 times a magnitude' },
    check: () => {
      const faint = faintStars();
      const magnitude = (flux: number) => 6 - 2.5 * log10(flux);
      const count = (from: number) => faint.fluxes.filter((flux) => magnitude(flux) >= from && magnitude(flux) < from + 1).length;
      return `${(count(8) / count(7)).toFixed(1)} times a magnitude`;
    },
  },
  {
    id: 'SKY-29',
    requirement: "a B−V no star has, of two measurements that do not belong together (a variable star's), put aside for the spectral class's",
    source: 'Wikidata, HR 868 (a star that changes its brightness): V 3.92, B 9.15, spectral class M5-7e; the bounds UNBELEGT',
    expected: { 'HR 868': 'B−V 1.6' },
    check: () => `B−V ${star('868')?.bv}`,
  },
  {
    id: 'SKY-30',
    requirement: 'a tie between major axes broken by a fixed rule on the direction alone',
    source: 'OpenGL ES 3.0.6, 3.8.9: "If two or more coordinates have the identical magnitude, the implementation may define a rule to disambiguate this situation. The rule must be deterministic and depend only on rx ry rz."',
    expected: { 'x ties y and z': 'face +x', 'y ties z': 'face +y' },
    check: (variant) => texel(...((variant.startsWith('x') ? [1, 1, 1] : [0.5, 1, 1]) as [number, number, number])).split(',')[0],
  },
  {
    id: 'SKY-31',
    requirement: "the sky's orientation as the README gives it, from SKY-13, SKY-15 and SKY-18",
    source: 'README "The stars in the sky": "Up is then 6.5° from the celestial north pole, close to Polaris; Orion stands 3.5° above the plane, 74° from the sun, the center of the galaxy in Sagittarius 33° below it"; Orion\'s belt by Alnilam (HR 1903: 84.0533 -1.2019)',
    expected: { 'up from the celestial north pole': '6.5°', "Orion's belt over the plane": '3.5°', "Orion's belt from the sun": '74°', 'the galactic center under the plane': '33°' },
    check: (variant) => {
      const alnilam = inWorld(84.0533, -1.2019, SUN_DIRECTION);
      const value = {
        'up from the celestial north pole': angle(inWorld(0, 90, SUN_DIRECTION), new THREE.Vector3(0, 1, 0)).toFixed(1),
        "Orion's belt over the plane": height(alnilam).toFixed(1),
        "Orion's belt from the sun": angle(alnilam, SUN_DIRECTION).toFixed(0),
        'the galactic center under the plane': (-height(inWorld(266.40499, -28.93617, SUN_DIRECTION))).toFixed(0),
      }[variant];
      return `${value}°`;
    },
  },
  {
    id: 'SKY-32',
    requirement: 'a place packed in stars.bin within 20″ (right ascension a turn in 65 536 steps, declination 180° in 65 535)',
    source: "the repo's format (src/world/starfile.ts, STAR_BYTES)",
    expected: { [ALL]: 'within 20″' },
    check: () => {
      const packed = packStars(SAMPLE);
      const stars = decodeStars(packed.buffer as ArrayBuffer);
      let worst = 0;
      for (let i = 0; i < stars.count; i++) {
        const here = new THREE.Vector3().fromArray(stars.directions, i * 3);
        worst = Math.max(worst, Math.min(...SAMPLE.map((s) => angleTo(here, celestial(s.ra, s.dec)) / ARCSEC)));
      }
      return worst < 20 ? 'within 20″' : `${worst.toFixed(1)}″ off`;
    },
  },
  {
    id: 'SKY-33',
    requirement: "the planets' orbital planes: inclination and ascending node, J2000 mean elements, their rates left out",
    source: 'JPL SSD, "Keplerian Elements for Approximate Positions of the Major Planets", Table 1 (1800 AD - 2050 AD), columns I and long.node.: "Mercury … 7.00497902 … 48.33076593", "Jupiter … 1.30439695 … 100.47390909", "Saturn … 2.48599187 … 113.66242448"',
    expected: { Mercury: 'i 7.00497902, node 48.33076593', Jupiter: 'i 1.30439695, node 100.47390909', Saturn: 'i 2.48599187, node 113.66242448' },
    check: (variant) => {
      const orbit = { Mercury: MERCURY_ORBIT, Jupiter: JUPITER_ORBIT, Saturn: SATURN_ORBIT }[variant]!;
      return `i ${orbit.inclination}, node ${orbit.node}`;
    },
  },
  {
    id: 'SKY-34',
    requirement: "the sun seen from a planet on that planet's orbital plane: ecliptic latitude asin(sin i · sin(λ − Ω))",
    source: 'JPL Horizons, Saturn (699) from the sun: 2023-Jul-01 hEcl-Lon 331.6760, hEcl-Lat -1.5342, so the sun from Saturn at 151.68°, +1.53°; the orbital plane of SKY-33',
    expected: { 'the sun from Saturn at 151.69°': '+1.53°' },
    check: () => `+${sunLatitude(SATURN_ORBIT, 151.69).toFixed(2)}°`,
  },
  {
    id: 'SKY-35',
    requirement: "Mercury's and Europa's north poles (IAU WGCCRE 2015, ICRF, J2000), their drift and Europa's nodding left out",
    source: 'NAIF pck00011.tpc (Archinal et al. 2018) lines 1038-1039: "BODY199_POLE_RA = ( 281.0103 -0.0328 0. )", "BODY199_POLE_DEC = ( 61.4155 -0.0049 0. )"; lines 1790-1791: "BODY502_POLE_RA = ( 268.08 -0.009 0. )", "BODY502_POLE_DEC = ( 64.51 0.003 0. )"; lines 1795-1796: Europa\'s nut_prec terms of up to 1.086° and 0.468°',
    expected: { Mercury: 'ra 281.0103, dec 61.4155', Europa: 'ra 268.08, dec 64.51' },
    check: (variant) => {
      const pole = variant === 'Mercury' ? MERCURY_POLE : EUROPA_POLE;
      return `ra ${pole.ra}, dec ${pole.dec}`;
    },
  },
  {
    id: 'SKY-36',
    requirement: "the places' latitudes on their bodies: Caloris Planitia's center; the Crack (made up) where Androgeos Linea runs",
    source: 'USGS Gazetteer of Planetary Nomenclature, feature 979 "Caloris Planitia" (control network MESSENGER Team): "Center Latitude 31.65°"; feature 264 "Androgeos Linea": "Center Latitude 11.70°", "Center Longitude 279.30°" (planetographic, +West)',
    expected: { 'Caloris (mercury)': '31.65° north', 'the Crack (crack)': '11.7° north' },
    check: (variant) => `${(variant.startsWith('Caloris') ? CALORIS_GROUND : CRACK_GROUND).latitude}° north`,
  },
  {
    id: 'SKY-37',
    requirement: "a star's brightness through its byte in stars.bin: Sirius at Pogson's ratio within the byte's range, within 3 %",
    source: "the repo's format (src/world/starfile.ts: 16 steps a doubling from 1/64, up to 2^(255/16)/64 ≈ 980.6) over Pogson's ratio (SKY-08) and Sirius's V -1.46 (SKY-05)",
    expected: { [ALL]: 'Sirius 963.8, kept within 3 %' },
    check: () => {
      const sirius = magnitudeFlux(-1.46);
      const kept = starFlux(starBrightnessCode(sirius));
      return `Sirius ${sirius.toFixed(1)}, ${Math.abs(kept / sirius - 1) < 0.03 ? 'kept within 3 %' : `kept as ${kept.toFixed(1)}`}`;
    },
  },
  {
    id: 'SKY-38',
    requirement: "where the planets and Pluto stand on the star map on 1 July 2584: longitude and distance from the sun in the ecliptic's plane",
    source: 'JPL Horizons API, osculating elements about the sun (center 500@10), ecliptic of J2000, DE441, for "2665028.500000000 = A.D. 2584-Jul-01 00:00:00.0000 TDB", read 2026-12-29 (Jupiter: "EC= 4.907446118206443E-02", "A = 5.202722884202698E+00", "MA= 1.180865152761037E+02")',
    expected: { Mercury: '200.8°, 0.42 AU', Venus: '211.2°, 0.72 AU', Earth: '272.2°, 1.02 AU', Mars: '257.3°, 1.49 AU', Jupiter: '138.0°, 5.33 AU', Saturn: '346.7°, 9.69 AU', Uranus: '302.5°, 19.74 AU', Neptune: '142.6°, 30.12 AU', Pluto: '20.7°, 45.93 AU' },
    check: standing,
  },
  {
    id: 'SKY-39',
    requirement: "where the small worlds stand on the star map on 1 July 2584: longitude and distance from the sun in the ecliptic's plane",
    source: 'JPL Small-Body Database API (ssd-api.jpl.nasa.gov/sbdb.api), elements at epoch 2461200.5, read 2026-12-29; Horizons itself ends at 2501 for them ("No ephemeris for target "1 Ceres (A801 AA)" after A.D. 2501-JAN-01"), so the mean anomaly is carried on by the mean motion n to 2584-07-01, the pull of the planets on the orbit left out',
    expected: { Vesta: '260.9°, 2.15 AU', Ceres: '195.4°, 2.56 AU', Psyche: '268.7°, 3.02 AU', Haumea: '205.6°, 44.47 AU', Eris: '24.5°, 93.94 AU' },
    check: standing,
  },
  {
    id: 'SKY-40',
    requirement: "the moons' distances from their planets on the star map; where on its circle a moon stands is chosen",
    source: 'NASA Space Science Data Coordinated Archive, planetary fact sheets (nssdc.gsfc.nasa.gov/planetary/factsheet, the Moon, Mars and the satellite sheets of Jupiter, Saturn, Uranus and Neptune), "Semi-major axis (10^3 km)", read 2026-12-29',
    expected: { 'the Moon': '384400 km', Phobos: '9378 km', Io: '421800 km', Europa: '671100 km', Ganymede: '1070400 km', Callisto: '1882700 km', Enceladus: '238020 km', Titan: '1221870 km', Iapetus: '3560850 km', Miranda: '129900 km', Triton: '354760 km' },
    check: (variant) => `${MOONS[variant.replace('the ', '').toLowerCase() as keyof typeof MOONS]} km`,
  },
];
