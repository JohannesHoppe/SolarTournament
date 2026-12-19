import { describe, expect, it } from 'vitest';
import { exp, log, pow } from '../detmath';
import { CHOKE, draft, outflow, P0, P_FAINT, RAT_SECONDS, SECTOR_VOLUME, SOUND, tau, VALVE_AREA, VALVES, vent } from './vent';

describe('venting the warren', () => {
  it('lets the air out choked, at the speed of sound through each valve: minutes for the gallery, never an explosive suck', () => {
    // (2 / (γ + 1))^((γ + 1) / (2 (γ − 1))) for air, γ = 1.4
    expect(CHOKE).toBeCloseTo(pow(2 / 2.4, 2.4 / 0.8), 2);
    expect(outflow(1)).toBeCloseTo(VALVE_AREA * SOUND * CHOKE, 9);
    // one valve some 194 s, all three some 65 s; none holds the air
    expect(tau(1)).toBeCloseTo(194, 0);
    expect(tau(VALVES)).toBeCloseTo(64.6, 1);
    expect(tau(0)).toBe(Infinity);
    expect(SECTOR_VOLUME).toBe(40 * 12 * 8);
  });

  it('falls as p0 · e^(−t/τ), the same whatever the steps it is worked out in', () => {
    let stepped = P0;
    for (let k = 0; k < 600; k++) stepped = vent(stepped, VALVES, 0.1);
    expect(stepped).toBeCloseTo(P0 * exp(-60 / tau(VALVES)), 6);
    expect(vent(P0, 0, 10)).toBe(P0);
    // the rats faint about 68 s after all three open, and are dead a minute later
    const faint = tau(VALVES) * log(P0 / P_FAINT);
    expect(faint).toBeGreaterThan(60);
    expect(faint + RAT_SECONDS).toBeLessThan(150);
  });

  it('drafts near a valve only: 3 m/s a metre off it, 0.35 m/s at three, millimetres a second across the room', () => {
    expect(draft(1)).toBeCloseTo(3.16, 1);
    expect(draft(3)).toBeCloseTo(0.35, 2);
    expect(draft(20)).toBeLessThan(0.01);
  });
});
