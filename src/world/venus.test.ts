import * as THREE from 'three';
import { describe, expect, it } from 'vitest';
import { BODY_HEIGHT, BOTTLE_HEIGHT, DECK, DECK_RADIUS, hallAt, HALL_HALF, HALLS, HULL_FOOT, HULL_SOLID, PLATFORM_THICK, PLATFORM_TOP, VENUS_AIR } from './venus';
import { testField } from '../test/field';
import { arenaById } from './arenas';
import { DETAIL } from './rocks';
import { altitudeIn } from './air';
import { cos, sin } from '../detmath';

describe('Highball over Venus', () => {
  const field = testField(DETAIL);
  field.generate(arenaById('venus')!.layout);

  it('floats the city over the acid clouds’ deck, the field’s middle over it', () => {
    expect(altitudeIn(VENUS_AIR, new THREE.Vector3(0, 0, 0))).toBeCloseTo(-DECK, 0);
    expect(PLATFORM_TOP - PLATFORM_THICK).toBeGreaterThan(DECK);
  });

  it('collides as the round its deck is and the hull under it, open just beyond them', () => {
    const middle = PLATFORM_TOP - PLATFORM_THICK / 2;
    const belly = PLATFORM_TOP - PLATFORM_THICK - HULL_SOLID.deep / 2;
    for (let k = 0; k < 48; k++) {
      const angle = (k / 48) * Math.PI * 2;
      const at = (reach: number, y: number) => new THREE.Vector3(cos(angle) * reach, y, sin(angle) * reach);
      // a twelve-sided round: 3.4 % narrower at the middles of its sides than at its corners
      for (const [radius, y] of [[DECK_RADIUS, middle], [HULL_SOLID.radius, belly]]) {
        expect(field.overlap(at(radius * 0.96, y), 20), `${k}`).not.toBeNull();
        expect(field.overlap(at(radius * 0.5, y), 20), `${k}`).not.toBeNull();
        expect(field.overlap(at(radius * 1.01, y), 20), `${k}`).toBeNull();
      }
    }
    // the hull's foot under it, and the air under that
    const foot = PLATFORM_TOP - PLATFORM_THICK - HULL_SOLID.deep;
    expect(field.overlap(new THREE.Vector3(HULL_FOOT.radius * 0.9, foot - 100, 0), 50)).not.toBeNull();
    expect(field.overlap(new THREE.Vector3(0, foot - HULL_FOOT.deep - 100, 0), 50)).toBeNull();
  });

  it('stands its halls and the bottle solid on it, and the air over the bottle’s cap free', () => {
    for (let k = 0; k < HALLS; k++) expect(field.overlap(hallAt(k), 100)).not.toBeNull();
    expect(field.overlap(new THREE.Vector3(0, PLATFORM_TOP + BODY_HEIGHT / 2, 0), 100)).not.toBeNull();
    // from the deck to the cap without a gap, the shoulders too
    for (let y = 100; y < BOTTLE_HEIGHT; y += 200) expect(field.overlap(new THREE.Vector3(0, PLATFORM_TOP + y, 0), 50), String(y)).not.toBeNull();
    expect(field.overlap(new THREE.Vector3(0, PLATFORM_TOP + BOTTLE_HEIGHT + 1500, 0), 100)).toBeNull();
    expect(field.overlap(hallAt(0).add(new THREE.Vector3(0, HALL_HALF.y + 1000, 0)), 100)).toBeNull();
  });
});
