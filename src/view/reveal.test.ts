import { describe, expect, it } from 'vitest';
import { revealAt, REVEALED, type Reveal } from './reveal';

const at = (age: number): Reveal => ({ ...revealAt(age, { edge: 0, main: 0, rest: 0, way: 0 }) });

describe('a shape coming out of the dark', () => {
  it('starts black', () => expect(at(0)).toEqual({ edge: 0, main: 0, rest: 0, way: 0 }));

  it('shows its edges alone first, brighter than they stay', () => {
    const { edge, main, rest } = at(0.4);
    expect(edge).toBeGreaterThan(2);
    expect(main).toBe(0);
    expect(rest).toBe(0);
  });

  it('ends with every light as it stays, and stays so', () => {
    for (const age of [REVEALED, 60, Infinity]) {
      const { edge, main, rest, way } = at(age);
      expect(edge).toBeCloseTo(1, 9);
      expect([main, rest, way]).toEqual([1, 1, 1]);
    }
  });

  it('never dims what has come up but the edges', () => {
    let last = at(0);
    for (let age = 0.02; age < 2; age += 0.02) {
      const now = at(age);
      for (const key of ['main', 'rest', 'way'] as const) expect(now[key]).toBeGreaterThanOrEqual(last[key]);
      last = now;
    }
  });
});
