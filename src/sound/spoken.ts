import type { Cast } from '../music/lines';

/**
 * When each of the campaign's people's lines plays (in the audio context's time, s), by the line's
 * source: which of them is speaking at a moment, for whose mouth moves in a scene in person
 * (see sound/speaker, view/gestures).
 */
export class Spoken<K> {
  private readonly lines = new Map<K, { who: Cast; from: number; to: number }>();

  /** A line of `who` plays from `from` to `to`. */
  add(key: K, who: Cast, from: number, to: number) {
    this.lines.set(key, { who, from, to });
  }

  /** A line is over or was cut off. */
  remove(key: K) {
    this.lines.delete(key);
  }

  /** Every line was cut off. */
  clear() {
    this.lines.clear();
  }

  /** Who is speaking at `now`, if anyone is. */
  at(now: number): Cast | null {
    for (const { who, from, to } of this.lines.values()) if (now >= from && now < to) return who;
    return null;
  }
}
