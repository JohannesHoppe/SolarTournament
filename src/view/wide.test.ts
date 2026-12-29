import { describe, expect, it } from 'vitest';
import { wideSegments } from './wide';

describe('the wide lines', () => {
  it('turn their front to the eye, or the picture would leave them out', () => {
    // the vertex shader puts a corner at along · y + across · x, with across = (−along.y, along.x):
    // a segment running along +x on screen has its across along +y
    const { geometry } = wideSegments(1);
    const at = geometry.getAttribute('position');
    const index = geometry.getIndex()!;
    const screen = (corner: number) => [at.getY(corner), at.getX(corner)];
    for (let i = 0; i < index.count; i += 3) {
      const [a, b, c] = [0, 1, 2].map((k) => screen(index.getX(i + k)));
      expect((b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0])).toBeGreaterThan(0);
    }
  });
});
