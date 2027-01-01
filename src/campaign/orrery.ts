import { atan2, cos, hypot, sin } from '../detmath';

/**
 * Where the worlds stand while the story is told: the orbits of the planets, of Pluto and of the
 * small worlds the campaign calls at, as they lie on 1 July 2584 (docs/truths/sky.md, SKY-38 and
 * SKY-39), and the moons' distances from their planets (SKY-40). The star map draws them to scale,
 * seen from the ecliptic's north, so every planet stands where it will in the year of the story.
 * The story runs a few weeks, in which none but Mercury moves far.
 */

/** Kilometers in an astronomical unit, the mean distance of the Earth from the sun. */
export const AU_KM = 149_597_870.7;
/** The day the elements below are for. */
export const EPOCH = '2584-07-01';

/** An orbit about the sun: half its long axis (AU), eccentricity, inclination, ascending node, argument of perihelion and mean anomaly (degrees, ecliptic of J2000). */
export interface Elements {
  a: number;
  e: number;
  i: number;
  node: number;
  peri: number;
  mean: number;
}

export const ORBITS = {
  mercury: { a: 0.3871, e: 0.20574, i: 6.97019, node: 47.59466, peri: 30.7911, mean: 100.67279 },
  venus: { a: 0.72332, e: 0.00651, i: 3.38843, node: 75.0508, peri: 56.23999, mean: 79.11056 },
  earth: { a: 1.00001, e: 0.01643, i: 0.07592, node: 173.42585, peri: 291.39404, mean: 166.92858 },
  mars: { a: 1.52367, e: 0.09405, i: 1.80126, node: 47.80902, peri: 290.83106, mean: 289.16166 },
  vesta: { a: 2.36137, e: 0.0902, i: 7.14393, node: 103.70129, peri: 151.46865, mean: 4.61752 },
  ceres: { a: 2.76555, e: 0.07969, i: 10.58803, node: 80.24863, peri: 73.29421, mean: 35.66691 },
  psyche: { a: 2.92572, e: 0.13493, i: 3.09875, node: 149.97539, peri: 230.03268, mean: 263.58715 },
  jupiter: { a: 5.20272, e: 0.04907, i: 1.29225, node: 101.48225, peri: 273.59275, mean: 118.08652 },
  saturn: { a: 9.52553, e: 0.05516, i: 2.50521, node: 112.23445, peri: 346.50849, mean: 253.96694 },
  uranus: { a: 19.15257, e: 0.04943, i: 0.76256, node: 74.33739, peri: 97.40205, mean: 126.39284 },
  neptune: { a: 30.22623, e: 0.01027, i: 1.77012, node: 131.75485, peri: 300.49881, mean: 69.21283 },
  pluto: { a: 39.48979, e: 0.24897, i: 17.14087, node: 110.38521, peri: 113.2873, mean: 143.68071 },
  haumea: { a: 43.06029, e: 0.19444, i: 28.20847, node: 121.78606, peri: 240.69055, mean: 214.1824 },
  eris: { a: 67.93395, e: 0.43824, i: 43.92583, node: 36.00477, peri: 150.79492, mean: 210.56222 },
} as const satisfies Record<string, Elements>;
export type Body = keyof typeof ORBITS;

/** The moons' mean distances from their planets (km). */
export const MOONS = {
  moon: 384_400,
  phobos: 9_378,
  io: 421_800,
  europa: 671_100,
  ganymede: 1_070_400,
  callisto: 1_882_700,
  enceladus: 238_020,
  titan: 1_221_870,
  iapetus: 3_560_850,
  miranda: 129_900,
  triton: 354_760,
} as const;

const DEG = Math.PI / 180;
/** Newton's steps for Kepler's equation: at these eccentricities five are exact to the last bits. */
const STEPS = 8;

/** A point of an orbit at an eccentric anomaly (radians), seen from the ecliptic's north: x towards the spring equinox, y a quarter turn ahead of it, the way the planets go (AU). */
export function onOrbit({ a, e, i, node, peri }: Elements, eccentric: number): [x: number, y: number] {
  const along = a * (cos(eccentric) - e);
  const beside = a * Math.sqrt(1 - e * e) * sin(eccentric);
  const [cw, sw, co, so, ci] = [cos(peri * DEG), sin(peri * DEG), cos(node * DEG), sin(node * DEG), cos(i * DEG)];
  return [(cw * co - sw * so * ci) * along - (sw * co + cw * so * ci) * beside, (cw * so + sw * co * ci) * along - (sw * so - cw * co * ci) * beside];
}

/** Where a body stands on the day of the elements, seen from the ecliptic's north (AU). */
export function positionOf(body: Body): [x: number, y: number] {
  const orbit: Elements = ORBITS[body];
  const mean = orbit.mean * DEG;
  let eccentric = mean;
  for (let k = 0; k < STEPS; k++) eccentric -= (eccentric - orbit.e * sin(eccentric) - mean) / (1 - orbit.e * cos(eccentric));
  return onOrbit(orbit, eccentric);
}

/** A point's ecliptic longitude (degrees, 0 to 360) and its distance from the sun in the ecliptic's plane (AU). */
export function polar([x, y]: readonly [number, number]): { longitude: number; distance: number } {
  return { longitude: (atan2(y, x) / DEG + 360) % 360, distance: hypot(x, y) };
}

/** A point by its ecliptic longitude (degrees) and distance from the sun (AU). */
export const atPolar = (longitude: number, distance: number): [x: number, y: number] => [cos(longitude * DEG) * distance, sin(longitude * DEG) * distance];
