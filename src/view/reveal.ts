import { MathUtils } from 'three';

/**
 * How a shape comes out of the dark (docs/look): first only a line of light along its edges, from
 * behind it, then the main light wanders round it to its place while the rest comes up. For what
 * is shown for its looks alone, never for anything a Host has to see while flying.
 */

/** The edges come up within EDGE (s) and stand alone until WANDER; at REVEALED all is as it stays. */
const EDGE = 0.35;
const WANDER = 0.45;
export const REVEALED = 1.9;
/** The edges' light at its brightest, in shares of what it stays at. */
const EDGE_PEAK = 6;

/** The lights `age` seconds after a shape was put on show, each as a share of what it stays at: `edge` from behind, `main` the light that wanders, `rest` all others; `way` is how far the main light is on its way (0 behind the shape, 1 in its place). */
export type Reveal = { edge: number; main: number; rest: number; way: number };

export function revealAt(age: number, into: Reveal): Reveal {
  const on = MathUtils.smoothstep(age, 0, EDGE);
  const come = MathUtils.smoothstep(age, WANDER, REVEALED);
  into.edge = on * (EDGE_PEAK + (1 - EDGE_PEAK) * come);
  into.main = MathUtils.smoothstep(age, WANDER, WANDER + 0.4);
  into.rest = come * come;
  into.way = come;
  return into;
}
