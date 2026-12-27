import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { arenaById } from './arenas';
import { CLIFF_X, DOMES, FACES, GATE_FRONT, groundRelief, MARKET_DOCK, onFace, onPlace, planHeight, SUNK, TERRACE, VILLAGES } from './ceres';
import { cos, sin } from '../detmath';
import { DETAIL } from './rocks';
import { WARREN_AT, WARREN_HALF } from './warren';
import { clearance, HOUSE_CLEAR, mainsWays } from './works';
import { testField } from '../test/field';
import { SHIP_RADIUS } from '../test/pilot';

describe('Occator on Ceres', () => {
  it('climbs from the terrace to the crest over cliffs that wander, no two stretches of them alike', () => {
    for (let k = 1; k <= FACES; k++) {
      const lips = Array.from({ length: 41 }, (_, i) => onFace(k, (i - 20) * 4000, 0.95));
      const [us, ys] = [lips.map(({ x }) => x), lips.map(({ y }) => y)];
      // neither the line of a cliff nor its lip runs straight: over 250 m to and fro, over 40 m up and down
      expect(Math.max(...us) - Math.min(...us), `cliff ${k}`).toBeGreaterThan(5000);
      expect(Math.max(...ys) - Math.min(...ys), `cliff ${k}`).toBeGreaterThan(800);
    }
    expect(planHeight(CLIFF_X - 6000, 0)).toBeGreaterThan(TERRACE - 200);
    expect(planHeight(CLIFF_X - 6000, 0)).toBeLessThan(TERRACE + 200);
  });

  it('keeps its ceiling over its ground everywhere', () => {
    for (let x = -98000; x < 98000; x += 7100)
      for (let z = -98000; z < 98000; z += 6300) {
        const top = groundRelief.ceiling!(x, z, x + 800, z + 800);
        for (let i = 0; i <= 4; i++) for (let j = 0; j <= 4; j++) expect(groundRelief(x + i * 200, z + j * 200)).toBeLessThanOrEqual(top);
      }
  });

  it('stands on the cliff where onFace says', () => {
    for (const share of [0.45, 0.7, 0.95]) {
      const { x, y, z } = onFace(2, -7000, share);
      expect(y).toBeCloseTo(planHeight(x, z), 6);
      // the foot of its rock, then the lip
      expect(y).toBeGreaterThan(onFace(2, -7000, share - 0.05).y);
    }
  });

  it('builds a village at the foot of each cliff it names, its domes dug into the ground all round', () => {
    VILLAGES.forEach((_, village) => expect(DOMES.filter((dome) => dome.village === village).length).toBeGreaterThan(3));
    for (const { at, radius } of DOMES) {
      expect(at.y).toBeCloseTo(planHeight(at.x, at.z) - SUNK * radius, 6);
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        // the shell reaches down to the middle's level: the ground stands over it all round
        expect(planHeight(at.x + cos(a) * radius, at.z + sin(a) * radius)).toBeGreaterThan(at.y);
      }
    }
  });

  it('runs the mains from the Works to every village, through no house', () => {
    const ends = mainsWays().flat();
    VILLAGES.forEach(({ k, w }) => expect(ends.some((p) => p.z === w && Math.abs(p.x - (onFace(k, w, 0).x - 3300)) < 1)).toBe(true));
    mainsWays().forEach((way, i) => expect(clearance(way), `way ${i}`).toBeGreaterThan(HOUSE_CLEAR));
  });

  it('leaves the way from where the clone starts to the market dock clear, and room to hold there', () => {
    const field = testField(DETAIL);
    const place = arenaById('occator')!;
    field.generate(place.layout);
    const start = new THREE.Vector3(...place.start!.at);
    const way = MARKET_DOCK.clone().sub(start);
    expect(field.raycast(start, way.clone().normalize(), way.length())).toBeNull();
    expect(field.overlap(MARKET_DOCK, SHIP_RADIUS * 2)).toBeNull();
    expect(field.overlap(start, SHIP_RADIUS * 2)).toBeNull();
    // the dock lies before the market's mouth, over the terrace
    expect(MARKET_DOCK.y).toBeGreaterThan(TERRACE + SHIP_RADIUS);
    expect(MARKET_DOCK.z).toBeLessThan(onPlace(GATE_FRONT, 0, 0).z - SHIP_RADIUS);
    // the warren lies free on the ground
    expect(field.overlap(WARREN_AT.clone().setY(WARREN_AT.y + 40), WARREN_HALF.z)).toBeNull();
  });
});
