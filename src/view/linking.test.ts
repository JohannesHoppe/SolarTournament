import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { linking } from './linking';

describe('the link’s screen before a place entered for the first time', () => {
  const screen = { hidden: true };
  let frames: (() => void)[] = [];
  const frame = () => frames.splice(0).forEach((run) => run());

  beforeEach(() => {
    screen.hidden = true;
    frames = [];
    vi.stubGlobal('document', { getElementById: () => screen });
    vi.stubGlobal('requestAnimationFrame', (run: () => void) => frames.push(run));
  });
  afterEach(() => vi.unstubAllGlobals());

  it('stands before the place is built and goes after its first picture; the next time the round starts at once', () => {
    const start = vi.fn(() => expect(screen.hidden).toBe(false));
    linking('belt', start);
    linking('belt', start);
    expect(screen.hidden).toBe(false);
    frame();
    expect(start).not.toHaveBeenCalled();
    frame();
    expect(start).toHaveBeenCalledTimes(1);
    frame();
    expect(screen.hidden).toBe(true);
    const again = vi.fn();
    linking('belt', again);
    expect(again).toHaveBeenCalledTimes(1);
    expect(screen.hidden).toBe(true);
  });

  it('goes too when the round fails to start, and the place can be tried again', () => {
    linking('crack', () => {
      throw new Error('no');
    });
    frame();
    expect(frame).toThrow('no');
    frame();
    expect(screen.hidden).toBe(true);
    const start = vi.fn();
    linking('crack', start);
    frame();
    frame();
    expect(start).toHaveBeenCalledTimes(1);
  });
});
