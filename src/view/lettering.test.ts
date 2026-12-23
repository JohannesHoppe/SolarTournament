import { describe, expect, it } from 'vitest';
import { GLYPHS, lineLayout, stencilable } from './lettering';

describe('the stencil on the hulls', () => {
  it('has every capital, every digit and the hyphen, so no name loses a letter', () => {
    expect(stencilable('ABCDEFGHIJKLMNOPQRSTUVWXYZ 0123456789-')).toBe(true);
    expect(stencilable('é')).toBe(false);
  });

  it('draws each glyph inside its box of 4 by 6 strokes, its bars never lying over each other, no two glyphs alike but 5 and S', () => {
    for (const [char, bars] of Object.entries(GLYPHS)) {
      bars.forEach(([x, y, w, h], i) => {
        expect(x >= 0 && y >= 0 && x + w <= 4 && y + h <= 6, char).toBe(true);
        for (const [u, v, a, b] of bars.slice(i + 1)) expect(x < u + a && u < x + w && y < v + b && v < y + h, char).toBe(false);
      });
    }
    const drawn = Object.values(GLYPHS).map((bars) => JSON.stringify(bars));
    expect(new Set(drawn).size).toBe(drawn.length - 1);
  });

  it('keeps a long line inside its stretch, smaller, and leaves a short one at its size', () => {
    const long = lineLayout({ emblem: true, name: 'STEADFAST', registry: 'BC-07' }, 2048, 256);
    expect(long.total).toBeLessThanOrEqual(2048 * 0.97 + 1e-6);
    expect(lineLayout({ name: 'BAY 3' }, 2048, 256).unit).toBeCloseTo((256 * 0.7) / 6, 9);
    expect(long.unit).toBeLessThan((256 * 0.7) / 6);
  });
});
