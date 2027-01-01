import { describe, expect, it } from 'vitest';
import { atPolar, type Body, onOrbit, ORBITS, polar, positionOf } from './orrery';

describe('the solar system in the year of the story', () => {
  // JPL Horizons for 2584-Jul-01: longitude (°) and distance in the ecliptic's plane (AU)
  it.each([
    ['mercury', 200.8, 0.42],
    ['venus', 211.2, 0.72],
    ['earth', 272.2, 1.02],
    ['mars', 257.3, 1.49],
    ['jupiter', 138.0, 5.33],
    ['saturn', 346.7, 9.69],
    ['uranus', 302.5, 19.74],
    ['neptune', 142.6, 30.12],
    ['pluto', 20.7, 45.93],
  ] as const)('puts %s where the ephemeris has it', (body, longitude, distance) => {
    const at = polar(positionOf(body));
    expect(at.longitude).toBeCloseTo(longitude, 0);
    expect(at.distance).toBeCloseTo(distance, 1);
  });

  it('has every body on the orbit drawn for it', () => {
    for (const body of Object.keys(ORBITS) as Body[]) {
      const [x, y] = positionOf(body);
      let nearest = Infinity;
      for (let k = 0; k < 7200; k++) {
        const [ox, oy] = onOrbit(ORBITS[body], (k * Math.PI) / 3600);
        nearest = Math.min(nearest, (ox - x) * (ox - x) + (oy - y) * (oy - y));
      }
      expect(Math.sqrt(nearest) / ORBITS[body].a, body).toBeLessThan(1e-3);
    }
  });

  it('turns a longitude and a distance into a point and back', () => {
    const { longitude, distance } = polar(atPolar(322, 350));
    expect(longitude).toBeCloseTo(322, 9);
    expect(distance).toBeCloseTo(350, 9);
  });
});
