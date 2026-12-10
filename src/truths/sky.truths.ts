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
  readCatalogue,
  SECOND_RADIATION,
  spectralBV,
  starBrightnessCode,
  starFlux,
  XYZ_TO_SRGB,
  type CatalogueStar,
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
import { ALL, type Truth } from './truth';

const DEG = Math.PI / 180;
const ARCSEC = DEG / 3600;
const angle = (a: THREE.Vector3, b: THREE.Vector3) => angleTo(a, b) / DEG;

/**
 * A few rows of HEASARC's table BSC5P as its tdat file holds them (values copied from the pinned
 * file): Sirius, a non-stellar entry (HR 92, no magnitude), a star without B−V, magnitudes of
 * every `vmag_code`, flagged values and the fastest proper motion. Fields beside the ones the game
 * reads (the B1950 place, the codes, the flags, the proper motions) are there to show they are
 * left alone.
 */
const SAMPLE_ROWS: Record<string, string>[] = [
  { hr: '2491', name: 'HR 2491', ra: '101.2871', dec: '-16.7161', ra_1950: '100.7283', dec_1950: '-16.663', vmag: '-1.46', vmag_code: '', bv_color: '0', bv_uncert: '', spect_type: 'A1Vm', pmra: '-0.553', pmdec: '-1.205' },
  { hr: '92', name: 'HR 92', ra: '5.7713', dec: '-46.7433', ra_1950: '5.1458', dec_1950: '-47.0167', vmag: '', vmag_code: '', bv_color: '', bv_uncert: '', spect_type: '', pmra: '', pmdec: '' },
  { hr: '2277', name: 'HR 2277', ra: '95.3579', dec: '17.7636', ra_1950: '94.6284', dec_1950: '17.7878', vmag: '6.35', vmag_code: 'R', bv_color: '', bv_uncert: '', spect_type: 'g:G9', pmra: '0.019', pmdec: '-0.039' },
  { hr: '9001', name: 'K star', ra: '200.5', dec: '40.25', ra_1950: '199.9', dec_1950: '40.6', vmag: '6.12', vmag_code: 'H', bv_color: '', bv_uncert: '', spect_type: 'K0III', pmra: '0.001', pmdec: '0.002' },
  { hr: '7326', name: 'HR 7326', ra: '289.7021', dec: '19.6106', ra_1950: '289.1546', dec_1950: '19.518', vmag: '6.58', vmag_code: '', bv_color: '0.03', bv_uncert: '?', spect_type: 'B8III+K:', pmra: '0.022', pmdec: '0.002' },
  { hr: '4550', name: 'HR 4550', ra: '178.245', dec: '37.7186', ra_1950: '177.5965', dec_1950: '37.9967', vmag: '6.45', vmag_code: '', bv_color: '0.75', bv_uncert: '', spect_type: 'G8Vp', pmra: '4.003', pmdec: '-5.813' },
];

/** The sample as a tdat file whose header names its fields in `fields`' order. */
function tdat(fields: readonly string[]): string {
  const rows = SAMPLE_ROWS.map((row) => `${fields.map((field) => row[field]).join('|')}|`);
  return [`table_name = heasarc_bsc5p`, `line[1] = ${fields.join(' ')}`, 'equinox = 2000', '#', '<DATA>', ...rows, '<END>', ''].join('\n');
}

const FIELDS = Object.keys(SAMPLE_ROWS[0]);
const SAMPLE = readCatalogue(tdat(FIELDS));
/** A sample star by its name, or undefined when the reader left it out. */
const star = (name: string): CatalogueStar | undefined => SAMPLE[SAMPLE_ROWS.filter((row) => row.vmag !== '').findIndex((row) => row.name === name)];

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
    requirement: "the catalogue's license as its distributor and NASA's open data portal state it",
    source: 'HEASARC BSC5P, "A Note on Licensing"; data.nasa.gov "Bright Star Catalog", license field (see docs/truths/sky.md)',
    expected: { [ALL]: 'license' },
    external:
      "a legal judgment, made by Johannes on 2026-12-10: what the game takes of the catalogue are scientific data (places, magnitudes, colors), used freely with the catalogue credited; HEASARC says it does not own the copyright and that Yale University Observatory and/or the authors may still hold it on the 5th edition, data.nasa.gov lists the dataset under U.S. government works",
  },
  {
    id: 'SKY-02',
    requirement: 'the fields found by the names of the header line line[1], rows between <DATA> and <END> split at bars',
    source: 'heasarc_bsc5p.tdat.gz header: "line[1] = ads ads_comp alt_name bii bv_color ..." (53 fields), rows "|"-separated between <DATA> and <END>',
    expected: { 'fields in any order': 'alike', 'a field missing': 'throws: The catalogue has no field bv_color' },
    check: (variant) => {
      if (variant === 'a field missing') {
        try {
          readCatalogue(tdat(FIELDS.filter((field) => field !== 'bv_color')));
          return 'read';
        } catch (error) {
          return `throws: ${(error as Error).message}`;
        }
      }
      return JSON.stringify(readCatalogue(tdat([...FIELDS].reverse()))) === JSON.stringify(SAMPLE) ? 'alike' : 'differ';
    },
  },
  {
    id: 'SKY-03',
    requirement: 'the place from the fields ra and dec, J2000 degrees (not the B1900 or B1950 ones)',
    source: 'tdat header: "field[ra] = float8:.5f_degree [pos.eq.ra;meta.main] (key) // Right Ascension, J2000", "field[dec] = ... // Declination, J2000", "equinox = 2000"',
    expected: { [ALL]: 'ra 101.2871, dec -16.7161' },
    check: () => `ra ${star('HR 2491')?.ra}, dec ${star('HR 2491')?.dec}`,
  },
  {
    id: 'SKY-04',
    requirement: 'the 14 non-stellar entries (no magnitude) left out, every star kept',
    source: 'bsc5p.html, Provenance: "celestial positions were added for the 14 non-stellar objects which have received HR numbers: HR 92, 95, 182, 1057, 1841, 2472, 2496, 3515, 3671, 6309, 6515, 7189, 7539 and 8296"; "TOTAL ROWS: 9110"',
    expected: { 'empty vmag (HR 92)': 'left out', 'a star': 'kept', 'the shipped stars.bin': '9096 stars' },
    check: (variant) => {
      if (variant === 'the shipped stars.bin') return `${shipped().count} stars`;
      const ra = variant === 'a star' ? 101.2871 : 5.7713;
      return SAMPLE.some((s) => s.ra === ra) ? 'kept' : 'left out';
    },
  },
  {
    id: 'SKY-05',
    requirement: 'the magnitude from the field vmag, which HEASARC labels photographic, whatever its vmag_code',
    source: 'tdat header: "field[vmag] = float4:5.2f [phot.mag;em.opt.V] (index) // Photographic Magnitude"; bsc5p.html, Vmag_Code: "reduced to the UBV system from the Harvard Revised Photometry of 1908 (Vmag code = \'R\'), or it may also be the original HR magnitude (Vmag code = \'H\')"',
    expected: { 'vmag_code blank': 'vmag -1.46', "vmag_code 'R'": 'vmag 6.35', "vmag_code 'H'": 'vmag 6.12' },
    check: (variant) => `vmag ${star({ 'vmag_code blank': 'HR 2491', "vmag_code 'R'": 'HR 2277', "vmag_code 'H'": 'K star' }[variant] ?? '')?.magnitude}`,
  },
  {
    id: 'SKY-06',
    requirement: "the color index from the field bv_color (B−V on the UBV system); where it is empty, the spectral class's",
    source: 'bsc5p.html, BV_Color: "The B-V magnitude and colors on the UBV system."; tdat "field[bv_color] = float4:.2f [phot.color;em.opt.B;em.opt.V]"',
    expected: { 'bv_color given': 'B−V 0', 'bv_color empty, spect_type K0III': 'B−V 1.1' },
    check: (variant) => `B−V ${star(variant === 'bv_color given' ? 'HR 2491' : 'K star')?.bv}`,
  },
  {
    id: 'SKY-07',
    requirement: "a spectral class's B−V, the middle of its main sequence",
    source: 'UNBELEGT: no source names these values; the game\'s own table (310 stars without B−V)',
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
    requirement: "galactic coordinates as the catalogue gives them (lii longitude, bii latitude, per the tdat header; the HTML page swaps the two)",
    source: 'tdat header: "field[lii] = ... [pos.galactic.lon] ... // Galactic Longitude", "field[bii] = ... [pos.galactic.lat] ... // Galactic Latitude"; row HR 2491: ra 101.2871, dec -16.7161, lii 227.23, bii -8.8903',
    expected: { 'Sirius (HR 2491)': 'l 227.23, b -8.89' },
    check: () => {
      const { l, b } = galactic(celestial(101.2871, -16.7161));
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
    source: 'bsc5p.html, PMRA: "The annual Right Ascension proper motion in seconds of arc for the equinox J2000.0 in the FK5 system"; HR 4550: pmra 4.003, pmdec -5.813',
    expected: { 'HR 4550': 'ra 178.245, dec 37.7186' },
    check: () => `ra ${star('HR 4550')?.ra}, dec ${star('HR 4550')?.dec}`,
  },
  {
    id: 'SKY-27',
    requirement: 'the shipped stars.bin: every star of the catalogue, the brightest first, each color with its brightest channel full',
    source: "the repo's format (src/world/starfile.ts, public/assets/sky/README.md) over the pinned catalogue; Sirius, HR 2491, at 101.2871 -16.7161",
    expected: { [ALL]: 'brightest first, Sirius first, brightest channel 255' },
    check: () => {
      const stars = shipped();
      const ordered = stars.fluxes.every((flux, i) => i === 0 || flux <= stars.fluxes[i - 1]);
      const sirius = angle(new THREE.Vector3().fromArray(stars.directions, 0), celestial(101.2871, -16.7161)) < 0.01;
      let full = true;
      for (let i = 0; i < stars.count; i++) full &&= Math.max(...stars.colors.slice(i * 3, i * 3 + 3)) === 1;
      return [ordered ? 'brightest first' : 'out of order', sirius ? 'Sirius first' : 'Sirius elsewhere', full ? 'brightest channel 255' : 'a channel short'].join(', ');
    },
  },
  {
    id: 'SKY-28',
    requirement: "the faint stars below the catalogue's limit: their count growing about 2.5 times a magnitude",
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
    requirement: 'values flagged uncertain or questionable taken as given (the catalogue flags them, it drops none)',
    source: 'bsc5p.html, BV_Uncert and Vmag_Uncert: "If the magnitude is uncertain, this is set to \':\'; if the values is questionable, the uncertainty flag is set to \'?\'"',
    expected: { "bv_uncert '?' (HR 7326)": 'B−V 0.03' },
    check: () => `B−V ${star('HR 7326')?.bv}`,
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
    source: "the repo's format (src/world/starfile.ts: 16 steps a doubling from 1/64, up to 2^(255/16)/64 ≈ 980.6) over Pogson's ratio (SKY-08) and Sirius's vmag -1.46 (SKY-05)",
    expected: { [ALL]: 'Sirius 963.8, kept within 3 %' },
    check: () => {
      const sirius = magnitudeFlux(-1.46);
      const kept = starFlux(starBrightnessCode(sirius));
      return `Sirius ${sirius.toFixed(1)}, ${Math.abs(kept / sirius - 1) < 0.03 ? 'kept within 3 %' : `kept as ${kept.toFixed(1)}`}`;
    },
  },
];
