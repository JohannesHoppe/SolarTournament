import { afterAll, describe, expect, it, vi } from 'vitest';
import { stubCanvas } from '../test/canvas';

/**
 * The rooms' small printed things (view/paper) are drawn once each and kept: every texture is
 * built on a canvas the first time it is asked for and the very same texture handed out after.
 * The module decides as it loads whether it can draw, so it is loaded after the canvas stub.
 */

stubCanvas();
afterAll(() => vi.unstubAllGlobals());

describe("the rooms' paper, labels and fur", async () => {
  const paper = await import('./paper');
  const made = {
    paper: () => paper.paperTexture(),
    sticky: () => paper.stickyTexture('#f2e35a', 3),
    spine: () => paper.spineTexture('INVOICES 2583', 7),
    tag: () => paper.tagTexture(),
    coffee: () => paper.coffeeRingTexture(),
    fur: () => paper.furTexture(),
    calendar: () => paper.calendarTexture(),
  };

  for (const [name, make] of Object.entries(made)) {
    it(`draws the ${name} once and keeps it`, () => {
      const first = make();
      expect(first.image).toBeTruthy();
      expect(make()).toBe(first);
    });
  }

  it('keeps a sticky note and a spine apart by their tint, label and seed', () => {
    expect(paper.stickyTexture('#f2e35a', 3)).not.toBe(paper.stickyTexture('#f2e35a', 4));
    expect(paper.spineTexture('INVOICES 2583', 7)).not.toBe(paper.spineTexture('DEBTORS', 7));
  });
});
