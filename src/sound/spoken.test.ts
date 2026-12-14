import { describe, expect, it } from 'vitest';
import { Spoken } from './spoken';

describe('who is speaking', () => {
  it('names the person whose line plays at a moment, nobody before, between and after the lines', () => {
    const spoken = new Spoken<number>();
    spoken.add(1, 'rask', 1, 3);
    spoken.add(2, 'hedda', 3.3, 5);
    expect(spoken.at(0.5)).toBeNull();
    expect(spoken.at(1)).toBe('rask');
    expect(spoken.at(3)).toBeNull();
    expect(spoken.at(4)).toBe('hedda');
    expect(spoken.at(5)).toBeNull();
  });

  it('forgets a line that ended or was cut off, and every line at once', () => {
    const spoken = new Spoken<number>();
    spoken.add(1, 'rask', 0, 10);
    spoken.remove(1);
    expect(spoken.at(5)).toBeNull();
    spoken.add(2, 'kesh', 0, 10);
    spoken.clear();
    expect(spoken.at(5)).toBeNull();
  });
});
