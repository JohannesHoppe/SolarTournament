import { describe, expect, it } from 'vitest';
import { limpCloth, outside, type Stretch } from './limpsuit';

describe('a garment with nobody in it', () => {
  const sleeve: readonly Stretch[] = [[0, 0, -0.6, -8, 1.4, 1.1], [-0.6, -8, 0, -15, 1.1, 0.9]];
  it('lies within its outline, its border on the wall, its front in folds', () => {
    const sheet = limpCloth(sleeve, 1.6, [-8], 5);
    const at = sheet.getAttribute('position');
    let [deepest, border] = [0, 0];
    for (let i = 0; i < at.count; i++) {
      const [x, y, z] = [at.getX(i), at.getY(i), at.getZ(i)];
      expect(outside(sleeve, x, y)).toBeLessThan(0.06);
      expect(z).toBeGreaterThanOrEqual(0);
      deepest = Math.max(deepest, z);
      if (z === 0) border++;
    }
    expect(deepest).toBeGreaterThan(1);
    expect(deepest).toBeLessThan(3.4);
    expect(border).toBeGreaterThan(100);
  });
  it('flows from one stretch into the next', () => {
    expect(outside(sleeve, -0.6, -8)).toBeLessThan(-1);
    expect(outside(sleeve, 6, -8)).toBeGreaterThan(4);
  });
});
